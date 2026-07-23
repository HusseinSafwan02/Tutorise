import { randomBytes } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { db, type Tx } from '../../db/index.js';
import { invites } from '../../db/schema.js';
import { AppError } from '../../lib/errors.js';
import type { AuthUser } from '../../plugins/auth.js';
import type { InviteRole } from './invites.schema.js';

function generateCode() {
  return randomBytes(9).toString('base64url');
}

/**
 * Create an invite code.
 *
 * - Admins may invite tutors or tutees into their organisation.
 * - Tutors may invite tutees only (to enroll with them). The invite carries
 *   the tutor's tenant_id, which may be null for an independent tutor.
 */
export async function createInvite(
  user: AuthUser,
  grantsRole: InviteRole,
  expiresInDays?: number,
) {
  if (user.role === 'tutee') {
    throw new AppError(403, 'Tutees cannot create invites');
  }
  if (user.role === 'tutor' && grantsRole !== 'tutee') {
    throw new AppError(403, 'Tutors can only invite tutees');
  }

  const expiresAt =
    typeof expiresInDays === 'number'
      ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000)
      : null;

  const [invite] = await db
    .insert(invites)
    .values({
      tenantId: user.tenantId,
      grantsRole,
      code: generateCode(),
      createdBy: user.userId,
      expiresAt,
    })
    .returning({ code: invites.code, expiresAt: invites.expiresAt });
  if (!invite) throw new AppError(500, 'Failed to create invite');

  return invite;
}

/**
 * Validate and atomically consume an invite inside an existing transaction.
 * Returns the invite row so the caller can read tenant_id / created_by.
 * Throws an AppError if the code is invalid, used, expired, or the wrong kind.
 */
export async function claimInvite(tx: Tx, code: string, expectedRole: InviteRole) {
  const [invite] = await tx.select().from(invites).where(eq(invites.code, code));
  if (!invite) {
    throw new AppError(404, 'Invalid invite code');
  }
  if (invite.grantsRole !== expectedRole) {
    throw new AppError(409, `This invite is for a ${invite.grantsRole}, not a ${expectedRole}`);
  }
  if (invite.usedAt) {
    throw new AppError(409, 'Invite code has already been used');
  }
  if (invite.expiresAt && invite.expiresAt < new Date()) {
    throw new AppError(410, 'Invite code has expired');
  }

  // Atomically claim it; empty result means it was just used by a concurrent request.
  const claimed = await tx
    .update(invites)
    .set({ usedAt: new Date() })
    .where(and(eq(invites.id, invite.id), isNull(invites.usedAt)))
    .returning({ id: invites.id });
  if (claimed.length === 0) {
    throw new AppError(409, 'Invite code has already been used');
  }

  return invite;
}
