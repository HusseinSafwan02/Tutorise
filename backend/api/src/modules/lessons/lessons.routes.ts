import type { FastifyInstance } from 'fastify';
import { requireAuth, requireTutor } from '../../plugins/auth.js';
import { AppError } from '../../lib/errors.js';
import type {
  CreateLessonInput,
  UpdateLessonInput,
} from './lessons.schema.js';
import * as service from './lessons.service.js';

type LessonBody = {
  title?: unknown;
  description?: unknown;
  startsAt?: unknown;
  endsAt?: unknown;
  tuteeIds?: unknown;
  assignmentId?: unknown;
};

function parseAssignmentId(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') {
    throw new AppError(400, 'assignmentId must be a string or null');
  }
  return value;
}

function parseDate(value: unknown, field: string): Date {
  if (typeof value !== 'string') {
    throw new AppError(400, `${field} is required`);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(400, `${field} is not a valid date`);
  }
  return date;
}

function parseTuteeIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    throw new AppError(400, 'tuteeIds must be an array');
  }
  return value.map(String);
}

function createInput(body: LessonBody): CreateLessonInput {
  return {
    title: typeof body.title === 'string' ? body.title : '',
    description: typeof body.description === 'string' ? body.description : null,
    startsAt: parseDate(body.startsAt, 'startsAt'),
    endsAt: parseDate(body.endsAt, 'endsAt'),
    tuteeIds: parseTuteeIds(body.tuteeIds),
    assignmentId: parseAssignmentId(body.assignmentId),
  };
}

function updateInput(body: LessonBody): UpdateLessonInput {
  return {
    ...(body.title !== undefined
      ? { title: typeof body.title === 'string' ? body.title : '' }
      : {}),
    ...(body.description !== undefined
      ? {
          description:
            typeof body.description === 'string' ? body.description : null,
        }
      : {}),
    ...(body.startsAt !== undefined
      ? { startsAt: parseDate(body.startsAt, 'startsAt') }
      : {}),
    ...(body.endsAt !== undefined
      ? { endsAt: parseDate(body.endsAt, 'endsAt') }
      : {}),
    ...(body.tuteeIds !== undefined
      ? { tuteeIds: parseTuteeIds(body.tuteeIds) }
      : {}),
    ...(body.assignmentId !== undefined
      ? { assignmentId: parseAssignmentId(body.assignmentId) }
      : {}),
  };
}

export async function lessonRoutes(app: FastifyInstance) {
  app.post(
    '/lessons/eligible-assignments',
    { preHandler: [requireAuth, requireTutor] },
    async (request, reply) => {
      const body = (request.body ?? {}) as { tuteeIds?: unknown };
      return reply.send(
        await service.listEligibleAssignments(
          request.user!,
          parseTuteeIds(body.tuteeIds),
        ),
      );
    },
  );

  app.post(
    '/lessons',
    { preHandler: [requireAuth, requireTutor] },
    async (request, reply) => {
      const lesson = await service.createLesson(
        request.user!,
        createInput((request.body ?? {}) as LessonBody),
      );
      return reply.send(lesson);
    },
  );

  app.get(
    '/lessons',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const query = request.query as { from?: string; to?: string };
      const from = parseDate(query.from, 'from');
      const to = parseDate(query.to, 'to');
      return reply.send(await service.listLessons(request.user!, from, to));
    },
  );

  app.get(
    '/lessons/:id',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      return reply.send(await service.getLesson(request.user!, id));
    },
  );

  app.patch(
    '/lessons/:id',
    { preHandler: [requireAuth, requireTutor] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      return reply.send(
        await service.updateLesson(
          request.user!,
          id,
          updateInput((request.body ?? {}) as LessonBody),
        ),
      );
    },
  );

  app.post(
    '/lessons/:id/cancel',
    { preHandler: [requireAuth, requireTutor] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      return reply.send(await service.cancelLesson(request.user!.userId, id));
    },
  );

  app.post(
    '/lessons/:id/complete',
    { preHandler: [requireAuth, requireTutor] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      return reply.send(await service.completeLesson(request.user!.userId, id));
    },
  );
}
