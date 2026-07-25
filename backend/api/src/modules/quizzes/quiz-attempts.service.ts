import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db, type Tx } from '../../db/index.js';
import {
  quizAttemptAnswers,
  quizAttempts,
  quizQuestions,
  quizTargets,
  quizzes,
  users,
} from '../../db/schema.js';
import { AppError } from '../../lib/errors.js';
import type { AuthUser } from '../../plugins/auth.js';
import { exceeded, loadQuestionsAdmin } from './quizzes.service.js';
import type {
  AttemptReview,
  QuizQuestion,
  ReviewQuestion,
  SubmitAttemptInput,
  TakePayload,
  TuteeQuizSummary,
} from './quizzes.schema.js';

type QuizRow = typeof quizzes.$inferSelect;

/** Load a published quiz that is assigned to this tutee, or throw 404. */
async function takeableQuiz(
  runner: Tx | typeof db,
  tuteeId: string,
  quizId: string,
): Promise<QuizRow> {
  const [row] = await runner
    .select({ quiz: quizzes })
    .from(quizzes)
    .innerJoin(
      quizTargets,
      and(eq(quizTargets.quizId, quizzes.id), eq(quizTargets.tuteeId, tuteeId)),
    )
    .where(eq(quizzes.id, quizId));
  if (!row || row.quiz.status !== 'published') {
    throw new AppError(404, 'Quiz not found');
  }
  return row.quiz;
}

async function attemptCounts(
  runner: Tx | typeof db,
  quizId: string,
  tuteeId: string,
): Promise<{ submitted: number; maxAttemptNumber: number; inProgressId: string | null; inProgressStartedAt: Date | null; inProgressLimit: number | null }> {
  const rows = await runner
    .select({
      id: quizAttempts.id,
      attemptNumber: quizAttempts.attemptNumber,
      submittedAt: quizAttempts.submittedAt,
      startedAt: quizAttempts.startedAt,
      timeLimitSeconds: quizAttempts.timeLimitSeconds,
    })
    .from(quizAttempts)
    .where(and(eq(quizAttempts.quizId, quizId), eq(quizAttempts.tuteeId, tuteeId)));

  let submitted = 0;
  let maxAttemptNumber = 0;
  let inProgress: (typeof rows)[number] | null = null;
  for (const row of rows) {
    if (row.submittedAt) submitted += 1;
    else inProgress = row;
    maxAttemptNumber = Math.max(maxAttemptNumber, row.attemptNumber);
  }
  return {
    submitted,
    maxAttemptNumber,
    inProgressId: inProgress?.id ?? null,
    inProgressStartedAt: inProgress?.startedAt ?? null,
    inProgressLimit: inProgress?.timeLimitSeconds ?? null,
  };
}

function toTuteeQuestions(quizId: string): Promise<QuizQuestion[]> {
  // Reuse the admin loader, then strip the answer key and explanations.
  return loadQuestionsAdmin(quizId).then((questions) =>
    questions.map((question) => ({
      id: question.id,
      prompt: question.prompt,
      points: question.points,
      position: question.position,
      options: question.options.map((option) => ({
        id: option.id,
        text: option.text,
        position: option.position,
      })),
    })),
  );
}

export async function getTake(
  tutee: AuthUser,
  quizId: string,
): Promise<TakePayload> {
  const quiz = await takeableQuiz(db, tutee.userId, quizId);
  const counts = await attemptCounts(db, quizId, tutee.userId);
  const questions = await toTuteeQuestions(quizId);

  return {
    id: quiz.id,
    title: quiz.title,
    instructions: quiz.instructions,
    maxAttempts: quiz.maxAttempts,
    timeLimitSeconds: quiz.timeLimitSeconds,
    dueAt: quiz.dueAt,
    attemptsUsed: counts.submitted,
    attemptsRemaining: Math.max(0, quiz.maxAttempts - counts.submitted),
    questions,
    inProgress: counts.inProgressId
      ? {
          id: counts.inProgressId,
          startedAt: counts.inProgressStartedAt!,
          timeLimitSeconds: counts.inProgressLimit,
        }
      : null,
  };
}

/**
 * Start a fresh attempt, or resume the one already in progress (keeping its
 * clock running). A per-(quiz, tutee) advisory lock serialises concurrent
 * starts so the attempt cap can never be exceeded by a race.
 */
export async function startAttempt(
  tutee: AuthUser,
  quizId: string,
): Promise<{ id: string; startedAt: Date; timeLimitSeconds: number | null }> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext('tutorise-quiz-attempts'), hashtext(${`${quizId}:${tutee.userId}`}))`,
    );
    const quiz = await takeableQuiz(tx, tutee.userId, quizId);
    const counts = await attemptCounts(tx, quizId, tutee.userId);

    if (counts.inProgressId) {
      return {
        id: counts.inProgressId,
        startedAt: counts.inProgressStartedAt!,
        timeLimitSeconds: counts.inProgressLimit,
      };
    }
    if (counts.submitted >= quiz.maxAttempts) {
      throw new AppError(409, 'You have used all of your attempts for this quiz');
    }

    const [created] = await tx
      .insert(quizAttempts)
      .values({
        quizId,
        tuteeId: tutee.userId,
        attemptNumber: counts.maxAttemptNumber + 1,
        timeLimitSeconds: quiz.timeLimitSeconds,
      })
      .returning({
        id: quizAttempts.id,
        startedAt: quizAttempts.startedAt,
        timeLimitSeconds: quizAttempts.timeLimitSeconds,
      });
    if (!created) throw new Error('Failed to start attempt');
    return created;
  });
}

export async function submitAttempt(
  tutee: AuthUser,
  quizId: string,
  attemptId: string,
  input: SubmitAttemptInput,
): Promise<AttemptReview> {
  await db.transaction(async (tx) => {
    const [attempt] = await tx
      .select()
      .from(quizAttempts)
      .where(
        and(
          eq(quizAttempts.id, attemptId),
          eq(quizAttempts.quizId, quizId),
          eq(quizAttempts.tuteeId, tutee.userId),
        ),
      );
    if (!attempt) throw new AppError(404, 'Attempt not found');
    if (attempt.submittedAt) throw new AppError(409, 'This attempt has already been submitted');

    const questions = await loadQuestionsAdmin(quizId);
    if (questions.length === 0) throw new AppError(409, 'This quiz has no questions');

    // Map the submitted selections and reject any option that isn't part of
    // the question it was submitted for.
    const selectionByQuestion = new Map<string, string | null>();
    for (const answer of input.answers) {
      selectionByQuestion.set(answer.questionId, answer.selectedOptionId ?? null);
    }

    let score = 0;
    let maxPoints = 0;
    const answerRows: {
      attemptId: string;
      questionId: string;
      selectedOptionId: string | null;
      isCorrect: boolean;
    }[] = [];

    for (const question of questions) {
      maxPoints += question.points;
      const correct = question.options.find((option) => option.isCorrect);
      const selected = selectionByQuestion.get(question.id) ?? null;
      if (selected && !question.options.some((option) => option.id === selected)) {
        throw new AppError(400, 'An answer references an option that is not on its question');
      }
      const isCorrect = !!selected && !!correct && selected === correct.id;
      if (isCorrect) score += question.points;
      answerRows.push({
        attemptId,
        questionId: question.id,
        selectedOptionId: selected,
        isCorrect,
      });
    }

    const submittedAt = new Date();
    const timeTakenSeconds = Math.max(
      0,
      Math.round((submittedAt.getTime() - attempt.startedAt.getTime()) / 1000),
    );

    // Guard against a double submit racing this one.
    const updated = await tx
      .update(quizAttempts)
      .set({
        submittedAt,
        score,
        maxPoints,
        totalQuestions: questions.length,
        timeTakenSeconds,
      })
      .where(and(eq(quizAttempts.id, attemptId), sql`${quizAttempts.submittedAt} is null`))
      .returning({ id: quizAttempts.id });
    if (updated.length === 0) throw new AppError(409, 'This attempt has already been submitted');

    await tx.insert(quizAttemptAnswers).values(answerRows);
  });

  return getReview(tutee, quizId, attemptId);
}

/** Build the graded review for an attempt. Visible to the owning tutee or the
 *  quiz's tutor. Returns 409 for an attempt that hasn't been submitted. */
export async function getReview(
  user: AuthUser,
  quizId: string,
  attemptId: string,
): Promise<AttemptReview> {
  const [attempt] = await db
    .select({
      id: quizAttempts.id,
      tuteeId: quizAttempts.tuteeId,
      attemptNumber: quizAttempts.attemptNumber,
      submittedAt: quizAttempts.submittedAt,
      score: quizAttempts.score,
      maxPoints: quizAttempts.maxPoints,
      totalQuestions: quizAttempts.totalQuestions,
      timeTakenSeconds: quizAttempts.timeTakenSeconds,
      timeLimitSeconds: quizAttempts.timeLimitSeconds,
      tutorId: quizzes.tutorId,
    })
    .from(quizAttempts)
    .innerJoin(quizzes, eq(quizzes.id, quizAttempts.quizId))
    .where(and(eq(quizAttempts.id, attemptId), eq(quizAttempts.quizId, quizId)));
  if (!attempt) throw new AppError(404, 'Attempt not found');

  const allowed =
    (user.role === 'tutor' && attempt.tutorId === user.userId) ||
    (user.role === 'tutee' && attempt.tuteeId === user.userId);
  if (!allowed) throw new AppError(403, 'You do not have access to this attempt');
  if (!attempt.submittedAt) throw new AppError(409, 'This attempt is still in progress');

  const answers = await db
    .select({
      questionId: quizAttemptAnswers.questionId,
      selectedOptionId: quizAttemptAnswers.selectedOptionId,
      isCorrect: quizAttemptAnswers.isCorrect,
    })
    .from(quizAttemptAnswers)
    .where(eq(quizAttemptAnswers.attemptId, attemptId));
  const answerByQuestion = new Map(answers.map((row) => [row.questionId, row]));

  const questions = await loadQuestionsAdmin(quizId);
  const reviewQuestions: ReviewQuestion[] = questions.map((question) => {
    const answer = answerByQuestion.get(question.id);
    const correct = question.options.find((option) => option.isCorrect);
    return {
      id: question.id,
      prompt: question.prompt,
      points: question.points,
      explanation: question.explanation,
      position: question.position,
      selectedOptionId: answer?.selectedOptionId ?? null,
      correctOptionId: correct?.id ?? '',
      isCorrect: answer?.isCorrect ?? false,
      options: question.options,
    };
  });

  return {
    attemptId: attempt.id,
    attemptNumber: attempt.attemptNumber,
    submittedAt: attempt.submittedAt,
    score: attempt.score ?? 0,
    maxPoints: attempt.maxPoints ?? 0,
    totalQuestions: attempt.totalQuestions ?? questions.length,
    timeTakenSeconds: attempt.timeTakenSeconds,
    timeLimitSeconds: attempt.timeLimitSeconds,
    exceededTimeLimit: exceeded(attempt.timeLimitSeconds, attempt.timeTakenSeconds),
    questions: reviewQuestions,
  };
}

export async function listForTutee(tuteeId: string): Promise<TuteeQuizSummary[]> {
  const tutor = alias(users, 'tutor');
  const quizRows = await db
    .select({
      id: quizzes.id,
      title: quizzes.title,
      instructions: quizzes.instructions,
      tutorId: quizzes.tutorId,
      maxAttempts: quizzes.maxAttempts,
      timeLimitSeconds: quizzes.timeLimitSeconds,
      dueAt: quizzes.dueAt,
      createdAt: quizzes.createdAt,
      tutorEmail: tutor.email,
      questionCount: sql<number>`count(distinct ${quizQuestions.id})`.mapWith(Number),
    })
    .from(quizzes)
    .innerJoin(
      quizTargets,
      and(eq(quizTargets.quizId, quizzes.id), eq(quizTargets.tuteeId, tuteeId)),
    )
    .innerJoin(tutor, eq(tutor.id, quizzes.tutorId))
    .leftJoin(quizQuestions, eq(quizQuestions.quizId, quizzes.id))
    .where(eq(quizzes.status, 'published'))
    .groupBy(quizzes.id, tutor.email)
    .orderBy(desc(quizzes.createdAt));

  if (quizRows.length === 0) return [];

  const attempts = await db
    .select({
      quizId: quizAttempts.quizId,
      submittedAt: quizAttempts.submittedAt,
      score: quizAttempts.score,
      maxPoints: quizAttempts.maxPoints,
    })
    .from(quizAttempts)
    .where(eq(quizAttempts.tuteeId, tuteeId))
    .orderBy(asc(quizAttempts.submittedAt));

  const attemptsByQuiz = new Map<string, typeof attempts>();
  for (const attempt of attempts) {
    const list = attemptsByQuiz.get(attempt.quizId) ?? [];
    list.push(attempt);
    attemptsByQuiz.set(attempt.quizId, list);
  }

  return quizRows.map((quiz) => {
    const own = attemptsByQuiz.get(quiz.id) ?? [];
    const submitted = own.filter((attempt) => attempt.submittedAt);
    const last = submitted[submitted.length - 1];
    return {
      id: quiz.id,
      title: quiz.title,
      instructions: quiz.instructions,
      tutorId: quiz.tutorId,
      tutorEmail: quiz.tutorEmail,
      maxAttempts: quiz.maxAttempts,
      timeLimitSeconds: quiz.timeLimitSeconds,
      dueAt: quiz.dueAt,
      questionCount: quiz.questionCount,
      attemptsUsed: submitted.length,
      attemptsRemaining: Math.max(0, quiz.maxAttempts - submitted.length),
      hasInProgressAttempt: own.some((attempt) => !attempt.submittedAt),
      lastScore: last?.score ?? null,
      lastMaxPoints: last?.maxPoints ?? null,
    };
  });
}
