import type { FastifyInstance } from 'fastify';
import type { SignupBody, LoginBody } from './auth.schema.js';
import * as authService from './auth.service.js';

export async function authRoutes(app: FastifyInstance) {
  app.post('/auth/signup', async (request, reply) => {
    const body = request.body as SignupBody;

    if (!body?.email || !body?.password) {
      return reply.status(400).send({ error: 'Email and password are required' });
    }
    if (body.mode === 'create' && !body.tenantName) {
      return reply.status(400).send({ error: 'Organization name is required' });
    }
    if (body.mode === 'join' && !body.code) {
      return reply.status(400).send({ error: 'Invite code is required' });
    }
    if (body.mode !== 'create' && body.mode !== 'join') {
      return reply.status(400).send({ error: 'Invalid signup mode' });
    }

    const user = await authService.signup(body);
    return reply.send(user);
  });

  app.post('/auth/login', async (request, reply) => {
    const body = request.body as LoginBody;
    const result = await authService.login(body);
    return reply.send(result);
  });
}
