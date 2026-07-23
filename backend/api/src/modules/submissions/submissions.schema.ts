/** Request/response shapes for the submissions module. */

// --- Annotation overlay -----------------------------------------------------
// Coordinates are normalized to the page (0..1), so they render correctly at
// any zoom or screen size. `page` is a 0-based page index.

export type AnnotationColor = 'red' | 'green' | 'blue' | 'yellow';
export type Point = { x: number; y: number };

export type Annotation =
  | { id: string; type: 'pen'; page: number; color: AnnotationColor; points: Point[] }
  | { id: string; type: 'highlight'; page: number; color: AnnotationColor; x: number; y: number; w: number; h: number }
  | { id: string; type: 'comment'; page: number; color: AnnotationColor; x: number; y: number; text: string };

export type AnnotationDoc = { version: 1; items: Annotation[] };

export const EMPTY_ANNOTATIONS: AnnotationDoc = { version: 1, items: [] };

// --- Requests / responses ---------------------------------------------------

export type MarkInput = {
  grade: string;
  feedback?: string | null;
  annotations?: AnnotationDoc | null;
};

export type SubmissionView = {
  id: string;
  assignmentId: string;
  submittedAt: Date;
  grade: string | null;
  feedback: string | null;
  markedAt: Date | null;
};

// Everything the review modal needs to open a submission.
export type ReviewPayload = {
  fileUrl: string;
  fileName: string;
  annotations: AnnotationDoc;
  grade: string | null;
  feedback: string | null;
  status: 'submitted' | 'marked';
  canAnnotate: boolean;
};
