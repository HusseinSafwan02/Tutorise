const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type Role = 'admin' | 'tutor' | 'tutee';
export type InviteRole = 'tutor' | 'tutee';

export type PublicUser = {
  id: string;
  email: string;
  role: Role;
  tenantId: string | null;
};

export type Member = {
  id: string;
  email: string;
  role: Role;
  createdAt: string;
};

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { 'content-type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error ?? 'Something went wrong');
  }
  return data as T;
}

function authHeaders(token: string) {
  return { 'content-type': 'application/json', authorization: `Bearer ${token}` };
}

/** POST a multipart/form-data body (file uploads). No content-type header — the browser sets the boundary. */
async function upload<T>(
  path: string,
  token: string,
  form: FormData,
  method = 'POST',
): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}` },
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error ?? 'Something went wrong');
  }
  return data as T;
}

export type SubmissionStatus = 'assigned' | 'submitted' | 'marked';
export type TuteeRef = { id: string; email: string };
export type TutorRef = { id: string; email: string };

export type TutorAssignment = {
  id: string;
  title: string;
  dueAt: string | null;
  createdAt: string;
  targetCount: number;
  submittedCount: number;
  markedCount: number;
};

export type TuteeAssignment = {
  id: string;
  title: string;
  instructions: string | null;
  dueAt: string | null;
  createdAt: string;
  status: SubmissionStatus;
  submissionId: string | null;
  grade: string | null;
  feedback: string | null;
  tutorId: string;
  tutorEmail: string;
};

export type AssignmentTargetStatus = {
  tuteeId: string;
  email: string;
  status: SubmissionStatus;
  submissionId: string | null;
  submittedAt: string | null;
  grade: string | null;
};

export type TutorAssignmentDetail = {
  id: string;
  title: string;
  instructions: string | null;
  dueAt: string | null;
  createdAt: string;
  targets: AssignmentTargetStatus[];
};

// One assignment as seen in a tutor's per-tutee view.
export type TutorTuteeAssignment = {
  id: string;
  title: string;
  dueAt: string | null;
  createdAt: string;
  status: SubmissionStatus;
  submissionId: string | null;
  submittedAt: string | null;
  grade: string | null;
};

export type SignedFile = { url: string; filename: string };

// --- Annotations (normalized 0..1 coords, 0-based page index) ---
export type AnnotationColor = 'red' | 'green' | 'blue' | 'yellow';
export type Point = { x: number; y: number };
export type Annotation =
  | { id: string; type: 'pen'; page: number; color: AnnotationColor; points: Point[] }
  | { id: string; type: 'highlight'; page: number; color: AnnotationColor; x: number; y: number; w: number; h: number }
  | { id: string; type: 'comment'; page: number; color: AnnotationColor; x: number; y: number; text: string };
export type AnnotationDoc = { version: 1; items: Annotation[] };

export type ReviewPayload = {
  fileUrl: string;
  fileName: string;
  annotations: AnnotationDoc;
  grade: string | null;
  feedback: string | null;
  status: 'submitted' | 'marked';
  canAnnotate: boolean;
};

// --- Lessons ---------------------------------------------------------------

export type LessonStatus = 'scheduled' | 'completed';
export type LessonParticipant = { id: string; email: string };
export type LessonNote = {
  id: string;
  title: string | null;
  fileName: string;
  createdAt: string;
  updatedAt: string;
};
export type EligibleLessonAssignment = {
  id: string;
  title: string;
  dueAt: string | null;
  createdAt: string;
};
export type LessonAssignmentParticipant = {
  tuteeId: string;
  email: string;
  status: SubmissionStatus;
  submissionId: string | null;
  grade: string | null;
};
export type LessonAssignment = {
  id: string;
  title: string;
  instructions: string | null;
  dueAt: string | null;
  participants: LessonAssignmentParticipant[];
};

export type LessonCalendarEvent = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  status: LessonStatus;
  tutor: LessonParticipant;
  participants: LessonParticipant[];
};

export type LessonDetail = LessonCalendarEvent & {
  description: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  canEdit: boolean;
  notes: LessonNote[];
  assignment: LessonAssignment | null;
};

export type LessonInput = {
  title: string;
  description?: string;
  startsAt: string;
  endsAt: string;
  tuteeIds: string[];
  assignmentId?: string | null;
};

// --- Quizzes ---------------------------------------------------------------

export type QuizStatus = 'draft' | 'published';
export type QuizTutee = { id: string; email: string };
export type QuizOption = { id: string; text: string; position: number };
export type QuizOptionAdmin = QuizOption & { isCorrect: boolean };

export type QuizQuestion = {
  id: string;
  prompt: string;
  points: number;
  position: number;
  options: QuizOption[];
};
export type QuizQuestionAdmin = {
  id: string;
  prompt: string;
  explanation: string | null;
  points: number;
  position: number;
  options: QuizOptionAdmin[];
};

export type QuizMeta = {
  id: string;
  title: string;
  instructions: string | null;
  status: QuizStatus;
  maxAttempts: number;
  timeLimitSeconds: number | null;
  dueAt: string | null;
  createdAt: string;
};

export type TutorQuizSummary = QuizMeta & {
  questionCount: number;
  targetCount: number;
  attemptCount: number;
};

export type TuteeQuizSummary = {
  id: string;
  title: string;
  instructions: string | null;
  tutorId: string;
  tutorEmail: string;
  maxAttempts: number;
  timeLimitSeconds: number | null;
  dueAt: string | null;
  questionCount: number;
  attemptsUsed: number;
  attemptsRemaining: number;
  hasInProgressAttempt: boolean;
  lastScore: number | null;
  lastMaxPoints: number | null;
};

export type AttemptSummary = {
  id: string;
  attemptNumber: number;
  submittedAt: string | null;
  score: number | null;
  maxPoints: number | null;
  timeTakenSeconds: number | null;
  timeLimitSeconds: number | null;
  exceededTimeLimit: boolean;
};

export type TutorQuizAttempts = {
  tutee: QuizTutee;
  attempts: AttemptSummary[];
};

export type TutorQuizDetail = QuizMeta & {
  questions: QuizQuestionAdmin[];
  targets: QuizTutee[];
  locked: boolean;
  attemptsByTutee: TutorQuizAttempts[];
};

export type OptionInput = { text: string; isCorrect: boolean };
export type QuestionInput = {
  prompt: string;
  explanation?: string | null;
  points: number;
  options: OptionInput[];
};
export type QuizInput = {
  title: string;
  instructions?: string | null;
  maxAttempts: number;
  timeLimitSeconds?: number | null;
  dueAt?: string | null;
  tuteeIds?: string[];
};

export type InProgressAttempt = {
  id: string;
  startedAt: string;
  timeLimitSeconds: number | null;
};

export type TakePayload = {
  id: string;
  title: string;
  instructions: string | null;
  maxAttempts: number;
  timeLimitSeconds: number | null;
  dueAt: string | null;
  attemptsUsed: number;
  attemptsRemaining: number;
  questions: QuizQuestion[];
  inProgress: InProgressAttempt | null;
};

export type ReviewQuestion = {
  id: string;
  prompt: string;
  points: number;
  explanation: string | null;
  position: number;
  selectedOptionId: string | null;
  correctOptionId: string;
  isCorrect: boolean;
  options: QuizOptionAdmin[];
};

export type AttemptReview = {
  attemptId: string;
  attemptNumber: number;
  submittedAt: string | null;
  score: number;
  maxPoints: number;
  totalQuestions: number;
  timeTakenSeconds: number | null;
  timeLimitSeconds: number | null;
  exceededTimeLimit: boolean;
  questions: ReviewQuestion[];
};

export type SubmitAnswer = { questionId: string; selectedOptionId: string | null };

export const api = {
  // Organisation signup: creates the org and its admin owner.
  signupOrganisation: (orgName: string, email: string, password: string) =>
    request<PublicUser>('/auth/signup/organisation', {
      method: 'POST',
      body: JSON.stringify({ orgName, email, password }),
    }),

  // Tutor signup: independent when inviteCode is omitted, otherwise joins the org.
  signupTutor: (email: string, password: string, inviteCode?: string) =>
    request<PublicUser>('/auth/signup/tutor', {
      method: 'POST',
      body: JSON.stringify({ email, password, ...(inviteCode ? { inviteCode } : {}) }),
    }),

  // Tutee signup: independent, or via a tutor/org invite code.
  signupTutee: (email: string, password: string, inviteCode?: string) =>
    request<PublicUser>('/auth/signup/tutee', {
      method: 'POST',
      body: JSON.stringify({ email, password, ...(inviteCode ? { inviteCode } : {}) }),
    }),

  login: (email: string, password: string) =>
    request<{ token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  // Create an invite. Admins may grant 'tutor' or 'tutee'; tutors only 'tutee'.
  createInvite: (token: string, grantsRole: InviteRole, expiresInDays?: number) =>
    request<{ code: string; expiresAt: string | null }>('/invites', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ grantsRole, ...(expiresInDays ? { expiresInDays } : {}) }),
    }),

  // Admin-only: list members of the caller's own organisation.
  getMembers: (token: string) =>
    request<Member[]>('/members', {
      method: 'GET',
      headers: authHeaders(token),
    }),

  // Tutor: the tutees enrolled with them (for targeting assignments).
  getTutees: (token: string) =>
    request<TuteeRef[]>('/tutees', { method: 'GET', headers: authHeaders(token) }),

  // Tutor: assignments they've given to a specific tutee, with that tutee's status.
  getAssignmentsForTutee: (token: string, tuteeId: string) =>
    request<TutorTuteeAssignment[]>(`/tutees/${tuteeId}/assignments`, {
      method: 'GET',
      headers: authHeaders(token),
    }),

  // Assignments list — the server returns the tutor or tutee shape by role.
  getTutorAssignments: (token: string) =>
    request<TutorAssignment[]>('/assignments', { method: 'GET', headers: authHeaders(token) }),
  getTuteeAssignments: (token: string) =>
    request<TuteeAssignment[]>('/assignments', { method: 'GET', headers: authHeaders(token) }),

  // Tutee: the tutors they are enrolled with.
  getTutors: (token: string) =>
    request<TutorRef[]>('/tutors', { method: 'GET', headers: authHeaders(token) }),

  // Tutee: assignments given to them by a specific tutor.
  getAssignmentsFromTutor: (token: string, tutorId: string) =>
    request<TuteeAssignment[]>(`/tutors/${tutorId}/assignments`, {
      method: 'GET',
      headers: authHeaders(token),
    }),

  getAssignmentDetail: (token: string, id: string) =>
    request<TutorAssignmentDetail>(`/assignments/${id}`, {
      method: 'GET',
      headers: authHeaders(token),
    }),

  getQuestionFile: (token: string, id: string) =>
    request<SignedFile>(`/assignments/${id}/question`, {
      method: 'GET',
      headers: authHeaders(token),
    }),

  getSubmissionFile: (token: string, submissionId: string) =>
    request<SignedFile>(`/submissions/${submissionId}/file`, {
      method: 'GET',
      headers: authHeaders(token),
    }),

  // Everything the review modal needs (signed PDF url + annotations + marks).
  getReview: (token: string, submissionId: string) =>
    request<ReviewPayload>(`/submissions/${submissionId}/review`, {
      method: 'GET',
      headers: authHeaders(token),
    }),

  createAssignment: (
    token: string,
    input: { title: string; instructions?: string; dueAt?: string; tuteeIds: string[] },
    file: File,
  ) => {
    const form = new FormData();
    form.append('title', input.title);
    if (input.instructions) form.append('instructions', input.instructions);
    if (input.dueAt) form.append('dueAt', input.dueAt);
    form.append('tuteeIds', JSON.stringify(input.tuteeIds));
    form.append('file', file);
    return upload<{ id: string; title: string; tuteeCount: number }>('/assignments', token, form);
  },

  submitAssignment: (token: string, assignmentId: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return upload<{ id: string; submittedAt: string }>(
      `/assignments/${assignmentId}/submit`,
      token,
      form,
    );
  },

  markSubmission: (
    token: string,
    submissionId: string,
    grade: string,
    feedback?: string,
    annotations?: AnnotationDoc,
  ) =>
    request<{ id: string; grade: string; feedback: string | null; markedAt: string }>(
      `/submissions/${submissionId}/mark`,
      {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({
          grade,
          ...(feedback ? { feedback } : {}),
          ...(annotations ? { annotations } : {}),
        }),
      },
    ),

  getLessons: (token: string, from: string, to: string) =>
    request<LessonCalendarEvent[]>(
      `/lessons?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      { method: 'GET', headers: authHeaders(token) },
    ),

  getLesson: (token: string, id: string) =>
    request<LessonDetail>(`/lessons/${id}`, {
      method: 'GET',
      headers: authHeaders(token),
    }),

  getEligibleLessonAssignments: (token: string, tuteeIds: string[]) =>
    request<EligibleLessonAssignment[]>('/lessons/eligible-assignments', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ tuteeIds }),
    }),

  createLesson: (token: string, input: LessonInput) =>
    request<LessonDetail>('/lessons', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(input),
    }),

  updateLesson: (token: string, id: string, input: LessonInput) =>
    request<LessonDetail>(`/lessons/${id}`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify(input),
    }),

  cancelLesson: (token: string, id: string) =>
    request<{ id: string; status: 'cancelled' }>(`/lessons/${id}/cancel`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({}),
    }),

  completeLesson: (token: string, id: string) =>
    request<{ id: string; status: 'completed'; completedAt: string }>(
      `/lessons/${id}/complete`,
      {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({}),
      },
    ),

  addLessonNote: (
    token: string,
    lessonId: string,
    title: string | undefined,
    file: File,
  ) => {
    const form = new FormData();
    if (title) form.append('title', title);
    form.append('file', file);
    return upload<LessonNote>(`/lessons/${lessonId}/notes`, token, form);
  },

  renameLessonNote: (
    token: string,
    lessonId: string,
    noteId: string,
    title: string | null,
  ) =>
    request<LessonNote>(`/lessons/${lessonId}/notes/${noteId}`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify({ title }),
    }),

  replaceLessonNote: (
    token: string,
    lessonId: string,
    noteId: string,
    file: File,
  ) => {
    const form = new FormData();
    form.append('file', file);
    return upload<LessonNote>(
      `/lessons/${lessonId}/notes/${noteId}/file`,
      token,
      form,
      'PUT',
    );
  },

  deleteLessonNote: (token: string, lessonId: string, noteId: string) =>
    request<{ id: string }>(`/lessons/${lessonId}/notes/${noteId}`, {
      method: 'DELETE',
      headers: authHeaders(token),
      body: JSON.stringify({}),
    }),

  getLessonNoteFile: (token: string, lessonId: string, noteId: string) =>
    request<SignedFile>(`/lessons/${lessonId}/notes/${noteId}/file`, {
      method: 'GET',
      headers: authHeaders(token),
    }),

  // Quizzes: list is role-aware (tutor sees authored, tutee sees assigned).
  getTutorQuizzes: (token: string) =>
    request<TutorQuizSummary[]>('/quizzes', { method: 'GET', headers: authHeaders(token) }),

  getTuteeQuizzes: (token: string) =>
    request<TuteeQuizSummary[]>('/quizzes', { method: 'GET', headers: authHeaders(token) }),

  getQuiz: (token: string, id: string) =>
    request<TutorQuizDetail>(`/quizzes/${id}`, { method: 'GET', headers: authHeaders(token) }),

  createQuiz: (token: string, input: QuizInput) =>
    request<TutorQuizDetail>('/quizzes', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(input),
    }),

  updateQuiz: (token: string, id: string, input: Partial<QuizInput>) =>
    request<TutorQuizDetail>(`/quizzes/${id}`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify(input),
    }),

  publishQuiz: (token: string, id: string) =>
    request<TutorQuizDetail>(`/quizzes/${id}/publish`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({}),
    }),

  deleteQuiz: (token: string, id: string) =>
    request<{ id: string }>(`/quizzes/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
      body: JSON.stringify({}),
    }),

  addQuizQuestion: (token: string, quizId: string, input: QuestionInput) =>
    request<TutorQuizDetail>(`/quizzes/${quizId}/questions`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(input),
    }),

  updateQuizQuestion: (
    token: string,
    quizId: string,
    questionId: string,
    input: QuestionInput,
  ) =>
    request<TutorQuizDetail>(`/quizzes/${quizId}/questions/${questionId}`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify(input),
    }),

  deleteQuizQuestion: (token: string, quizId: string, questionId: string) =>
    request<TutorQuizDetail>(`/quizzes/${quizId}/questions/${questionId}`, {
      method: 'DELETE',
      headers: authHeaders(token),
      body: JSON.stringify({}),
    }),

  getQuizTake: (token: string, quizId: string) =>
    request<TakePayload>(`/quizzes/${quizId}/take`, {
      method: 'GET',
      headers: authHeaders(token),
    }),

  startQuizAttempt: (token: string, quizId: string) =>
    request<InProgressAttempt>(`/quizzes/${quizId}/attempts`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({}),
    }),

  submitQuizAttempt: (
    token: string,
    quizId: string,
    attemptId: string,
    answers: SubmitAnswer[],
  ) =>
    request<AttemptReview>(`/quizzes/${quizId}/attempts/${attemptId}/submit`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ answers }),
    }),

  getQuizAttemptReview: (token: string, quizId: string, attemptId: string) =>
    request<AttemptReview>(`/quizzes/${quizId}/attempts/${attemptId}`, {
      method: 'GET',
      headers: authHeaders(token),
    }),
};

/** Open a signed file URL in a new tab (browser downloads/opens the PDF). */
export function openFile(signed: SignedFile) {
  window.open(signed.url, '_blank', 'noopener');
}
