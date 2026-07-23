/** Request/response shapes for the submissions module. */

export type MarkInput = { grade: string; feedback?: string | null };

export type SubmissionView = {
  id: string;
  assignmentId: string;
  submittedAt: Date;
  grade: string | null;
  feedback: string | null;
  markedAt: Date | null;
};
