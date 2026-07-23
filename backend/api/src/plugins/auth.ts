import type { FastifyReply, FastifyRequest } from 'fastify';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export type AuthUser = {
  userId: string;
  tenantId: string | null;
  role: 'admin' | 'tutor' | 'tutee';
};

// Make the authenticated user available on the request.
declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthUser;
  }
}

/** preHandler: require a valid JWT and attach the user to the request. */
export async function requireAuth(request: FastifyRequest, reply: FastifyReply) {
  const header = request.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return reply
      .status(401)
      .send({ error: 'Missing or invalid authorization header' });
  }
  try {
    request.user = jwt.verify(
      header.slice('Bearer '.length),
      env.JWT_SECRET,
    ) as AuthUser;
  } catch {
    return reply.status(401).send({ error: 'Invalid or expired token' });
  }
}

/**
 * preHandler: require the authenticated user to be an organisation admin
 * (the owner/manager of an org). Runs after requireAuth.
 */
export async function requireAdmin(request: FastifyRequest, reply: FastifyReply) {
  if (request.user?.role !== 'admin' || !request.user.tenantId) {
    return reply.status(403).send({ error: 'Organisation admin access required' });
  }
}

/** preHandler: require the authenticated user to be a tutor. Runs after requireAuth. */
export async function requireTutor(request: FastifyRequest, reply: FastifyReply) {
  if (request.user?.role !== 'tutor') {
    return reply.status(403).send({ error: 'Tutor access required' });
  }
}

/** preHandler: require the authenticated user to be a tutee. Runs after requireAuth. */
export async function requireTutee(request: FastifyRequest, reply: FastifyReply) {
  if (request.user?.role !== 'tutee') {
    return reply.status(403).send({ error: 'Tutee access required' });
  }
}
