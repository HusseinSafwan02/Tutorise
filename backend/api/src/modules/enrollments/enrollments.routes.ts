import type { FastifyInstance } from 'fastify';
import { requireAuth, requireTutor } from '../../plugins/auth.js';
import { listTutees } from './enrollments.service.js';

export async function enrollmentRoutes(app: FastifyInstance) {
  // Tutor: list the tutees enrolled with them (used to target assignments).
  app.get('/tutees', { preHandler: [requireAuth, requireTutor] }, async (request, reply) => {
    return reply.send(await listTutees(request.user!.userId));
  });
}
