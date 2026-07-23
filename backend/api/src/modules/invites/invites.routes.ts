import type { FastifyInstance } from 'fastify';
import { requireAuth } from '../../plugins/auth.js';
import type { CreateInviteBody } from './invites.schema.js';
import { createInvite } from './invites.service.js';

export async function inviteRoutes(app: FastifyInstance) {
  // Admins and tutors may create invite codes (authorization is enforced in
  // the service based on the caller's role and the role being granted).
  app.post(
    '/invites',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const body = (request.body ?? {}) as CreateInviteBody;
      if (body.grantsRole !== 'tutor' && body.grantsRole !== 'tutee') {
        return reply.status(400).send({ error: 'grantsRole must be "tutor" or "tutee"' });
      }
      const invite = await createInvite(request.user!, body.grantsRole, body.expiresInDays);
      return reply.send(invite);
    },
  );
}
