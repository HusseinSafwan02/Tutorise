import {
  pgTable,
  uuid,
  text,
  timestamp,
  jsonb,
  pgEnum,
  unique,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

// What an account does. Ownership of an org is NOT a role — it lives on
// tenants.owner_id, so an owner can also be a tutor (role 'tutor').
export const userRole = pgEnum('user_role', ['admin', 'tutor', 'tutee']);

// Which kind of account an invite code creates. Admins are never invited.
export const inviteRole = pgEnum('invite_role', ['tutor', 'tutee']);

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
