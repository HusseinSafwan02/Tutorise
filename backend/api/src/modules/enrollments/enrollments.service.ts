import { eq, asc } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { users, enrollments } from '../../db/schema.js';

export type TuteeRef = { id: string; email: string };

/** The tutees currently enrolled with a tutor, ordered by email. */
export async function listTutees(tutorId: string): Promise<TuteeRef[]> {
  return db
    .select({ id: users.id, email: users.email })
    .from(enrollments)
    .innerJoin(users, eq(users.id, enrollments.tuteeId))
    .where(eq(enrollments.tutorId, tutorId))
    .orderBy(asc(users.email));
}
