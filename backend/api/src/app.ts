import Fastify from 'fastify';
import type { FastifyError } from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import { env, MAX_PDF_BYTES } from './config/env.js';
import { AppError } from './lib/errors.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { inviteRoutes } from './modules/invites/invites.routes.js';
import { memberRoutes } from './modules/members/members.routes.js';
import { assignmentRoutes } from './modules/assignments/assignments.routes.js';
import { submissionRoutes } from './modules/submissions/submissions.routes.js';
import { enrollmentRoutes } from './modules/enrollments/enrollments.routes.js';
import { lessonRoutes } from './modules/lessons/lessons.routes.js';
import { lessonNoteRoutes } from './modules/lessons/lesson-notes.routes.js';
import { quizRoutes } from './modules/quizzes/quizzes.routes.js';
import { quizAttemptRoutes } from './modules/quizzes/quiz-attempts.routes.js';

/** Build and configure the Fastify instance without starting it (used by index.ts and tests). */
export function buildApp() {
  const app = Fastify({ logger: true });

  app.register(cors, {
    origin: env.CORS_ORIGIN || true,
    // @fastify/cors defaults to GET,HEAD,POST only; the API also uses these.
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
  });

  // Worksheet uploads. One file per request, capped at the PDF size limit.
  app.register(multipart, {
    limits: { fileSize: MAX_PDF_BYTES, files: 1 },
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
  app.register(assignmentRoutes);
  app.register(submissionRoutes);
  app.register(enrollmentRoutes);
  app.register(lessonRoutes);
  app.register(lessonNoteRoutes);
  app.register(quizRoutes);
  app.register(quizAttemptRoutes);

  app.get('/', (_request, reply) => {
    reply.send({ hello: 'world' });
  });

  return app;
}
