import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { db } from '../db/index.js';
import { tenants, tutors } from '../db/schema.js';
import { eq } from 'drizzle-orm';

type SignupBody =
  | { mode: 'create'; tenantName: string; email: string; password: string }
  | { mode: 'join'; tenantId: string; email: string; password: string };

export async function authRoutes(app: FastifyInstance) {
  // List tenants for the "join an existing organization" dropdown.
  app.get('/tenants', async () => {
    return db.select({ id: tenants.id, name: tenants.name }).from(tenants);
  });

  app.post('/auth/signup', async (request, reply) => {
    const body = request.body as SignupBody;
    const { mode, email, password } = body;

    if (!email || !password) {
      return reply.status(400).send({ error: 'Email and password are required' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // mode "create": make a new organization and its first tutor atomically.
    if (mode === 'create') {
      if (!body.tenantName) {
        return reply.status(400).send({ error: 'Organization name is required' });
      }
      const tutor = await db.transaction(async (tx) => {
        const [tenant] = await tx
          .insert(tenants)
          .values({ name: body.tenantName })
          .returning();
        if (!tenant) throw new Error('Failed to create organization');
        const [created] = await tx
          .insert(tutors)
          .values({ tenantId: tenant.id, email, passwordHash })
          .returning();
        if (!created) throw new Error('Failed to create tutor');
        return created;
      });
      return reply.send({ id: tutor.id, email: tutor.email });
    }

    // mode "join": attach the tutor to an existing organization.
    if (mode === 'join') {
      if (!body.tenantId) {
        return reply.status(400).send({ error: 'Organization is required' });
      }
      const [tenant] = await db
        .select()
        .from(tenants)
        .where(eq(tenants.id, body.tenantId));
      if (!tenant) {
        return reply.status(404).send({ error: 'Organization not found' });
      }
      const [tutor] = await db
        .insert(tutors)
        .values({ tenantId: tenant.id, email, passwordHash })
        .returning();
      if (!tutor) throw new Error('Failed to create tutor');
      return reply.send({ id: tutor.id, email: tutor.email });
    }

    return reply.status(400).send({ error: 'Invalid signup mode' });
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
