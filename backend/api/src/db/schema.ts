import {
  pgTable,
  uuid,
  text,
  timestamp,
  jsonb,
  pgEnum,
  unique,
  index,
  check,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// What an account does. Ownership of an org is NOT a role — it lives on
// tenants.owner_id, so an owner can also be a tutor (role 'tutor').
export const userRole = pgEnum('user_role', ['admin', 'tutor', 'tutee']);

// Which kind of account an invite code creates. Admins are never invited.
export const inviteRole = pgEnum('invite_role', ['tutor', 'tutee']);

// Lessons are completed manually by their tutor. Cancelled lessons remain in
// the database for audit/history purposes but are omitted from calendars.
export const lessonStatus = pgEnum('lesson_status', [
  'scheduled',
  'completed',
  'cancelled',
]);

// Every login account. `tenant_id` is null for independent tutors/tutees.
export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  tenantId: uuid('tenant_id').references((): AnyPgColumn => tenants.id),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: userRole('role').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Organisations. `owner_id` is the account that controls the org (an admin,
// or a tutor who owns it). Nullable only to allow atomic creation order.
export const tenants = pgTable('tenants', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  ownerId: uuid('owner_id').references((): AnyPgColumn => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Many-to-many link between tutees and tutors. A tutee can have many tutors
// (in an org or independent) and a tutor can have many tutees.
export const enrollments = pgTable(
  'enrollments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tuteeId: uuid('tutee_id').notNull().references(() => users.id),
    tutorId: uuid('tutor_id').notNull().references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [unique('enrollments_tutee_tutor_unique').on(t.tuteeId, t.tutorId)],
);

// Invite codes. `tenant_id` is set when joining an org; null when a solo
// tutor invites a tutee (association is via created_by -> an enrollment).
export const invites = pgTable('invites', {
  id: uuid('id').defaultRandom().primaryKey(),
  tenantId: uuid('tenant_id').references(() => tenants.id),
  grantsRole: inviteRole('grants_role').notNull(),
  code: text('code').notNull().unique(),
  createdBy: uuid('created_by').notNull().references(() => users.id),
  expiresAt: timestamp('expires_at'),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// A worksheet a tutor uploads for one or more of their tutees to complete.
export const assignments = pgTable('assignments', {
  id: uuid('id').defaultRandom().primaryKey(),
  tutorId: uuid('tutor_id').notNull().references(() => users.id),
  tenantId: uuid('tenant_id').references(() => tenants.id),
  title: text('title').notNull(),
  instructions: text('instructions'),
  questionFileKey: text('question_file_key').notNull(),
  questionFileName: text('question_file_name').notNull(),
  dueAt: timestamp('due_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Which tutees a given assignment is for (tutor picks specific tutees).
export const assignmentTargets = pgTable(
  'assignment_targets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assignmentId: uuid('assignment_id').notNull().references(() => assignments.id),
    tuteeId: uuid('tutee_id').notNull().references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [unique('assignment_targets_unique').on(t.assignmentId, t.tuteeId)],
);

// A tutee's completed upload for an assignment (one submission per tutee).
// grade/feedback/marked* are set when the tutor marks it; annotations holds
// the Phase 2 editable overlay.
export const submissions = pgTable(
  'submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assignmentId: uuid('assignment_id').notNull().references(() => assignments.id),
    tuteeId: uuid('tutee_id').notNull().references(() => users.id),
    fileKey: text('file_key').notNull(),
    fileName: text('file_name').notNull(),
    submittedAt: timestamp('submitted_at').defaultNow().notNull(),
    grade: text('grade'),
    feedback: text('feedback'),
    markedAt: timestamp('marked_at'),
    markedBy: uuid('marked_by').references(() => users.id),
    annotations: jsonb('annotations'),
  },
  (t) => [unique('submissions_assignment_tutee_unique').on(t.assignmentId, t.tuteeId)],
);

// A scheduled lesson owned by one tutor. Individual and group attendance is
// represented by lesson_participants rather than a tutee column on this row.
export const lessons = pgTable(
  'lessons',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tutorId: uuid('tutor_id').notNull().references(() => users.id),
    tenantId: uuid('tenant_id').references(() => tenants.id),
    title: text('title').notNull(),
    description: text('description'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    status: lessonStatus('status').default('scheduled').notNull(),
    assignmentId: uuid('assignment_id').references(() => assignments.id),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('lessons_tutor_time_idx').on(t.tutorId, t.startsAt, t.endsAt),
    check('lessons_valid_time_range', sql`${t.endsAt} > ${t.startsAt}`),
  ],
);

// Every lesson has one or more enrolled tutees. The service layer enforces
// both the non-empty invariant and enrollment with the owning tutor.
export const lessonParticipants = pgTable(
  'lesson_participants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    lessonId: uuid('lesson_id').notNull().references(() => lessons.id),
    tuteeId: uuid('tutee_id').notNull().references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    unique('lesson_participants_unique').on(t.lessonId, t.tuteeId),
    index('lesson_participants_tutee_idx').on(t.tuteeId),
    index('lesson_participants_lesson_idx').on(t.lessonId),
  ],
);

// Tutor-managed PDF resources for a lesson. A lesson may have any number of
// notes, and each record can be renamed or have its stored PDF replaced.
export const lessonNotes = pgTable(
  'lesson_notes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    lessonId: uuid('lesson_id').notNull().references(() => lessons.id),
    title: text('title'),
    fileKey: text('file_key').notNull(),
    fileName: text('file_name').notNull(),
    uploadedBy: uuid('uploaded_by').notNull().references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('lesson_notes_lesson_idx').on(t.lessonId)],
);
