export type QuizStatus = 'draft' | 'published';

export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;
export const MIN_ATTEMPTS = 1;
export const MAX_ATTEMPTS = 10;

// --- Authoring inputs (tutor) ---------------------------------------------

export type OptionInput = {
  text: string;
  isCorrect: boolean;
};

export type QuestionInput = {
  prompt: string;
  explanation?: string | null;
  points: number;
  options: OptionInput[];
};

export type CreateQuizInput = {
  title: string;
  instructions?: string | null;
  maxAttempts: number;
  timeLimitSeconds?: number | null;
  dueAt?: Date | null;
  tuteeIds: string[];
};

export type UpdateQuizInput = {
  title?: string;
  instructions?: string | null;
  maxAttempts?: number;
  timeLimitSeconds?: number | null;
  dueAt?: Date | null;
  tuteeIds?: string[];
};

// --- Read models ----------------------------------------------------------

export type QuizTutee = {
  id: string;
  email: string;
};

// Tutee-facing option: never carries which answer is correct.
export type QuizOption = {
  id: string;
  text: string;
  position: number;
};

// Tutor-facing option: includes the answer key.
export type QuizOptionAdmin = QuizOption & {
  isCorrect: boolean;
};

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
  dueAt: Date | null;
  createdAt: Date;
};

// One row in a tutor's list of the quizzes they've authored.
export type TutorQuizSummary = QuizMeta & {
  questionCount: number;
  targetCount: number;
  attemptCount: number;
};

// One row in a tutee's list of quizzes assigned to them.
export type TuteeQuizSummary = {
  id: string;
  title: string;
  instructions: string | null;
  tutorId: string;
  tutorEmail: string;
  maxAttempts: number;
  timeLimitSeconds: number | null;
  dueAt: Date | null;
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
  submittedAt: Date | null;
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

// The tutor's full authoring/results view of one quiz.
export type TutorQuizDetail = QuizMeta & {
  questions: QuizQuestionAdmin[];
  targets: QuizTutee[];
  locked: boolean;
  attemptsByTutee: TutorQuizAttempts[];
};

// --- Attempt (tutee) ------------------------------------------------------

export type InProgressAttempt = {
  id: string;
  startedAt: Date;
  timeLimitSeconds: number | null;
};

// The landing payload a tutee sees before/while taking a quiz. Questions carry
// no answer key.
export type TakePayload = {
  id: string;
  title: string;
  instructions: string | null;
  maxAttempts: number;
  timeLimitSeconds: number | null;
  dueAt: Date | null;
  attemptsUsed: number;
  attemptsRemaining: number;
  questions: QuizQuestion[];
  inProgress: InProgressAttempt | null;
};

export type SubmitAnswer = {
  questionId: string;
  selectedOptionId: string | null;
};

export type SubmitAttemptInput = {
  answers: SubmitAnswer[];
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

// The graded result returned after submit, and when re-opening a past attempt.
export type AttemptReview = {
  attemptId: string;
  attemptNumber: number;
  submittedAt: Date | null;
  score: number;
  maxPoints: number;
  totalQuestions: number;
  timeTakenSeconds: number | null;
  timeLimitSeconds: number | null;
  exceededTimeLimit: boolean;
  questions: ReviewQuestion[];
};
