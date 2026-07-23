import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { assignments, assignmentTargets, submissions } from '../../db/schema.js';
import { AppError } from '../../lib/errors.js';
import { assertPdf, uploadPdf, getSignedUrl, deleteObject } from '../../lib/storage.js';
import type { UploadedFile } from '../../lib/multipart.js';
import type { AuthUser } from '../../plugins/auth.js';
import type {
  MarkInput,
  SubmissionView,
  ReviewPayload,
  AnnotationDoc,
} from './submissions.schema.js';
import { EMPTY_ANNOTATIONS } from './submissions.schema.js';

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code?: string }).code === '23505';
}

/**
 * A tutee submits their completed PDF for an assignment. Allowed only if the
 * assignment is targeted at them, and only once (one submission per tutee).
 */
export async function submitAssignment(
  tutee: AuthUser,
  assignmentId: string,
  file: UploadedFile,
): Promise<{ id: string; submittedAt: Date }> {
  assertPdf(file.buffer);

  const [target] = await db
    .select({ id: assignmentTargets.id })
    .from(assignmentTargets)
    .where(
      and(eq(assignmentTargets.assignmentId, assignmentId), eq(assignmentTargets.tuteeId, tutee.userId)),
    );
  if (!target) throw new AppError(404, 'Assignment not found');

  const [existing] = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(and(eq(submissions.assignmentId, assignmentId), eq(submissions.tuteeId, tutee.userId)));
  if (existing) throw new AppError(409, 'You have already submitted this assignment');

  const id = randomUUID();
  const key = `submissions/${id}/submission.pdf`;
  await uploadPdf(key, file.buffer);

  try {
    const [created] = await db
      .insert(submissions)
      .values({ id, assignmentId, tuteeId: tutee.userId, fileKey: key, fileName: file.filename })
      .returning();
    if (!created) throw new Error('Failed to record submission');
    return { id: created.id, submittedAt: created.submittedAt };
  } catch (err) {
    await deleteObject(key);
    // A concurrent submit won the unique(assignment, tutee) race.
    if (isUniqueViolation(err)) {
      throw new AppError(409, 'You have already submitted this assignment');
    }
    throw err;
  }
}

/**
 * Signed URL for a submission's PDF. Allowed for the owning tutee or the tutor
 * who created the assignment.
 */
export async function getSubmissionDownload(
  user: AuthUser,
  submissionId: string,
): Promise<{ url: string; filename: string }> {
  const [row] = await db
    .select({
      fileKey: submissions.fileKey,
      fileName: submissions.fileName,
      tuteeId: submissions.tuteeId,
      tutorId: assignments.tutorId,
    })
    .from(submissions)
    .innerJoin(assignments, eq(assignments.id, submissions.assignmentId))
    .where(eq(submissions.id, submissionId));
  if (!row) throw new AppError(404, 'Submission not found');

  if (row.tutorId !== user.userId && row.tuteeId !== user.userId) {
    throw new AppError(403, 'You do not have access to this submission');
  }

  return { url: await getSignedUrl(row.fileKey), filename: row.fileName };
}

/** The tutor who owns the assignment records a grade, feedback, and annotations. */
export async function markSubmission(
  tutor: AuthUser,
  submissionId: string,
  input: MarkInput,
): Promise<SubmissionView> {
  const grade = input.grade?.trim();
  if (!grade) throw new AppError(400, 'Grade is required');

  const [row] = await db
    .select({ id: submissions.id, tutorId: assignments.tutorId })
    .from(submissions)
    .innerJoin(assignments, eq(assignments.id, submissions.assignmentId))
    .where(eq(submissions.id, submissionId));
  if (!row) throw new AppError(404, 'Submission not found');
  if (row.tutorId !== tutor.userId) {
    throw new AppError(403, 'You can only mark submissions for your own assignments');
  }

  const patch: {
    grade: string;
    feedback: string | null;
    markedAt: Date;
    markedBy: string;
    annotations?: AnnotationDoc;
  } = {
    grade,
    feedback: input.feedback?.trim() || null,
    markedAt: new Date(),
    markedBy: tutor.userId,
  };
  // Only overwrite annotations when the client sends them.
  if (input.annotations !== undefined && input.annotations !== null) {
    patch.annotations = input.annotations;
  }

  const [updated] = await db
    .update(submissions)
    .set(patch)
    .where(eq(submissions.id, submissionId))
    .returning();
  if (!updated) throw new Error('Failed to save mark');

  return {
    id: updated.id,
    assignmentId: updated.assignmentId,
    submittedAt: updated.submittedAt,
    grade: updated.grade,
    feedback: updated.feedback,
    markedAt: updated.markedAt,
  };
}

/**
 * Everything needed to open a submission in the review modal: a signed PDF
 * URL plus the annotation overlay and grade/feedback. Allowed for the owning
 * tutor (who may annotate) or the owning tutee (read-only; marks and
 * annotations are shown only once the submission has been marked).
 */
export async function getReview(user: AuthUser, submissionId: string): Promise<ReviewPayload> {
  const [row] = await db
    .select({
      fileKey: submissions.fileKey,
      fileName: submissions.fileName,
      tuteeId: submissions.tuteeId,
      grade: submissions.grade,
      feedback: submissions.feedback,
      markedAt: submissions.markedAt,
      annotations: submissions.annotations,
      tutorId: assignments.tutorId,
    })
    .from(submissions)
    .innerJoin(assignments, eq(assignments.id, submissions.assignmentId))
    .where(eq(submissions.id, submissionId));
  if (!row) throw new AppError(404, 'Submission not found');

  const isTutor = row.tutorId === user.userId;
  const isTutee = row.tuteeId === user.userId;
  if (!isTutor && !isTutee) {
    throw new AppError(403, 'You do not have access to this submission');
  }

  const marked = !!row.markedAt;
  const stored = (row.annotations as AnnotationDoc | null) ?? EMPTY_ANNOTATIONS;
  const visible = isTutor || marked; // hide the tutor's marking from the tutee until marked

  return {
    fileUrl: await getSignedUrl(row.fileKey),
    fileName: row.fileName,
    annotations: visible ? stored : EMPTY_ANNOTATIONS,
    grade: visible ? row.grade : null,
    feedback: visible ? row.feedback : null,
    status: marked ? 'marked' : 'submitted',
    canAnnotate: isTutor,
  };
}

/** A tutee reads their own submission (marks shown only once marked). */
export async function getForTutee(tuteeId: string, submissionId: string): Promise<SubmissionView> {
  const [s] = await db
    .select()
    .from(submissions)
    .where(and(eq(submissions.id, submissionId), eq(submissions.tuteeId, tuteeId)));
  if (!s) throw new AppError(404, 'Submission not found');

  return {
    id: s.id,
    assignmentId: s.assignmentId,
    submittedAt: s.submittedAt,
    grade: s.markedAt ? s.grade : null,
    feedback: s.markedAt ? s.feedback : null,
    markedAt: s.markedAt,
  };
}
