import type { FastifyInstance } from 'fastify';
import type {
  OrgSignupBody,
  TutorSignupBody,
  TuteeSignupBody,
  LoginBody,
} from './auth.schema.js';
import * as authService from './auth.service.js';

export async function authRoutes(app: FastifyInstance) {
  // Organisation signup: org details + an admin owner email.
  app.post('/auth/signup/organisation', async (request, reply) => {
    const body = request.body as OrgSignupBody;
    if (!body?.orgName || !body?.email || !body?.password) {
      return reply
        .status(400)
        .send({ error: 'Organisation name, email and password are required' });
    }
    const user = await authService.signupOrganisation(body);
    return reply.send(user);
  });

  // Tutor signup: independent, or joining an org via inviteCode.
  app.post('/auth/signup/tutor', async (request, reply) => {
    const body = request.body as TutorSignupBody;
    if (!body?.email || !body?.password) {
      return reply.status(400).send({ error: 'Email and password are required' });
    }
    const user = await authService.signupTutor(body);
    return reply.send(user);
  });

  // Tutee signup: independent, or via a tutor/org inviteCode.
  app.post('/auth/signup/tutee', async (request, reply) => {
    const body = request.body as TuteeSignupBody;
    if (!body?.email || !body?.password) {
      return reply.status(400).send({ error: 'Email and password are required' });
    }
    const user = await authService.signupTutee(body);
    return reply.send(user);
  });

  app.post('/auth/login', async (request, reply) => {
    const body = request.body as LoginBody;
    const result = await authService.login(body);
    return reply.send(result);
  });
}
