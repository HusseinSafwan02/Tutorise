import { eq, asc } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { users } from '../../db/schema.js';
import type { Member } from './members.schema.js';

/**
 * List every account belonging to a single organisation.
 *
 * The query is scoped by `tenantId`, which the caller must derive from the
 * authenticated admin's JWT — never from request input. This is the sole
 * guard preventing one organisation from reading another's members.
 */
export async function listMembers(tenantId: string): Promise<Member[]> {
  return db
    .select({
      id: users.id,
      email: users.email,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.tenantId, tenantId))
    .orderBy(asc(users.createdAt));
}
