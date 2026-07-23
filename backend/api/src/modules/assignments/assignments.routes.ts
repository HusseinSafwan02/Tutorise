import type { FastifyInstance } from 'fastify';
import { requireAuth, requireTutor, requireTutee } from '../../plugins/auth.js';
import { readMultipart } from '../../lib/multipart.js';
import { AppError } from '../../lib/errors.js';
import * as service from './assignments.service.js';

function parseTuteeIds(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    throw new AppError(400, 'tuteeIds must be a JSON array of ids');
  }
}

function parseDueAt(raw: string | undefined): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) throw new AppError(400, 'dueAt is not a valid date');
  return d;
}

export async function assignmentRoutes(app: FastifyInstance) {
  // Tutor: create an assignment (multipart: title, instructions?, dueAt?,
  // tuteeIds JSON array, and the question PDF file).
  app.post(
    '/assignments',
    { preHandler: [requireAuth, requireTutor] },
    async (request, reply) => {
      const { fields, file } = await readMultipart(request);
      const created = await service.createAssignment(
        request.user!,
        {
          title: fields.title ?? '',
          instructions: fields.instructions ?? null,
          dueAt: parseDueAt(fields.dueAt),
          tuteeIds: parseTuteeIds(fields.tuteeIds),
        },
        file,
      );
      return reply.send(created);
    },
  );

  // List assignments: a tutor sees the ones they created; a tutee sees the
  // ones assigned to them. Admins have none.
  app.get('/assignments', { preHandler: [requireAuth] }, async (request, reply) => {
    const user = request.user!;
    if (user.role === 'tutor') return reply.send(await service.listForTutor(user.userId));
    if (user.role === 'tutee') return reply.send(await service.listForTutee(user.userId));
    return reply.send([]);
  });

  // Tutor: per-tutee status for one of their assignments.
  app.get(
    '/assignments/:id',
    { preHandler: [requireAuth, requireTutor] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      return reply.send(await service.getForTutor(request.user!.userId, id));
    },
  );

  // Signed download link for the question PDF (tutor owner or targeted tutee).
  app.get(
    '/assignments/:id/question',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      return reply.send(await service.getQuestionDownload(request.user!, id));
    },
  );

  // Tutor: assignments they've given to a specific (enrolled) tutee.
  app.get(
    '/tutees/:tuteeId/assignments',
    { preHandler: [requireAuth, requireTutor] },
    async (request, reply) => {
      const { tuteeId } = request.params as { tuteeId: string };
      return reply.send(await service.listForTutorByTutee(request.user!.userId, tuteeId));
    },
  );

  // Tutee: assignments given to them by a specific (enrolled) tutor.
  app.get(
    '/tutors/:tutorId/assignments',
    { preHandler: [requireAuth, requireTutee] },
    async (request, reply) => {
      const { tutorId } = request.params as { tutorId: string };
      return reply.send(await service.listForTuteeByTutor(request.user!.userId, tutorId));
    },
  );
}
