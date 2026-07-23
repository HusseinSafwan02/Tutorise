import type { FastifyInstance } from 'fastify';
import { requireAuth, requireTutor, requireTutee } from '../../plugins/auth.js';
import { readMultipart } from '../../lib/multipart.js';
import type { MarkInput } from './submissions.schema.js';
import * as service from './submissions.service.js';

export async function submissionRoutes(app: FastifyInstance) {
  // Tutee: upload the completed PDF for an assignment (once).
  app.post(
    '/assignments/:id/submit',
    { preHandler: [requireAuth, requireTutee] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { file } = await readMultipart(request);
      return reply.send(await service.submitAssignment(request.user!, id, file));
    },
  );

  // Signed download link for a submission PDF (owning tutee or the tutor).
  app.get(
    '/submissions/:id/file',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      return reply.send(await service.getSubmissionDownload(request.user!, id));
    },
  );

  // Review payload for the annotation modal (PDF url + annotations + marks).
  app.get(
    '/submissions/:id/review',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      return reply.send(await service.getReview(request.user!, id));
    },
  );

  // Tutor: record a grade + feedback for a submission.
  app.post(
    '/submissions/:id/mark',
    { preHandler: [requireAuth, requireTutor] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = (request.body ?? {}) as MarkInput;
      return reply.send(await service.markSubmission(request.user!, id, body));
    },
  );

  // Tutee: read their own submission (marks visible once marked).
  app.get(
    '/submissions/:id',
    { preHandler: [requireAuth, requireTutee] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      return reply.send(await service.getForTutee(request.user!.userId, id));
    },
  );
}
