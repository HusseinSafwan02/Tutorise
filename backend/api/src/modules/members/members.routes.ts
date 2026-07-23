import type { FastifyInstance } from 'fastify';
import { requireAuth, requireAdmin } from '../../plugins/auth.js';
import { listMembers } from './members.service.js';

export async function memberRoutes(app: FastifyInstance) {
  // Admin-only: list the members of the admin's own organisation. Scoping is
  // driven by the JWT's tenantId (guaranteed non-null by requireAdmin), so an
  // admin can only ever see members of the organisation they belong to.
  app.get(
    '/members',
    { preHandler: [requireAuth, requireAdmin] },
    async (request, reply) => {
      const members = await listMembers(request.user!.tenantId!);
      return reply.send(members);
    },
  );
}
