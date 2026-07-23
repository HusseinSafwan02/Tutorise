import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { tenants, users, invites } from '../../db/schema.js';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';
import type { SignupBody, LoginBody, PublicUser } from './auth.schema.js';

/** Create a new account, either as a new organization's owner or as a member joining via invite. */
export async function signup(body: SignupBody): Promise<PublicUser> {
  const { email, password } = body;

  // Reject duplicate emails up front for a clean message.
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email));
  if (existing) {
    throw new AppError(409, 'Email is already registered');
  }

  const passwordHash = await bcrypt.hash(password, 10);

  // mode "create": new organization + its single owner, atomically.
  if (body.mode === 'create') {
    const user = await db.transaction(async (tx) => {
      const [tenant] = await tx
        .insert(tenants)
        .values({ name: body.tenantName })
        .returning();
      if (!tenant) throw new Error('Failed to create organization');
      const [created] = await tx
        .insert(users)
        .values({ tenantId: tenant.id, email, passwordHash, role: 'owner' })
        .returning();
      if (!created) throw new Error('Failed to create user');
      return created;
    });
    return { id: user.id, email: user.email, role: user.role };
  }

  // mode "join": consume a valid invite and create a member.
  const [invite] = await db
    .select()
    .from(invites)
    .where(eq(invites.code, body.code));
  if (!invite) {
    throw new AppError(404, 'Invalid invite code');
  }
  if (invite.usedAt) {
    throw new AppError(409, 'Invite code has already been used');
  }
  if (invite.expiresAt && invite.expiresAt < new Date()) {
    throw new AppError(410, 'Invite code has expired');
  }

  const user = await db.transaction(async (tx) => {
    // Atomically claim the invite; empty result means it was just used.
    const claimed = await tx
      .update(invites)
      .set({ usedAt: new Date() })
      .where(and(eq(invites.id, invite.id), isNull(invites.usedAt)))
      .returning({ id: invites.id });
    if (claimed.length === 0) {
      throw new AppError(409, 'Invite code has already been used');
    }
    const [created] = await tx
      .insert(users)
      .values({ tenantId: invite.tenantId, email, passwordHash, role: 'member' })
      .returning();
    if (!created) throw new Error('Failed to create user');
    return created;
  });

  return { id: user.id, email: user.email, role: user.role };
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
