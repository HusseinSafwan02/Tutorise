import { randomBytes } from 'node:crypto';
import { db } from '../../db/index.js';
import { invites } from '../../db/schema.js';
import { AppError } from '../../lib/errors.js';
import type { AuthUser } from '../../plugins/auth.js';

function generateCode() {
  return randomBytes(9).toString('base64url');
}

/** Create an invite code scoped to the given user's organization. */
export async function createInvite(user: AuthUser, expiresInDays?: number) {
  const expiresAt =
    typeof expiresInDays === 'number'
      ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000)
      : null;

  const [invite] = await db
    .insert(invites)
    .values({
      tenantId: user.tenantId,
      code: generateCode(),
      createdBy: user.userId,
      expiresAt,
    })
    .returning({ code: invites.code, expiresAt: invites.expiresAt });
  if (!invite) throw new AppError(500, 'Failed to create invite');

  return invite;
}
