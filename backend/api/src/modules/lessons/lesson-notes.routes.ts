import type { FastifyInstance } from 'fastify';
import { AppError } from '../../lib/errors.js';
import { readMultipart } from '../../lib/multipart.js';
import {
  requireAuth,
  requireTutor,
} from '../../plugins/auth.js';
import * as service from './lesson-notes.service.js';

export async function lessonNoteRoutes(app: FastifyInstance) {
  app.post(
    '/lessons/:id/notes',
    { preHandler: [requireAuth, requireTutor] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { fields, file } = await readMultipart(request);
      return reply.send(
        await service.addLessonNote(request.user!, id, fields.title, file),
      );
    },
  );

  app.patch(
    '/lessons/:lessonId/notes/:noteId',
    { preHandler: [requireAuth, requireTutor] },
    async (request, reply) => {
      const { lessonId, noteId } = request.params as {
        lessonId: string;
        noteId: string;
      };
      const body = (request.body ?? {}) as { title?: unknown };
      if (
        body.title !== null &&
        body.title !== undefined &&
        typeof body.title !== 'string'
      ) {
        throw new AppError(400, 'title must be a string or null');
      }
      return reply.send(
        await service.renameLessonNote(
          request.user!.userId,
          lessonId,
          noteId,
          typeof body.title === 'string' ? body.title : null,
        ),
      );
    },
  );

  app.put(
    '/lessons/:lessonId/notes/:noteId/file',
    { preHandler: [requireAuth, requireTutor] },
    async (request, reply) => {
      const { lessonId, noteId } = request.params as {
        lessonId: string;
        noteId: string;
      };
      const { file } = await readMultipart(request);
      return reply.send(
        await service.replaceLessonNote(
          request.user!.userId,
          lessonId,
          noteId,
          file,
        ),
      );
    },
  );

  app.delete(
    '/lessons/:lessonId/notes/:noteId',
    { preHandler: [requireAuth, requireTutor] },
    async (request, reply) => {
      const { lessonId, noteId } = request.params as {
        lessonId: string;
        noteId: string;
      };
      return reply.send(
        await service.deleteLessonNote(
          request.user!.userId,
          lessonId,
          noteId,
        ),
      );
    },
  );

  app.get(
    '/lessons/:lessonId/notes/:noteId/file',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { lessonId, noteId } = request.params as {
        lessonId: string;
        noteId: string;
      };
      return reply.send(
        await service.getLessonNoteFile(request.user!, lessonId, noteId),
      );
    },
  );
}
