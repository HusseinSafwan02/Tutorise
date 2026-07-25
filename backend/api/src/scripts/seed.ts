import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import { sql, eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import {
  users,
  tenants,
  enrollments,
  assignments,
  assignmentTargets,
  submissions,
  lessonNotes,
} from '../db/schema.js';
import { uploadPdf, deleteObject } from '../lib/storage.js';

/**
 * Dev seed: RESETS everything (purges seeded storage objects, truncates all
 * tables) and rebuilds a rich fixture covering every relation the domain
 * supports. Run it any time to get back to a known state:
 *
 *   npm run seed
 *
 * All accounts use the password "password".
 */
const PASSWORD = 'password';
const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF',
  'utf8',
);

type Role = 'admin' | 'tutor' | 'tutee';
type UserRow = { id: string; tenantId: string | null };

let passwordHash = '';

async function makeUser(email: string, role: Role, tenantId: string | null = null): Promise<UserRow> {
  const [u] = await db
    .insert(users)
    .values({ email, passwordHash, role, tenantId })
    .returning({ id: users.id, tenantId: users.tenantId });
  return u!;
}

/** Create an organisation with its admin owner. */
async function makeOrg(name: string, adminEmail: string) {
  const [tenant] = await db.insert(tenants).values({ name }).returning();
  const admin = await makeUser(adminEmail, 'admin', tenant!.id);
  await db.update(tenants).set({ ownerId: admin.id }).where(eq(tenants.id, tenant!.id));
  return { tenantId: tenant!.id, admin };
}

async function enroll(tutee: UserRow, tutor: UserRow) {
  await db.insert(enrollments).values({ tuteeId: tutee.id, tutorId: tutor.id });
}

/** Create an assignment (uploads a question PDF) targeting the given tutees. */
async function makeAssignment(
  tutor: UserRow,
  title: string,
  tutees: UserRow[],
  instructions: string | null = null,
): Promise<string> {
  const id = randomUUID();
  const key = `assignments/${id}/question.pdf`;
  await uploadPdf(key, PDF);
  await db.insert(assignments).values({
    id,
    tutorId: tutor.id,
    tenantId: tutor.tenantId,
    title,
    instructions,
    questionFileKey: key,
    questionFileName: `${title}.pdf`,
  });
  await db
    .insert(assignmentTargets)
    .values(tutees.map((t) => ({ assignmentId: id, tuteeId: t.id })));
  return id;
}

/** Record a tutee's submission (uploads a completed PDF). */
async function submit(assignmentId: string, tutee: UserRow): Promise<string> {
  const id = randomUUID();
  const key = `submissions/${id}/submission.pdf`;
  await uploadPdf(key, PDF);
  await db.insert(submissions).values({
    id,
    assignmentId,
    tuteeId: tutee.id,
    fileKey: key,
    fileName: 'submission.pdf',
  });
  return id;
}

async function mark(submissionId: string, tutor: UserRow, grade: string, feedback: string) {
  await db
    .update(submissions)
    .set({ grade, feedback, markedAt: new Date(), markedBy: tutor.id })
    .where(eq(submissions.id, submissionId));
}

/** Remove this fixture's storage objects, then wipe every table. */
async function reset(): Promise<number> {
  const qKeys = await db.select({ k: assignments.questionFileKey }).from(assignments);
  const sKeys = await db.select({ k: submissions.fileKey }).from(submissions);
  const nKeys = await db.select({ k: lessonNotes.fileKey }).from(lessonNotes);
  const keys = [...qKeys, ...sKeys, ...nKeys].map((r) => r.k);
  await Promise.all(keys.map((k) => deleteObject(k)));

  await db.execute(
    sql`TRUNCATE quiz_attempt_answers, quiz_attempts, quiz_options, quiz_questions, quiz_targets, quizzes, lesson_notes, lesson_participants, lessons, submissions, assignment_targets, assignments, enrollments, invites, users, tenants RESTART IDENTITY CASCADE`,
  );
  return keys.length;
}

async function main() {
  passwordHash = await bcrypt.hash(PASSWORD, 10);

  const removed = await reset();
  console.log(`Reset: removed ${removed} storage object(s), truncated all tables.\n`);

  // --- Organisations (each owned by an admin) ---
  const orgA = await makeOrg('Test Academy', 'admin.a@test.com');
  const orgB = await makeOrg('Bright Minds', 'admin.b@test.com');

  // --- Tutors: independent + one per org ---
  const tutorSolo = await makeUser('tutor.solo@test.com', 'tutor'); // independent (no org)
  const tutorA = await makeUser('tutor.a@test.com', 'tutor', orgA.tenantId); // Org A
  const tutorB = await makeUser('tutor.b@test.com', 'tutor', orgB.tenantId); // Org B

  // --- Tutees: independent, per-org, multi-tutor, and unassigned ---
  const tuteeSolo = await makeUser('tutee.solo@test.com', 'tutee'); // independent
  const tuteeA = await makeUser('tutee.a@test.com', 'tutee', orgA.tenantId); // Org A
  const tuteeB = await makeUser('tutee.b@test.com', 'tutee', orgB.tenantId); // Org B
  const tuteeShared = await makeUser('tutee.shared@test.com', 'tutee'); // enrolled with two tutors
  await makeUser('tutee.new@test.com', 'tutee'); // unassigned: no tutor, no assignments

  // --- Enrollments (tutee <-> tutor, many-to-many) ---
  await enroll(tuteeSolo, tutorSolo);
  await enroll(tuteeA, tutorA);
  await enroll(tuteeB, tutorB);
  await enroll(tuteeShared, tutorSolo); // shared tutee...
  await enroll(tuteeShared, tutorA); // ...with two different tutors

  // --- Assignments + submissions, covering all three statuses ---
  // Org A tutor: one worksheet with a marked + an unmarked submission, plus an untouched one.
  const algebra = await makeAssignment(tutorA, 'Algebra Worksheet 1', [tuteeA, tuteeShared], 'Show your working.');
  const algebraSub = await submit(algebra, tuteeA);
  await mark(algebraSub, tutorA, 'A-', 'Great work — watch your signs.'); // marked
  await submit(algebra, tuteeShared); // submitted, awaiting marking
  await makeAssignment(tutorA, 'Geometry Basics', [tuteeA]); // assigned, not submitted

  // Independent tutor: a marked submission + an outstanding one.
  const reading = await makeAssignment(tutorSolo, 'Intro Reading', [tuteeSolo, tuteeShared]);
  const readingSub = await submit(reading, tuteeSolo);
  await mark(readingSub, tutorSolo, 'B+', 'Nice summary; add more detail.'); // marked
  // tuteeShared: assigned under the solo tutor, no submission yet

  // Org B tutor: an assigned worksheet (demonstrates org isolation from A).
  await makeAssignment(tutorB, 'Physics Quiz', [tuteeB]);

  console.log('Seed complete. All passwords: "password"\n');
  console.log('Organisations:');
  console.log('  Test Academy   owner admin.a@test.com');
  console.log('  Bright Minds   owner admin.b@test.com\n');
  console.log('Tutors:');
  console.log('  tutor.solo@test.com   independent — teaches tutee.solo, tutee.shared');
  console.log('  tutor.a@test.com      Org A — teaches tutee.a, tutee.shared');
  console.log('  tutor.b@test.com      Org B — teaches tutee.b\n');
  console.log('Tutees:');
  console.log('  tutee.solo@test.com     independent; Intro Reading marked (B+)');
  console.log('  tutee.a@test.com        Org A; Algebra marked (A-), Geometry assigned');
  console.log('  tutee.b@test.com        Org B; Physics Quiz assigned');
  console.log('  tutee.shared@test.com   two tutors; Algebra submitted, Intro Reading assigned');
  console.log('  tutee.new@test.com      unassigned (no tutor, no assignments)');
  process.exit(0);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
