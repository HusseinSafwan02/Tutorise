import {
  and,
  asc,
  eq,
  gt,
  inArray,
  lt,
  ne,
  sql,
} from 'drizzle-orm';
import { db, type Tx } from '../../db/index.js';
import {
  assignments,
  assignmentTargets,
  enrollments,
  lessonNotes,
  lessonParticipants,
  lessons,
  submissions,
  users,
} from '../../db/schema.js';
import { AppError } from '../../lib/errors.js';
import type { AuthUser } from '../../plugins/auth.js';
import type {
  CreateLessonInput,
  EligibleLessonAssignment,
  LessonAssignment,
  LessonCalendarEvent,
  LessonDetail,
  LessonParticipant,
  UpdateLessonInput,
} from './lessons.schema.js';

const EDIT_LOCK_MS = 2 * 60 * 60 * 1000;
const MAX_CALENDAR_RANGE_MS = 62 * 24 * 60 * 60 * 1000;

function cleanTuteeIds(ids: string[]): string[] {
  return [...new Set(ids.map(String).filter(Boolean))];
}

function assertTimeRange(startsAt: Date, endsAt: Date): void {
  if (
    Number.isNaN(startsAt.getTime()) ||
    Number.isNaN(endsAt.getTime()) ||
    endsAt <= startsAt
  ) {
    throw new AppError(400, 'Lesson end time must be after its start time');
  }
}

function assertFutureStart(startsAt: Date): void {
  if (startsAt.getTime() <= Date.now()) {
    throw new AppError(400, 'Lesson start time must be in the future');
  }
}

function assertEditable(startsAt: Date): void {
  if (Date.now() >= startsAt.getTime() - EDIT_LOCK_MS) {
    throw new AppError(
      409,
      'Lesson details can no longer be changed within two hours of the start time',
    );
  }
}

/**
 * Serialize scheduling changes for every affected person. Acquiring these
 * transaction-scoped locks in sorted order prevents both race-created
 * overlaps and deadlocks between simultaneous group scheduling requests.
 */
async function lockSchedules(tx: Tx, tutorId: string, tuteeIds: string[]) {
  const keys = [`tutor:${tutorId}`, ...tuteeIds.map((id) => `tutee:${id}`)].sort();
  for (const key of keys) {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext('tutorise-lessons'), hashtext(${key}))`,
    );
  }
}

async function enrolledParticipants(
  tx: Tx,
  tutorId: string,
  tuteeIds: string[],
): Promise<LessonParticipant[]> {
  if (tuteeIds.length === 0) {
    throw new AppError(400, 'Select at least one tutee');
  }

  const rows = await tx
    .select({ id: users.id, email: users.email })
    .from(enrollments)
    .innerJoin(users, eq(users.id, enrollments.tuteeId))
    .where(
      and(
        eq(enrollments.tutorId, tutorId),
        inArray(enrollments.tuteeId, tuteeIds),
      ),
    );

  if (rows.length !== tuteeIds.length) {
    throw new AppError(403, 'Lessons can only include your enrolled tutees');
  }
  return rows;
}

async function assertNoOverlap(
  tx: Tx,
  tutorId: string,
  participants: LessonParticipant[],
  startsAt: Date,
  endsAt: Date,
  excludeLessonId?: string,
) {
  const tutorConflicts = await tx
    .select({
      id: lessons.id,
      title: lessons.title,
      startsAt: lessons.startsAt,
      endsAt: lessons.endsAt,
    })
    .from(lessons)
    .where(
      and(
        eq(lessons.tutorId, tutorId),
        ne(lessons.status, 'cancelled'),
        lt(lessons.startsAt, endsAt),
        gt(lessons.endsAt, startsAt),
        excludeLessonId ? ne(lessons.id, excludeLessonId) : undefined,
      ),
    )
    .limit(1);

  const tutorConflict = tutorConflicts[0];
  if (tutorConflict) {
    throw new AppError(
      409,
      `This time overlaps your lesson "${tutorConflict.title}". Choose a different time.`,
    );
  }

  const tuteeIds = participants.map((participant) => participant.id);
  const participantConflicts = await tx
    .select({
      tuteeId: lessonParticipants.tuteeId,
      startsAt: lessons.startsAt,
      endsAt: lessons.endsAt,
    })
    .from(lessonParticipants)
    .innerJoin(lessons, eq(lessons.id, lessonParticipants.lessonId))
    .where(
      and(
        inArray(lessonParticipants.tuteeId, tuteeIds),
        ne(lessons.status, 'cancelled'),
        lt(lessons.startsAt, endsAt),
        gt(lessons.endsAt, startsAt),
        excludeLessonId ? ne(lessons.id, excludeLessonId) : undefined,
      ),
    )
    .limit(1);

  const participantConflict = participantConflicts[0];
  if (participantConflict) {
    const participant = participants.find(
      (candidate) => candidate.id === participantConflict.tuteeId,
    );
    throw new AppError(
      409,
      `${participant?.email ?? 'A selected tutee'} already has a lesson at this time. Choose a different time.`,
    );
  }
}

async function validateAssignment(
  tx: Tx,
  tutorId: string,
  assignmentId: string | null | undefined,
  participants: LessonParticipant[],
) {
  if (!assignmentId) return;

  const [assignment] = await tx
    .select({ id: assignments.id })
    .from(assignments)
    .where(
      and(
        eq(assignments.id, assignmentId),
        eq(assignments.tutorId, tutorId),
      ),
    );
  if (!assignment) throw new AppError(404, 'Assignment not found');

  const tuteeIds = participants.map((participant) => participant.id);
  const targets = await tx
    .select({ tuteeId: assignmentTargets.tuteeId })
    .from(assignmentTargets)
    .where(
      and(
        eq(assignmentTargets.assignmentId, assignmentId),
        inArray(assignmentTargets.tuteeId, tuteeIds),
      ),
    );
  const targetIds = new Set(targets.map((target) => target.tuteeId));
  const missing = participants.filter(
    (participant) => !targetIds.has(participant.id),
  );
  if (missing.length > 0) {
    throw new AppError(
      409,
      `The associated assignment is not assigned to: ${missing.map((participant) => participant.email).join(', ')}. Remove or replace the assignment before changing participants.`,
    );
  }
}

export async function listEligibleAssignments(
  tutor: AuthUser,
  rawTuteeIds: string[],
): Promise<EligibleLessonAssignment[]> {
  const tuteeIds = cleanTuteeIds(rawTuteeIds);
  return db.transaction(async (tx) => {
    await enrolledParticipants(tx, tutor.userId, tuteeIds);
    const owned = await tx
      .select({
        id: assignments.id,
        title: assignments.title,
        dueAt: assignments.dueAt,
        createdAt: assignments.createdAt,
      })
      .from(assignments)
      .where(eq(assignments.tutorId, tutor.userId))
      .orderBy(asc(assignments.title));
    if (owned.length === 0) return [];

    const targets = await tx
      .select({
        assignmentId: assignmentTargets.assignmentId,
        tuteeId: assignmentTargets.tuteeId,
      })
      .from(assignmentTargets)
      .where(inArray(assignmentTargets.assignmentId, owned.map((item) => item.id)));
    const targetsByAssignment = new Map<string, Set<string>>();
    for (const target of targets) {
      const targetSet =
        targetsByAssignment.get(target.assignmentId) ?? new Set<string>();
      targetSet.add(target.tuteeId);
      targetsByAssignment.set(target.assignmentId, targetSet);
    }
    return owned.filter((assignment) => {
      const targetSet = targetsByAssignment.get(assignment.id);
      return !!targetSet && tuteeIds.every((id) => targetSet.has(id));
    });
  });
}

export async function createLesson(
  tutor: AuthUser,
  input: CreateLessonInput,
): Promise<LessonDetail> {
  const title = input.title.trim();
  if (!title) throw new AppError(400, 'Title is required');
  assertTimeRange(input.startsAt, input.endsAt);
  assertFutureStart(input.startsAt);

  const tuteeIds = cleanTuteeIds(input.tuteeIds);
  const lessonId = await db.transaction(async (tx) => {
    // Recheck inside the transaction in case the requested start passed while
    // this request was waiting for another scheduling transaction.
    assertFutureStart(input.startsAt);
    await lockSchedules(tx, tutor.userId, tuteeIds);
    const participants = await enrolledParticipants(tx, tutor.userId, tuteeIds);
    await assertNoOverlap(
      tx,
      tutor.userId,
      participants,
      input.startsAt,
      input.endsAt,
    );
    await validateAssignment(
      tx,
      tutor.userId,
      input.assignmentId,
      participants,
    );

    const [created] = await tx
      .insert(lessons)
      .values({
        tutorId: tutor.userId,
        tenantId: tutor.tenantId,
        title,
        description: input.description?.trim() || null,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        assignmentId: input.assignmentId ?? null,
      })
      .returning({ id: lessons.id });
    if (!created) throw new Error('Failed to create lesson');

    await tx.insert(lessonParticipants).values(
      tuteeIds.map((tuteeId) => ({ lessonId: created.id, tuteeId })),
    );
    return created.id;
  });

  return getLesson(tutor, lessonId);
}

export async function updateLesson(
  tutor: AuthUser,
  lessonId: string,
  input: UpdateLessonInput,
): Promise<LessonDetail> {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(lessons)
      .where(and(eq(lessons.id, lessonId), eq(lessons.tutorId, tutor.userId)));
    if (!existing) throw new AppError(404, 'Lesson not found');
    if (existing.status !== 'scheduled') {
      throw new AppError(409, 'Only scheduled lessons can be changed');
    }
    assertEditable(existing.startsAt);

    const currentParticipants = await tx
      .select({ id: lessonParticipants.tuteeId })
      .from(lessonParticipants)
      .where(eq(lessonParticipants.lessonId, lessonId));
    const tuteeIds =
      input.tuteeIds === undefined
        ? currentParticipants.map((participant) => participant.id)
        : cleanTuteeIds(input.tuteeIds);

    await lockSchedules(
      tx,
      tutor.userId,
      [...new Set([...currentParticipants.map((p) => p.id), ...tuteeIds])],
    );

    const participants = await enrolledParticipants(tx, tutor.userId, tuteeIds);
    const startsAt = input.startsAt ?? existing.startsAt;
    const endsAt = input.endsAt ?? existing.endsAt;
    assertTimeRange(startsAt, endsAt);
    assertFutureStart(startsAt);
    await assertNoOverlap(
      tx,
      tutor.userId,
      participants,
      startsAt,
      endsAt,
      lessonId,
    );
    const assignmentId =
      input.assignmentId === undefined
        ? existing.assignmentId
        : input.assignmentId;
    await validateAssignment(
      tx,
      tutor.userId,
      assignmentId,
      participants,
    );

    const title = input.title === undefined ? existing.title : input.title.trim();
    if (!title) throw new AppError(400, 'Title is required');

    await tx
      .update(lessons)
      .set({
        title,
        description:
          input.description === undefined
            ? existing.description
            : input.description?.trim() || null,
        startsAt,
        endsAt,
        assignmentId,
        updatedAt: new Date(),
      })
      .where(eq(lessons.id, lessonId));

    if (input.tuteeIds !== undefined) {
      await tx
        .delete(lessonParticipants)
        .where(eq(lessonParticipants.lessonId, lessonId));
      await tx.insert(lessonParticipants).values(
        tuteeIds.map((tuteeId) => ({ lessonId, tuteeId })),
      );
    }
  });

  return getLesson(tutor, lessonId);
}

export async function cancelLesson(
  tutorId: string,
  lessonId: string,
): Promise<{ id: string; status: 'cancelled' }> {
  const [existing] = await db
    .select({ id: lessons.id, status: lessons.status })
    .from(lessons)
    .where(and(eq(lessons.id, lessonId), eq(lessons.tutorId, tutorId)));
  if (!existing) throw new AppError(404, 'Lesson not found');
  if (existing.status === 'cancelled') return { id: existing.id, status: 'cancelled' };

  await db
    .update(lessons)
    .set({ status: 'cancelled', cancelledAt: new Date(), updatedAt: new Date() })
    .where(eq(lessons.id, lessonId));
  return { id: lessonId, status: 'cancelled' };
}

export async function completeLesson(
  tutorId: string,
  lessonId: string,
): Promise<{ id: string; status: 'completed'; completedAt: Date }> {
  const [existing] = await db
    .select()
    .from(lessons)
    .where(and(eq(lessons.id, lessonId), eq(lessons.tutorId, tutorId)));
  if (!existing) throw new AppError(404, 'Lesson not found');
  if (existing.status === 'cancelled') {
    throw new AppError(409, 'A cancelled lesson cannot be completed');
  }
  if (existing.status === 'completed') {
    return {
      id: existing.id,
      status: 'completed',
      completedAt: existing.completedAt!,
    };
  }
  if (Date.now() < existing.endsAt.getTime()) {
    throw new AppError(409, 'A lesson can only be completed after its end time');
  }

  const completedAt = new Date();
  await db
    .update(lessons)
    .set({ status: 'completed', completedAt, updatedAt: completedAt })
    .where(eq(lessons.id, lessonId));
  return { id: lessonId, status: 'completed', completedAt };
}

function canEditLesson(startsAt: Date, status: string): boolean {
  return status === 'scheduled' && Date.now() < startsAt.getTime() - EDIT_LOCK_MS;
}

async function participantsForLessons(
  lessonIds: string[],
): Promise<Map<string, LessonParticipant[]>> {
  const result = new Map<string, LessonParticipant[]>();
  if (lessonIds.length === 0) return result;

  const rows = await db
    .select({
      lessonId: lessonParticipants.lessonId,
      id: users.id,
      email: users.email,
    })
    .from(lessonParticipants)
    .innerJoin(users, eq(users.id, lessonParticipants.tuteeId))
    .where(inArray(lessonParticipants.lessonId, lessonIds))
    .orderBy(asc(users.email));

  for (const row of rows) {
    const list = result.get(row.lessonId) ?? [];
    list.push({ id: row.id, email: row.email });
    result.set(row.lessonId, list);
  }
  return result;
}

async function assignmentForLesson(
  user: AuthUser,
  lessonId: string,
  assignmentId: string | null,
): Promise<LessonAssignment | null> {
  if (!assignmentId) return null;
  const [assignment] = await db
    .select({
      id: assignments.id,
      title: assignments.title,
      instructions: assignments.instructions,
      dueAt: assignments.dueAt,
    })
    .from(assignments)
    .where(eq(assignments.id, assignmentId));
  if (!assignment) return null;

  const rows = await db
    .select({
      tuteeId: lessonParticipants.tuteeId,
      email: users.email,
      submissionId: submissions.id,
      markedAt: submissions.markedAt,
      grade: submissions.grade,
    })
    .from(lessonParticipants)
    .innerJoin(users, eq(users.id, lessonParticipants.tuteeId))
    .leftJoin(
      submissions,
      and(
        eq(submissions.assignmentId, assignmentId),
        eq(submissions.tuteeId, lessonParticipants.tuteeId),
      ),
    )
    .where(eq(lessonParticipants.lessonId, lessonId))
    .orderBy(asc(users.email));

  const visibleRows =
    user.role === 'tutee'
      ? rows.filter((row) => row.tuteeId === user.userId)
      : rows;

  return {
    ...assignment,
    participants: visibleRows.map((row) => ({
      tuteeId: row.tuteeId,
      email: row.email,
      status: !row.submissionId
        ? 'assigned'
        : row.markedAt
          ? 'marked'
          : 'submitted',
      submissionId: row.submissionId,
      grade: row.markedAt ? row.grade : null,
    })),
  };
}

export async function listLessons(
  user: AuthUser,
  from: Date,
  to: Date,
): Promise<LessonCalendarEvent[]> {
  assertTimeRange(from, to);
  if (to.getTime() - from.getTime() > MAX_CALENDAR_RANGE_MS) {
    throw new AppError(400, 'Calendar range cannot exceed 62 days');
  }
  if (user.role === 'admin') return [];

  const accessCondition =
    user.role === 'tutor'
      ? eq(lessons.tutorId, user.userId)
      : eq(lessonParticipants.tuteeId, user.userId);

  const rows = await db
    .selectDistinct({
      id: lessons.id,
      title: lessons.title,
      startsAt: lessons.startsAt,
      endsAt: lessons.endsAt,
      status: lessons.status,
      tutorId: lessons.tutorId,
      tutorEmail: users.email,
    })
    .from(lessons)
    .innerJoin(users, eq(users.id, lessons.tutorId))
    .leftJoin(lessonParticipants, eq(lessonParticipants.lessonId, lessons.id))
    .where(
      and(
        accessCondition,
        ne(lessons.status, 'cancelled'),
        lt(lessons.startsAt, to),
        gt(lessons.endsAt, from),
      ),
    )
    .orderBy(asc(lessons.startsAt));

  const participantMap = await participantsForLessons(rows.map((row) => row.id));
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    status: row.status as 'scheduled' | 'completed',
    tutor: { id: row.tutorId, email: row.tutorEmail },
    participants: participantMap.get(row.id) ?? [],
  }));
}

export async function getLesson(
  user: AuthUser,
  lessonId: string,
): Promise<LessonDetail> {
  const [row] = await db
    .select({
      id: lessons.id,
      title: lessons.title,
      description: lessons.description,
      startsAt: lessons.startsAt,
      endsAt: lessons.endsAt,
      status: lessons.status,
      completedAt: lessons.completedAt,
      createdAt: lessons.createdAt,
      updatedAt: lessons.updatedAt,
      tutorId: lessons.tutorId,
      tutorEmail: users.email,
      assignmentId: lessons.assignmentId,
    })
    .from(lessons)
    .innerJoin(users, eq(users.id, lessons.tutorId))
    .where(eq(lessons.id, lessonId));
  if (!row || row.status === 'cancelled') throw new AppError(404, 'Lesson not found');

  const participantMap = await participantsForLessons([lessonId]);
  const participants = participantMap.get(lessonId) ?? [];
  const allowed =
    row.tutorId === user.userId ||
    participants.some((participant) => participant.id === user.userId);
  if (!allowed) throw new AppError(403, 'You do not have access to this lesson');

  const notes = await db
    .select({
      id: lessonNotes.id,
      title: lessonNotes.title,
      fileName: lessonNotes.fileName,
      createdAt: lessonNotes.createdAt,
      updatedAt: lessonNotes.updatedAt,
    })
    .from(lessonNotes)
    .where(eq(lessonNotes.lessonId, lessonId))
    .orderBy(asc(lessonNotes.createdAt));
  const assignment = await assignmentForLesson(
    user,
    lessonId,
    row.assignmentId,
  );

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    status: row.status as 'scheduled' | 'completed',
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    tutor: { id: row.tutorId, email: row.tutorEmail },
    participants,
    canEdit:
      user.role === 'tutor' &&
      row.tutorId === user.userId &&
      canEditLesson(row.startsAt, row.status),
    notes,
    assignment,
  };
}
