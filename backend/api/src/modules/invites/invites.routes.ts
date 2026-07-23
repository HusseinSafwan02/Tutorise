import type { FastifyInstance } from 'fastify';
import { requireAuth, requireOwner } from '../../plugins/auth.js';
import type { CreateInviteBody } from './invites.schema.js';
import { createInvite } from './invites.service.js';

export async function inviteRoutes(app: FastifyInstance) {
  // Owner-only: create an invite code for the owner's organization.
  app.post(
    '/invites',
    { preHandler: [requireAuth, requireOwner] },
    async (request, reply) => {
      const { expiresInDays } = (request.body ?? {}) as CreateInviteBody;
      const invite = await createInvite(request.user!, expiresInDays);
      return reply.send(invite);
    },
  );
}
