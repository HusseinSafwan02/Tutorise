import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { db } from '../db/index.js';
import { tutors } from '../db/schema.js';
import { eq } from 'drizzle-orm';

export async function authRoutes(app: FastifyInstance) {
  app.post('/auth/signup', async (request, reply) => {
    const { tenantId, email, password } = request.body as {
      tenantId: string;
      email: string;
      password: string;
    };

    const passwordHash = await bcrypt.hash(password, 10);

    const [tutor] = await db
      .insert(tutors)
      .values({ tenantId, email, passwordHash })
      .returning();

    if (!tutor) {
      return reply.status(500).send({ error: 'Failed to create tutor' });
    }

    reply.send({ id: tutor.id, email: tutor.email });
  });

  app.post('/auth/login', async (request, reply) => {
    const { email, password } = request.body as { email: string; password: string };

    const [tutor] = await db.select().from(tutors).where(eq(tutors.email, email));

    if (!tutor || !(await bcrypt.compare(password, tutor.passwordHash))) {
      return reply.status(401).send({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { tutorId: tutor.id, tenantId: tutor.tenantId },
      process.env.JWT_SECRET!,
      { expiresIn: '7d' }
    );

    reply.send({ token });
  });
}