/** Request/response shapes for the assignments module. */

export type CreateAssignmentInput = {
  title: string;
  instructions?: string | null;
  dueAt?: Date | null;
  tuteeIds: string[];
};

export type SubmissionStatus = 'assigned' | 'submitted' | 'marked';

// One row per assignment in a tutor's list, with progress counts.
export type TutorAssignmentSummary = {
  id: string;
  title: string;
  dueAt: Date | null;
  createdAt: Date;
  targetCount: number;
  submittedCount: number;
  markedCount: number;
};

// One row per assignment in a tutee's list, with their own status and a label
// for the tutor who assigned it.
export type TuteeAssignmentSummary = {
  id: string;
  title: string;
  instructions: string | null;
  dueAt: Date | null;
  createdAt: Date;
  status: SubmissionStatus;
  submissionId: string | null;
  grade: string | null;
  feedback: string | null;
  tutorId: string;
  tutorEmail: string;
};

// Tutor's per-tutee view of who has done what.
export type AssignmentTargetStatus = {
  tuteeId: string;
  email: string;
  status: SubmissionStatus;
  submissionId: string | null;
  submittedAt: Date | null;
  grade: string | null;
};

export type TutorAssignmentDetail = {
  id: string;
  title: string;
  instructions: string | null;
  dueAt: Date | null;
  createdAt: Date;
  targets: AssignmentTargetStatus[];
};

// One assignment as seen in a tutor's per-tutee view.
export type TutorTuteeAssignment = {
  id: string;
  title: string;
  dueAt: Date | null;
  createdAt: Date;
  status: SubmissionStatus;
  submissionId: string | null;
  submittedAt: Date | null;
  grade: string | null;
};
