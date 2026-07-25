import type { FastifyInstance } from 'fastify';
import { requireAuth, requireTutee } from '../../plugins/auth.js';
import { AppError } from '../../lib/errors.js';
import * as service from './quiz-attempts.service.js';
import type { SubmitAnswer, SubmitAttemptInput } from './quizzes.schema.js';

function parseSubmit(body: Record<string, unknown>): SubmitAttemptInput {
  if (!Array.isArray(body.answers)) {
    throw new AppError(400, 'answers must be an array');
  }
  const answers: SubmitAnswer[] = body.answers.map((raw) => {
    const answer = (raw ?? {}) as Record<string, unknown>;
    if (typeof answer.questionId !== 'string') {
      throw new AppError(400, 'each answer needs a questionId');
    }
    const selected = answer.selectedOptionId;
    if (selected !== null && selected !== undefined && typeof selected !== 'string') {
      throw new AppError(400, 'selectedOptionId must be a string or null');
    }
    return {
      questionId: answer.questionId,
      selectedOptionId: typeof selected === 'string' ? selected : null,
    };
  });
  return { answers };
}

export async function quizAttemptRoutes(app: FastifyInstance) {
  // Tutee: landing payload for taking a quiz (questions without the answer key).
  app.get('/quizzes/:id/take', { preHandler: [requireAuth, requireTutee] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    return reply.send(await service.getTake(request.user!, id));
  });

  // Tutee: start (or resume) an attempt.
  app.post('/quizzes/:id/attempts', { preHandler: [requireAuth, requireTutee] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    return reply.send(await service.startAttempt(request.user!, id));
  });

  // Tutee: submit an attempt; returns the graded review.
  app.post(
    '/quizzes/:id/attempts/:attemptId/submit',
    { preHandler: [requireAuth, requireTutee] },
    async (request, reply) => {
      const { id, attemptId } = request.params as { id: string; attemptId: string };
      return reply.send(
        await service.submitAttempt(
          request.user!,
          id,
          attemptId,
          parseSubmit((request.body ?? {}) as Record<string, unknown>),
        ),
      );
    },
  );

  // Owning tutee or the quiz's tutor: the graded review for a submitted attempt.
  app.get(
    '/quizzes/:id/attempts/:attemptId',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id, attemptId } = request.params as { id: string; attemptId: string };
      return reply.send(await service.getReview(request.user!, id, attemptId));
    },
  );
}
