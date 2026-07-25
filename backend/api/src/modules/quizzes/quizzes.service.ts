import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db, type Tx } from '../../db/index.js';
import {
  enrollments,
  quizAttempts,
  quizOptions,
  quizQuestions,
  quizTargets,
  quizzes,
  users,
} from '../../db/schema.js';
import { AppError } from '../../lib/errors.js';
import type { AuthUser } from '../../plugins/auth.js';
import {
  MAX_ATTEMPTS,
  MAX_OPTIONS,
  MIN_ATTEMPTS,
  MIN_OPTIONS,
  type CreateQuizInput,
  type QuestionInput,
  type QuizOptionAdmin,
  type QuizQuestionAdmin,
  type TutorQuizAttempts,
  type TutorQuizDetail,
  type TutorQuizSummary,
  type UpdateQuizInput,
} from './quizzes.schema.js';

type QuizRow = typeof quizzes.$inferSelect;

function assertAttemptCap(maxAttempts: number): void {
  if (
    !Number.isInteger(maxAttempts) ||
    maxAttempts < MIN_ATTEMPTS ||
    maxAttempts > MAX_ATTEMPTS
  ) {
    throw new AppError(
      400,
      `Attempts allowed must be a whole number between ${MIN_ATTEMPTS} and ${MAX_ATTEMPTS}`,
    );
  }
}

function normalizeTimeLimit(seconds: number | null | undefined): number | null {
  if (seconds === null || seconds === undefined) return null;
  if (!Number.isInteger(seconds) || seconds <= 0) {
    throw new AppError(400, 'Time limit must be a positive whole number of seconds');
  }
  return seconds;
}

function validateQuestionInput(input: QuestionInput): {
  prompt: string;
  explanation: string | null;
  points: number;
  options: { text: string; isCorrect: boolean }[];
} {
  const prompt = input.prompt?.trim();
  if (!prompt) throw new AppError(400, 'Each question needs a prompt');

  if (!Number.isInteger(input.points) || input.points <= 0) {
    throw new AppError(400, 'Question points must be a positive whole number');
  }

  const options = (input.options ?? []).map((option) => ({
    text: option.text?.trim() ?? '',
    isCorrect: option.isCorrect === true,
  }));
  if (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS) {
    throw new AppError(400, `A question needs between ${MIN_OPTIONS} and ${MAX_OPTIONS} options`);
  }
  if (options.some((option) => !option.text)) {
    throw new AppError(400, 'Every option needs text');
  }
  if (options.filter((option) => option.isCorrect).length !== 1) {
    throw new AppError(400, 'Mark exactly one option as correct');
  }
  return {
    prompt,
    explanation: input.explanation?.trim() || null,
    points: input.points,
    options,
  };
}

/** Load a quiz owned by this tutor, or throw 404. */
async function ownedQuiz(
  runner: Tx | typeof db,
  tutorId: string,
  quizId: string,
): Promise<QuizRow> {
  const [quiz] = await runner
    .select()
    .from(quizzes)
    .where(and(eq(quizzes.id, quizId), eq(quizzes.tutorId, tutorId)));
  if (!quiz) throw new AppError(404, 'Quiz not found');
  return quiz;
}

/** True once any tutee has started an attempt — questions are frozen from then. */
async function hasAttempts(runner: Tx | typeof db, quizId: string): Promise<boolean> {
  const [row] = await runner
    .select({ id: quizAttempts.id })
    .from(quizAttempts)
    .where(eq(quizAttempts.quizId, quizId))
    .limit(1);
  return !!row;
}

async function assertUnlocked(runner: Tx | typeof db, quizId: string): Promise<void> {
  if (await hasAttempts(runner, quizId)) {
    throw new AppError(
      409,
      'This quiz has attempts, so its questions can no longer be changed',
    );
  }
}

/** Verify every id is a tutee currently enrolled with this tutor. */
async function assertEnrolled(
  runner: Tx | typeof db,
  tutorId: string,
  tuteeIds: string[],
): Promise<void> {
  if (tuteeIds.length === 0) return;
  const rows = await runner
    .select({ tuteeId: enrollments.tuteeId })
    .from(enrollments)
    .where(
      and(eq(enrollments.tutorId, tutorId), inArray(enrollments.tuteeId, tuteeIds)),
    );
  if (rows.length !== tuteeIds.length) {
    throw new AppError(403, 'You can only assign quizzes to your own tutees');
  }
}

function cleanIds(ids: string[]): string[] {
  return [...new Set(ids.map(String).filter(Boolean))];
}

export async function createQuiz(
  tutor: AuthUser,
  input: CreateQuizInput,
): Promise<TutorQuizDetail> {
  const title = input.title?.trim();
  if (!title) throw new AppError(400, 'Title is required');
  assertAttemptCap(input.maxAttempts);
  const timeLimitSeconds = normalizeTimeLimit(input.timeLimitSeconds);
  const tuteeIds = cleanIds(input.tuteeIds ?? []);

  const quizId = await db.transaction(async (tx) => {
    await assertEnrolled(tx, tutor.userId, tuteeIds);
    const [created] = await tx
      .insert(quizzes)
      .values({
        tutorId: tutor.userId,
        tenantId: tutor.tenantId,
        title,
        instructions: input.instructions?.trim() || null,
        maxAttempts: input.maxAttempts,
        timeLimitSeconds,
        dueAt: input.dueAt ?? null,
      })
      .returning({ id: quizzes.id });
    if (!created) throw new Error('Failed to create quiz');

    if (tuteeIds.length > 0) {
      await tx
        .insert(quizTargets)
        .values(tuteeIds.map((tuteeId) => ({ quizId: created.id, tuteeId })));
    }
    return created.id;
  });

  return getForTutor(tutor.userId, quizId);
}

export async function updateQuiz(
  tutor: AuthUser,
  quizId: string,
  input: UpdateQuizInput,
): Promise<TutorQuizDetail> {
  await db.transaction(async (tx) => {
    const quiz = await ownedQuiz(tx, tutor.userId, quizId);

    const title = input.title === undefined ? quiz.title : input.title.trim();
    if (!title) throw new AppError(400, 'Title is required');
    if (input.maxAttempts !== undefined) assertAttemptCap(input.maxAttempts);
    const timeLimitSeconds =
      input.timeLimitSeconds === undefined
        ? quiz.timeLimitSeconds
        : normalizeTimeLimit(input.timeLimitSeconds);

    await tx
      .update(quizzes)
      .set({
        title,
        instructions:
          input.instructions === undefined
            ? quiz.instructions
            : input.instructions?.trim() || null,
        maxAttempts: input.maxAttempts ?? quiz.maxAttempts,
        timeLimitSeconds,
        dueAt: input.dueAt === undefined ? quiz.dueAt : input.dueAt,
        updatedAt: new Date(),
      })
      .where(eq(quizzes.id, quizId));

    if (input.tuteeIds !== undefined) {
      await syncTargets(tx, tutor.userId, quizId, cleanIds(input.tuteeIds));
    }
  });

  return getForTutor(tutor.userId, quizId);
}

/** Replace a quiz's target set, refusing to unassign a tutee who has attempted. */
async function syncTargets(
  tx: Tx,
  tutorId: string,
  quizId: string,
  tuteeIds: string[],
): Promise<void> {
  await assertEnrolled(tx, tutorId, tuteeIds);
  const current = await tx
    .select({ tuteeId: quizTargets.tuteeId })
    .from(quizTargets)
    .where(eq(quizTargets.quizId, quizId));
  const nextSet = new Set(tuteeIds);
  const removed = current
    .map((row) => row.tuteeId)
    .filter((id) => !nextSet.has(id));

  if (removed.length > 0) {
    const attempted = await tx
      .select({ tuteeId: quizAttempts.tuteeId })
      .from(quizAttempts)
      .where(
        and(eq(quizAttempts.quizId, quizId), inArray(quizAttempts.tuteeId, removed)),
      )
      .limit(1);
    if (attempted.length > 0) {
      throw new AppError(409, 'A tutee who has already attempted the quiz cannot be unassigned');
    }
    await tx
      .delete(quizTargets)
      .where(
        and(eq(quizTargets.quizId, quizId), inArray(quizTargets.tuteeId, removed)),
      );
  }

  const currentSet = new Set(current.map((row) => row.tuteeId));
  const added = tuteeIds.filter((id) => !currentSet.has(id));
  if (added.length > 0) {
    await tx
      .insert(quizTargets)
      .values(added.map((tuteeId) => ({ quizId, tuteeId })));
  }
}

async function nextQuestionPosition(tx: Tx, quizId: string): Promise<number> {
  const [row] = await tx
    .select({ max: sql<number>`coalesce(max(${quizQuestions.position}), -1)`.mapWith(Number) })
    .from(quizQuestions)
    .where(eq(quizQuestions.quizId, quizId));
  return (row?.max ?? -1) + 1;
}

async function insertOptions(
  tx: Tx,
  questionId: string,
  options: { text: string; isCorrect: boolean }[],
): Promise<void> {
  await tx.insert(quizOptions).values(
    options.map((option, index) => ({
      questionId,
      text: option.text,
      isCorrect: option.isCorrect,
      position: index,
    })),
  );
}

export async function addQuestion(
  tutor: AuthUser,
  quizId: string,
  input: QuestionInput,
): Promise<TutorQuizDetail> {
  const clean = validateQuestionInput(input);
  await db.transaction(async (tx) => {
    await ownedQuiz(tx, tutor.userId, quizId);
    await assertUnlocked(tx, quizId);
    const position = await nextQuestionPosition(tx, quizId);
    const [question] = await tx
      .insert(quizQuestions)
      .values({
        quizId,
        prompt: clean.prompt,
        explanation: clean.explanation,
        points: clean.points,
        position,
      })
      .returning({ id: quizQuestions.id });
    if (!question) throw new Error('Failed to create question');
    await insertOptions(tx, question.id, clean.options);
  });
  return getForTutor(tutor.userId, quizId);
}

export async function updateQuestion(
  tutor: AuthUser,
  quizId: string,
  questionId: string,
  input: QuestionInput,
): Promise<TutorQuizDetail> {
  const clean = validateQuestionInput(input);
  await db.transaction(async (tx) => {
    await ownedQuiz(tx, tutor.userId, quizId);
    await assertUnlocked(tx, quizId);
    const [question] = await tx
      .select({ id: quizQuestions.id })
      .from(quizQuestions)
      .where(and(eq(quizQuestions.id, questionId), eq(quizQuestions.quizId, quizId)));
    if (!question) throw new AppError(404, 'Question not found');

    await tx
      .update(quizQuestions)
      .set({
        prompt: clean.prompt,
        explanation: clean.explanation,
        points: clean.points,
        updatedAt: new Date(),
      })
      .where(eq(quizQuestions.id, questionId));
    await tx.delete(quizOptions).where(eq(quizOptions.questionId, questionId));
    await insertOptions(tx, questionId, clean.options);
  });
  return getForTutor(tutor.userId, quizId);
}

export async function deleteQuestion(
  tutor: AuthUser,
  quizId: string,
  questionId: string,
): Promise<TutorQuizDetail> {
  await db.transaction(async (tx) => {
    await ownedQuiz(tx, tutor.userId, quizId);
    await assertUnlocked(tx, quizId);
    const [question] = await tx
      .select({ id: quizQuestions.id })
      .from(quizQuestions)
      .where(and(eq(quizQuestions.id, questionId), eq(quizQuestions.quizId, quizId)));
    if (!question) throw new AppError(404, 'Question not found');
    await tx.delete(quizOptions).where(eq(quizOptions.questionId, questionId));
    await tx.delete(quizQuestions).where(eq(quizQuestions.id, questionId));
  });
  return getForTutor(tutor.userId, quizId);
}

export async function publishQuiz(
  tutor: AuthUser,
  quizId: string,
): Promise<TutorQuizDetail> {
  await db.transaction(async (tx) => {
    const quiz = await ownedQuiz(tx, tutor.userId, quizId);
    if (quiz.status === 'published') return;

    const questions = await tx
      .select({ id: quizQuestions.id })
      .from(quizQuestions)
      .where(eq(quizQuestions.quizId, quizId));
    if (questions.length === 0) {
      throw new AppError(400, 'Add at least one question before publishing');
    }

    // Every question must have a valid number of options and exactly one key.
    const options = await tx
      .select({
        questionId: quizOptions.questionId,
        isCorrect: quizOptions.isCorrect,
      })
      .from(quizOptions)
      .where(inArray(quizOptions.questionId, questions.map((q) => q.id)));
    for (const question of questions) {
      const own = options.filter((option) => option.questionId === question.id);
      if (own.length < MIN_OPTIONS || own.length > MAX_OPTIONS) {
        throw new AppError(400, `Every question needs ${MIN_OPTIONS}–${MAX_OPTIONS} options before publishing`);
      }
      if (own.filter((option) => option.isCorrect).length !== 1) {
        throw new AppError(400, 'Every question needs exactly one correct option before publishing');
      }
    }

    await tx
      .update(quizzes)
      .set({ status: 'published', publishedAt: new Date(), updatedAt: new Date() })
      .where(eq(quizzes.id, quizId));
  });
  return getForTutor(tutor.userId, quizId);
}

export async function deleteQuiz(
  tutor: AuthUser,
  quizId: string,
): Promise<{ id: string }> {
  return db.transaction(async (tx) => {
    await ownedQuiz(tx, tutor.userId, quizId);
    if (await hasAttempts(tx, quizId)) {
      throw new AppError(409, 'A quiz with attempts cannot be deleted');
    }
    const questions = await tx
      .select({ id: quizQuestions.id })
      .from(quizQuestions)
      .where(eq(quizQuestions.quizId, quizId));
    if (questions.length > 0) {
      await tx
        .delete(quizOptions)
        .where(inArray(quizOptions.questionId, questions.map((q) => q.id)));
      await tx.delete(quizQuestions).where(eq(quizQuestions.quizId, quizId));
    }
    await tx.delete(quizTargets).where(eq(quizTargets.quizId, quizId));
    await tx.delete(quizzes).where(eq(quizzes.id, quizId));
    return { id: quizId };
  });
}

export async function listForTutor(tutorId: string): Promise<TutorQuizSummary[]> {
  const rows = await db
    .select({
      id: quizzes.id,
      title: quizzes.title,
      instructions: quizzes.instructions,
      status: quizzes.status,
      maxAttempts: quizzes.maxAttempts,
      timeLimitSeconds: quizzes.timeLimitSeconds,
      dueAt: quizzes.dueAt,
      createdAt: quizzes.createdAt,
      questionCount: sql<number>`count(distinct ${quizQuestions.id})`.mapWith(Number),
      targetCount: sql<number>`count(distinct ${quizTargets.id})`.mapWith(Number),
      attemptCount: sql<number>`count(distinct ${quizAttempts.id})`.mapWith(Number),
    })
    .from(quizzes)
    .leftJoin(quizQuestions, eq(quizQuestions.quizId, quizzes.id))
    .leftJoin(quizTargets, eq(quizTargets.quizId, quizzes.id))
    .leftJoin(quizAttempts, eq(quizAttempts.quizId, quizzes.id))
    .where(eq(quizzes.tutorId, tutorId))
    .groupBy(quizzes.id)
    .orderBy(sql`${quizzes.createdAt} desc`);
  return rows;
}

/** Assemble the tutor's full detail view: questions with the answer key,
 *  assigned tutees, whether the quiz is locked, and every attempt per tutee. */
export async function getForTutor(
  tutorId: string,
  quizId: string,
): Promise<TutorQuizDetail> {
  const quiz = await ownedQuiz(db, tutorId, quizId);

  const questions = await loadQuestionsAdmin(quizId);
  const targets = await db
    .select({ id: users.id, email: users.email })
    .from(quizTargets)
    .innerJoin(users, eq(users.id, quizTargets.tuteeId))
    .where(eq(quizTargets.quizId, quizId))
    .orderBy(asc(users.email));

  const attemptRows = await db
    .select({
      id: quizAttempts.id,
      tuteeId: quizAttempts.tuteeId,
      email: users.email,
      attemptNumber: quizAttempts.attemptNumber,
      submittedAt: quizAttempts.submittedAt,
      score: quizAttempts.score,
      maxPoints: quizAttempts.maxPoints,
      timeTakenSeconds: quizAttempts.timeTakenSeconds,
      timeLimitSeconds: quizAttempts.timeLimitSeconds,
    })
    .from(quizAttempts)
    .innerJoin(users, eq(users.id, quizAttempts.tuteeId))
    .where(eq(quizAttempts.quizId, quizId))
    .orderBy(asc(users.email), asc(quizAttempts.attemptNumber));

  const byTutee = new Map<string, TutorQuizAttempts>();
  for (const row of attemptRows) {
    const group =
      byTutee.get(row.tuteeId) ??
      { tutee: { id: row.tuteeId, email: row.email }, attempts: [] };
    group.attempts.push({
      id: row.id,
      attemptNumber: row.attemptNumber,
      submittedAt: row.submittedAt,
      score: row.score,
      maxPoints: row.maxPoints,
      timeTakenSeconds: row.timeTakenSeconds,
      timeLimitSeconds: row.timeLimitSeconds,
      exceededTimeLimit: exceeded(row.timeLimitSeconds, row.timeTakenSeconds),
    });
    byTutee.set(row.tuteeId, group);
  }

  return {
    ...toMeta(quiz),
    questions,
    targets,
    locked: attemptRows.length > 0,
    attemptsByTutee: [...byTutee.values()],
  };
}

/** Load a quiz's questions with the full answer key, ordered for display. */
export async function loadQuestionsAdmin(
  quizId: string,
): Promise<QuizQuestionAdmin[]> {
  const rows = await db
    .select({
      questionId: quizQuestions.id,
      prompt: quizQuestions.prompt,
      explanation: quizQuestions.explanation,
      points: quizQuestions.points,
      questionPosition: quizQuestions.position,
      optionId: quizOptions.id,
      optionText: quizOptions.text,
      isCorrect: quizOptions.isCorrect,
      optionPosition: quizOptions.position,
    })
    .from(quizQuestions)
    .leftJoin(quizOptions, eq(quizOptions.questionId, quizQuestions.id))
    .where(eq(quizQuestions.quizId, quizId))
    .orderBy(asc(quizQuestions.position), asc(quizOptions.position));

  const byQuestion = new Map<string, QuizQuestionAdmin>();
  const order: string[] = [];
  for (const row of rows) {
    let question = byQuestion.get(row.questionId);
    if (!question) {
      question = {
        id: row.questionId,
        prompt: row.prompt,
        explanation: row.explanation,
        points: row.points,
        position: row.questionPosition,
        options: [],
      };
      byQuestion.set(row.questionId, question);
      order.push(row.questionId);
    }
    if (row.optionId) {
      const option: QuizOptionAdmin = {
        id: row.optionId,
        text: row.optionText!,
        position: row.optionPosition!,
        isCorrect: row.isCorrect!,
      };
      question.options.push(option);
    }
  }
  return order.map((id) => byQuestion.get(id)!);
}

export function toMeta(quiz: QuizRow) {
  return {
    id: quiz.id,
    title: quiz.title,
    instructions: quiz.instructions,
    status: quiz.status,
    maxAttempts: quiz.maxAttempts,
    timeLimitSeconds: quiz.timeLimitSeconds,
    dueAt: quiz.dueAt,
    createdAt: quiz.createdAt,
  };
}

export function exceeded(
  timeLimitSeconds: number | null,
  timeTakenSeconds: number | null,
): boolean {
  return (
    timeLimitSeconds !== null &&
    timeTakenSeconds !== null &&
    timeTakenSeconds > timeLimitSeconds
  );
}
