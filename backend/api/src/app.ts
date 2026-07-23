import Fastify from 'fastify';
import type { FastifyError } from 'fastify';
import cors from '@fastify/cors';
import { env } from './config/env.js';
import { AppError } from './lib/errors.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { inviteRoutes } from './modules/invites/invites.routes.js';
import { memberRoutes } from './modules/members/members.routes.js';

/** Build and configure the Fastify instance without starting it (used by index.ts and tests). */
export function buildApp() {
  const app = Fastify({ logger: true });

  app.register(cors, {
    origin: env.CORS_ORIGIN || true,
  });

  // Translate thrown errors into responses. AppError carries its own status;
  // anything else is treated as an unexpected 500.
  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({ error: error.message });
    }
    if (typeof error.statusCode === 'number' && error.statusCode < 500) {
      return reply.status(error.statusCode).send({ error: error.message });
    }
    request.log.error(error);
    return reply.status(500).send({ error: 'Internal server error' });
  });

  app.register(authRoutes);
  app.register(inviteRoutes);
  app.register(memberRoutes);

  app.get('/', (_request, reply) => {
    reply.send({ hello: 'world' });
  });

  return app;
}
