import type { FastifyInstance } from 'fastify';
import { requireAuth, requireTutor, requireTutee } from '../../plugins/auth.js';
import { listTutees, listTutors } from './enrollments.service.js';

export async function enrollmentRoutes(app: FastifyInstance) {
  // Tutor: list the tutees enrolled with them (used to target assignments).
  app.get('/tutees', { preHandler: [requireAuth, requireTutor] }, async (request, reply) => {
    return reply.send(await listTutees(request.user!.userId));
  });

  // Tutee: list the tutors they are enrolled with.
  app.get('/tutors', { preHandler: [requireAuth, requireTutee] }, async (request, reply) => {
    return reply.send(await listTutors(request.user!.userId));
  });
}
