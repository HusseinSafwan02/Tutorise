export type LessonStatus = 'scheduled' | 'completed' | 'cancelled';

export type LessonParticipant = {
  id: string;
  email: string;
};

export type LessonNote = {
  id: string;
  title: string | null;
  fileName: string;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateLessonInput = {
  title: string;
  description?: string | null;
  startsAt: Date;
  endsAt: Date;
  tuteeIds: string[];
  assignmentId?: string | null;
};

export type UpdateLessonInput = {
  title?: string;
  description?: string | null;
  startsAt?: Date;
  endsAt?: Date;
  tuteeIds?: string[];
  assignmentId?: string | null;
};

export type EligibleLessonAssignment = {
  id: string;
  title: string;
  dueAt: Date | null;
  createdAt: Date;
};

export type LessonAssignmentParticipant = {
  tuteeId: string;
  email: string;
  status: 'assigned' | 'submitted' | 'marked';
  submissionId: string | null;
  grade: string | null;
};

export type LessonAssignment = {
  id: string;
  title: string;
  instructions: string | null;
  dueAt: Date | null;
  participants: LessonAssignmentParticipant[];
};

export type LessonCalendarEvent = {
  id: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  status: Exclude<LessonStatus, 'cancelled'>;
  tutor: LessonParticipant;
  participants: LessonParticipant[];
};

export type LessonDetail = LessonCalendarEvent & {
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
  canEdit: boolean;
  notes: LessonNote[];
  assignment: LessonAssignment | null;
};
