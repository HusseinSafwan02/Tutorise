import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import { db, type Tx } from '../../db/index.js';
import { tenants, users, enrollments } from '../../db/schema.js';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';
import { claimInvite } from '../invites/invites.service.js';
import type {
  OrgSignupBody,
  TutorSignupBody,
  TuteeSignupBody,
  LoginBody,
  PublicUser,
} from './auth.schema.js';

/** Reject a duplicate email up front for a clean message (also guarded by a unique constraint). */
async function assertEmailAvailable(tx: Tx, email: string) {
  const [existing] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email));
  if (existing) {
    throw new AppError(409, 'Email is already registered');
  }
}

function toPublicUser(user: {
  id: string;
  email: string;
  role: 'admin' | 'tutor' | 'tutee';
  tenantId: string | null;
}): PublicUser {
  return { id: user.id, email: user.email, role: user.role, tenantId: user.tenantId };
}

/** Organisation signup: create the org and its admin owner atomically. */
export async function signupOrganisation(body: OrgSignupBody): Promise<PublicUser> {
  const passwordHash = await bcrypt.hash(body.password, 10);

  const user = await db.transaction(async (tx) => {
    await assertEmailAvailable(tx, body.email);

    const [tenant] = await tx.insert(tenants).values({ name: body.orgName }).returning();
    if (!tenant) throw new Error('Failed to create organisation');

    const [admin] = await tx
      .insert(users)
      .values({ tenantId: tenant.id, email: body.email, passwordHash, role: 'admin' })
      .returning();
    if (!admin) throw new Error('Failed to create admin');

    // Circular reference: the tenant owns the admin who owns the tenant.
    await tx.update(tenants).set({ ownerId: admin.id }).where(eq(tenants.id, tenant.id));

    return admin;
  });

  return toPublicUser(user);
}

/** Tutor signup: independent (no org) or joining an org via an invite code. */
export async function signupTutor(body: TutorSignupBody): Promise<PublicUser> {
  const passwordHash = await bcrypt.hash(body.password, 10);

  const user = await db.transaction(async (tx) => {
    await assertEmailAvailable(tx, body.email);

    let tenantId: string | null = null;
    if (body.inviteCode) {
      const invite = await claimInvite(tx, body.inviteCode, 'tutor');
      tenantId = invite.tenantId;
    }

    const [created] = await tx
      .insert(users)
      .values({ tenantId, email: body.email, passwordHash, role: 'tutor' })
      .returning();
    if (!created) throw new Error('Failed to create tutor');
    return created;
  });

  return toPublicUser(user);
}

/**
 * Tutee signup: independent, or joining via an invite code. If the code was
 * created by a tutor, the tutee is auto-enrolled with that tutor. If it was
 * created by an org admin, the tutee simply joins that organisation.
 */
export async function signupTutee(body: TuteeSignupBody): Promise<PublicUser> {
  const passwordHash = await bcrypt.hash(body.password, 10);

  const user = await db.transaction(async (tx) => {
    await assertEmailAvailable(tx, body.email);

    let tenantId: string | null = null;
    let enrollWithTutorId: string | null = null;

    if (body.inviteCode) {
      const invite = await claimInvite(tx, body.inviteCode, 'tutee');
      tenantId = invite.tenantId;

      // Enroll with the inviter only if they are a tutor (admins just add to the org).
      const [inviter] = await tx
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, invite.createdBy));
      if (inviter?.role === 'tutor') {
        enrollWithTutorId = invite.createdBy;
      }
    }

    const [created] = await tx
      .insert(users)
      .values({ tenantId, email: body.email, passwordHash, role: 'tutee' })
      .returning();
    if (!created) throw new Error('Failed to create tutee');

    if (enrollWithTutorId) {
      await tx
        .insert(enrollments)
        .values({ tuteeId: created.id, tutorId: enrollWithTutorId });
    }

    return created;
  });

  return toPublicUser(user);
}

/** Verify credentials and issue a signed JWT. */
export async function login(body: LoginBody): Promise<{ token: string }> {
  const [user] = await db.select().from(users).where(eq(users.email, body.email));

  if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) {
    throw new AppError(401, 'Invalid credentials');
  }

  const token = jwt.sign(
    { userId: user.id, tenantId: user.tenantId, role: user.role },
    env.JWT_SECRET,
    { expiresIn: '7d' },
  );

  return { token };
}
