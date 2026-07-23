import { randomUUID } from 'node:crypto';
import { and, eq, inArray, desc, sql } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { assignments, assignmentTargets, submissions, users, enrollments } from '../../db/schema.js';
import { AppError } from '../../lib/errors.js';
import { assertPdf, uploadPdf, getSignedUrl, deleteObject } from '../../lib/storage.js';
import type { UploadedFile } from '../../lib/multipart.js';
import type { AuthUser } from '../../plugins/auth.js';
import type {
  CreateAssignmentInput,
  SubmissionStatus,
  TutorAssignmentSummary,
  TuteeAssignmentSummary,
  TutorAssignmentDetail,
  TutorTuteeAssignment,
} from './assignments.schema.js';

function statusOf(submissionId: string | null, markedAt: Date | null): SubmissionStatus {
  if (!submissionId) return 'assigned';
  return markedAt ? 'marked' : 'submitted';
}

/** Create an assignment: validate targets are the tutor's tutees, store the PDF, insert rows. */
export async function createAssignment(
  tutor: AuthUser,
  input: CreateAssignmentInput,
  file: UploadedFile,
): Promise<{ id: string; title: string; tuteeCount: number }> {
  assertPdf(file.buffer);

  const title = input.title?.trim();
  if (!title) throw new AppError(400, 'Title is required');

  const tuteeIds = [...new Set(input.tuteeIds)];
  if (tuteeIds.length === 0) throw new AppError(400, 'Select at least one tutee');

  // Every target must be a tutee currently enrolled with this tutor.
  const enrolled = await db
    .select({ tuteeId: enrollments.tuteeId })
    .from(enrollments)
    .where(and(eq(enrollments.tutorId, tutor.userId), inArray(enrollments.tuteeId, tuteeIds)));
  const enrolledSet = new Set(enrolled.map((e) => e.tuteeId));
  if (tuteeIds.some((id) => !enrolledSet.has(id))) {
    throw new AppError(403, 'You can only assign to your own tutees');
  }

  const id = randomUUID();
  const key = `assignments/${id}/question.pdf`;
  await uploadPdf(key, file.buffer);

  try {
    const created = await db.transaction(async (tx) => {
      const [a] = await tx
        .insert(assignments)
        .values({
          id,
          tutorId: tutor.userId,
          tenantId: tutor.tenantId,
          title,
          instructions: input.instructions?.trim() || null,
          questionFileKey: key,
          questionFileName: file.filename,
          dueAt: input.dueAt ?? null,
        })
        .returning();
      if (!a) throw new Error('Failed to create assignment');
      await tx
        .insert(assignmentTargets)
        .values(tuteeIds.map((tuteeId) => ({ assignmentId: id, tuteeId })));
      return a;
    });
    return { id: created.id, title: created.title, tuteeCount: tuteeIds.length };
  } catch (err) {
    // The DB write failed after the file was stored — roll back the object.
    await deleteObject(key);
    throw err;
  }
}

/** Assignments created by a tutor, newest first, with progress counts. */
export async function listForTutor(tutorId: string): Promise<TutorAssignmentSummary[]> {
  const rows = await db
    .select({
      id: assignments.id,
      title: assignments.title,
      dueAt: assignments.dueAt,
      createdAt: assignments.createdAt,
      targetCount: sql<number>`count(distinct ${assignmentTargets.tuteeId})`.mapWith(Number),
      submittedCount: sql<number>`count(distinct ${submissions.id})`.mapWith(Number),
      markedCount: sql<number>`count(distinct case when ${submissions.markedAt} is not null then ${submissions.id} end)`.mapWith(Number),
    })
    .from(assignments)
    .leftJoin(assignmentTargets, eq(assignmentTargets.assignmentId, assignments.id))
    .leftJoin(submissions, eq(submissions.assignmentId, assignments.id))
    .where(eq(assignments.tutorId, tutorId))
    .groupBy(assignments.id)
    .orderBy(desc(assignments.createdAt));
  return rows;
}

// Shared column set + mapping for the tutee-facing assignment list.
const tuteeAssignmentColumns = {
  id: assignments.id,
  title: assignments.title,
  instructions: assignments.instructions,
  dueAt: assignments.dueAt,
  createdAt: assignments.createdAt,
  tutorId: assignments.tutorId,
  tutorEmail: users.email,
  submissionId: submissions.id,
  markedAt: submissions.markedAt,
  grade: submissions.grade,
  feedback: submissions.feedback,
};

type TuteeAssignmentRow = {
  id: string;
  title: string;
  instructions: string | null;
  dueAt: Date | null;
  createdAt: Date;
  tutorId: string;
  tutorEmail: string;
  submissionId: string | null;
  markedAt: Date | null;
  grade: string | null;
  feedback: string | null;
};

function toTuteeSummary(r: TuteeAssignmentRow): TuteeAssignmentSummary {
  return {
    id: r.id,
    title: r.title,
    instructions: r.instructions,
    dueAt: r.dueAt,
    createdAt: r.createdAt,
    status: statusOf(r.submissionId, r.markedAt),
    submissionId: r.submissionId,
    // Only surface marks once the tutor has marked it.
    grade: r.markedAt ? r.grade : null,
    feedback: r.markedAt ? r.feedback : null,
    tutorId: r.tutorId,
    tutorEmail: r.tutorEmail,
  };
}

/** Assignments targeted at a tutee, newest first, labelled with the assigning tutor. */
export async function listForTutee(tuteeId: string): Promise<TuteeAssignmentSummary[]> {
  const rows = await db
    .select(tuteeAssignmentColumns)
    .from(assignmentTargets)
    .innerJoin(assignments, eq(assignments.id, assignmentTargets.assignmentId))
    .innerJoin(users, eq(users.id, assignments.tutorId))
    .leftJoin(
      submissions,
      and(eq(submissions.assignmentId, assignments.id), eq(submissions.tuteeId, tuteeId)),
    )
    .where(eq(assignmentTargets.tuteeId, tuteeId))
    .orderBy(desc(assignments.createdAt));

  return rows.map(toTuteeSummary);
}

/**
 * A tutee's assignments from one specific tutor. The tutee must be enrolled
 * with that tutor.
 */
export async function listForTuteeByTutor(
  tuteeId: string,
  tutorId: string,
): Promise<TuteeAssignmentSummary[]> {
  const [enrolled] = await db
    .select({ id: enrollments.id })
    .from(enrollments)
    .where(and(eq(enrollments.tuteeId, tuteeId), eq(enrollments.tutorId, tutorId)));
  if (!enrolled) throw new AppError(404, 'Tutor not found');

  const rows = await db
    .select(tuteeAssignmentColumns)
    .from(assignmentTargets)
    .innerJoin(
      assignments,
      and(eq(assignments.id, assignmentTargets.assignmentId), eq(assignments.tutorId, tutorId)),
    )
    .innerJoin(users, eq(users.id, assignments.tutorId))
    .leftJoin(
      submissions,
      and(eq(submissions.assignmentId, assignments.id), eq(submissions.tuteeId, tuteeId)),
    )
    .where(eq(assignmentTargets.tuteeId, tuteeId))
    .orderBy(desc(assignments.createdAt));

  return rows.map(toTuteeSummary);
}

/** Tutor's detail view of one of their assignments: per-tutee status. */
export async function getForTutor(
  tutorId: string,
  assignmentId: string,
): Promise<TutorAssignmentDetail> {
  const [a] = await db
    .select()
    .from(assignments)
    .where(and(eq(assignments.id, assignmentId), eq(assignments.tutorId, tutorId)));
  if (!a) throw new AppError(404, 'Assignment not found');

  const targets = await db
    .select({
      tuteeId: assignmentTargets.tuteeId,
      email: users.email,
      submissionId: submissions.id,
      submittedAt: submissions.submittedAt,
      markedAt: submissions.markedAt,
      grade: submissions.grade,
    })
    .from(assignmentTargets)
    .innerJoin(users, eq(users.id, assignmentTargets.tuteeId))
    .leftJoin(
      submissions,
      and(
        eq(submissions.assignmentId, assignmentId),
        eq(submissions.tuteeId, assignmentTargets.tuteeId),
      ),
    )
    .where(eq(assignmentTargets.assignmentId, assignmentId))
    .orderBy(users.email);

  return {
    id: a.id,
    title: a.title,
    instructions: a.instructions,
    dueAt: a.dueAt,
    createdAt: a.createdAt,
    targets: targets.map((t) => ({
      tuteeId: t.tuteeId,
      email: t.email,
      status: statusOf(t.submissionId, t.markedAt),
      submissionId: t.submissionId,
      submittedAt: t.submittedAt,
      grade: t.markedAt ? t.grade : null,
    })),
  };
}

/**
 * A tutor's view of everything they've assigned to one of their tutees, with
 * that tutee's status per assignment. The tutee must be enrolled with the tutor.
 */
export async function listForTutorByTutee(
  tutorId: string,
  tuteeId: string,
): Promise<TutorTuteeAssignment[]> {
  const [enrolled] = await db
    .select({ id: enrollments.id })
    .from(enrollments)
    .where(and(eq(enrollments.tutorId, tutorId), eq(enrollments.tuteeId, tuteeId)));
  if (!enrolled) throw new AppError(404, 'Tutee not found');

  const rows = await db
    .select({
      id: assignments.id,
      title: assignments.title,
      dueAt: assignments.dueAt,
      createdAt: assignments.createdAt,
      submissionId: submissions.id,
      submittedAt: submissions.submittedAt,
      markedAt: submissions.markedAt,
      grade: submissions.grade,
    })
    .from(assignments)
    .innerJoin(
      assignmentTargets,
      and(eq(assignmentTargets.assignmentId, assignments.id), eq(assignmentTargets.tuteeId, tuteeId)),
    )
    .leftJoin(
      submissions,
      and(eq(submissions.assignmentId, assignments.id), eq(submissions.tuteeId, tuteeId)),
    )
    .where(eq(assignments.tutorId, tutorId))
    .orderBy(desc(assignments.createdAt));

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    dueAt: r.dueAt,
    createdAt: r.createdAt,
    status: statusOf(r.submissionId, r.markedAt),
    submissionId: r.submissionId,
    submittedAt: r.submittedAt,
    grade: r.markedAt ? r.grade : null,
  }));
}

/**
 * Signed URL for an assignment's question PDF. Allowed for the owning tutor
 * or a tutee the assignment is targeted at — no one else.
 */
export async function getQuestionDownload(
  user: AuthUser,
  assignmentId: string,
): Promise<{ url: string; filename: string }> {
  const [a] = await db.select().from(assignments).where(eq(assignments.id, assignmentId));
  if (!a) throw new AppError(404, 'Assignment not found');

  let allowed = a.tutorId === user.userId;
  if (!allowed) {
    const [target] = await db
      .select({ id: assignmentTargets.id })
      .from(assignmentTargets)
      .where(
        and(eq(assignmentTargets.assignmentId, assignmentId), eq(assignmentTargets.tuteeId, user.userId)),
      );
    allowed = !!target;
  }
  if (!allowed) throw new AppError(403, 'You do not have access to this assignment');

  return { url: await getSignedUrl(a.questionFileKey), filename: a.questionFileName };
}
