import type { FastifyInstance } from 'fastify';
import { requireAuth, requireTutor } from '../../plugins/auth.js';
import { AppError } from '../../lib/errors.js';
import * as service from './quizzes.service.js';
import * as attempts from './quiz-attempts.service.js';
import type {
  CreateQuizInput,
  OptionInput,
  QuestionInput,
  UpdateQuizInput,
} from './quizzes.schema.js';

type Body = Record<string, unknown>;

function asString(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new AppError(400, `${field} must be a string`);
  return value;
}

function optionalString(value: unknown, field: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw new AppError(400, `${field} must be a string or null`);
  return value;
}

function asNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    throw new AppError(400, `${field} must be a number`);
  }
  return value;
}

function optionalNumber(value: unknown, field: string): number | null {
  if (value === null || value === undefined) return null;
  return asNumber(value, field);
}

function parseDate(value: unknown, field: string): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') throw new AppError(400, `${field} must be an ISO date string`);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new AppError(400, `${field} is not a valid date`);
  return date;
}

function parseTuteeIds(value: unknown): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new AppError(400, 'tuteeIds must be an array');
  return value.map(String);
}

function parseOptions(value: unknown): OptionInput[] {
  if (!Array.isArray(value)) throw new AppError(400, 'options must be an array');
  return value.map((raw) => {
    const option = (raw ?? {}) as Body;
    return {
      text: asString(option.text, 'option text'),
      isCorrect: option.isCorrect === true,
    };
  });
}

function parseQuestion(body: Body): QuestionInput {
  return {
    prompt: asString(body.prompt, 'prompt'),
    explanation: optionalString(body.explanation, 'explanation'),
    points: body.points === undefined ? 1 : asNumber(body.points, 'points'),
    options: parseOptions(body.options),
  };
}

function parseCreate(body: Body): CreateQuizInput {
  return {
    title: asString(body.title ?? '', 'title'),
    instructions: optionalString(body.instructions, 'instructions'),
    maxAttempts: body.maxAttempts === undefined ? 1 : asNumber(body.maxAttempts, 'maxAttempts'),
    timeLimitSeconds: optionalNumber(body.timeLimitSeconds, 'timeLimitSeconds'),
    dueAt: parseDate(body.dueAt, 'dueAt'),
    tuteeIds: parseTuteeIds(body.tuteeIds),
  };
}

function parseUpdate(body: Body): UpdateQuizInput {
  return {
    ...(body.title !== undefined ? { title: asString(body.title, 'title') } : {}),
    ...(body.instructions !== undefined
      ? { instructions: optionalString(body.instructions, 'instructions') }
      : {}),
    ...(body.maxAttempts !== undefined
      ? { maxAttempts: asNumber(body.maxAttempts, 'maxAttempts') }
      : {}),
    ...(body.timeLimitSeconds !== undefined
      ? { timeLimitSeconds: optionalNumber(body.timeLimitSeconds, 'timeLimitSeconds') }
      : {}),
    ...(body.dueAt !== undefined ? { dueAt: parseDate(body.dueAt, 'dueAt') } : {}),
    ...(body.tuteeIds !== undefined ? { tuteeIds: parseTuteeIds(body.tuteeIds) } : {}),
  };
}

export async function quizRoutes(app: FastifyInstance) {
  // List quizzes: a tutor sees the ones they authored; a tutee sees published
  // quizzes assigned to them. Admins have none.
  app.get('/quizzes', { preHandler: [requireAuth] }, async (request, reply) => {
    const user = request.user!;
    if (user.role === 'tutor') return reply.send(await service.listForTutor(user.userId));
    if (user.role === 'tutee') return reply.send(await attempts.listForTutee(user.userId));
    return reply.send([]);
  });

  app.post('/quizzes', { preHandler: [requireAuth, requireTutor] }, async (request, reply) => {
    return reply.send(
      await service.createQuiz(request.user!, parseCreate((request.body ?? {}) as Body)),
    );
  });

  app.get('/quizzes/:id', { preHandler: [requireAuth, requireTutor] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    return reply.send(await service.getForTutor(request.user!.userId, id));
  });

  app.patch('/quizzes/:id', { preHandler: [requireAuth, requireTutor] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    return reply.send(
      await service.updateQuiz(request.user!, id, parseUpdate((request.body ?? {}) as Body)),
    );
  });

  app.post('/quizzes/:id/publish', { preHandler: [requireAuth, requireTutor] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    return reply.send(await service.publishQuiz(request.user!, id));
  });

  app.delete('/quizzes/:id', { preHandler: [requireAuth, requireTutor] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    return reply.send(await service.deleteQuiz(request.user!, id));
  });

  app.post('/quizzes/:id/questions', { preHandler: [requireAuth, requireTutor] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    return reply.send(
      await service.addQuestion(request.user!, id, parseQuestion((request.body ?? {}) as Body)),
    );
  });

  app.patch(
    '/quizzes/:id/questions/:questionId',
    { preHandler: [requireAuth, requireTutor] },
    async (request, reply) => {
      const { id, questionId } = request.params as { id: string; questionId: string };
      return reply.send(
        await service.updateQuestion(
          request.user!,
          id,
          questionId,
          parseQuestion((request.body ?? {}) as Body),
        ),
      );
    },
  );

  app.delete(
    '/quizzes/:id/questions/:questionId',
    { preHandler: [requireAuth, requireTutor] },
    async (request, reply) => {
      const { id, questionId } = request.params as { id: string; questionId: string };
      return reply.send(await service.deleteQuestion(request.user!, id, questionId));
    },
  );
}
