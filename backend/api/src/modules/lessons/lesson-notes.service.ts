import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '../../db/index.js';
import {
  lessonNotes,
  lessonParticipants,
  lessons,
} from '../../db/schema.js';
import { AppError } from '../../lib/errors.js';
import {
  assertPdf,
  deleteObject,
  getSignedUrl,
  uploadPdf,
} from '../../lib/storage.js';
import type { UploadedFile } from '../../lib/multipart.js';
import type { AuthUser } from '../../plugins/auth.js';
import type { LessonNote } from './lessons.schema.js';

function toNote(row: {
  id: string;
  title: string | null;
  fileName: string;
  createdAt: Date;
  updatedAt: Date;
}): LessonNote {
  return row;
}

async function assertTutorLesson(tutorId: string, lessonId: string) {
  const [lesson] = await db
    .select({ id: lessons.id, status: lessons.status })
    .from(lessons)
    .where(and(eq(lessons.id, lessonId), eq(lessons.tutorId, tutorId)));
  if (!lesson || lesson.status === 'cancelled') {
    throw new AppError(404, 'Lesson not found');
  }
}

async function noteOwnedByTutor(
  tutorId: string,
  lessonId: string,
  noteId: string,
) {
  const [row] = await db
    .select({
      id: lessonNotes.id,
      lessonId: lessonNotes.lessonId,
      title: lessonNotes.title,
      fileKey: lessonNotes.fileKey,
      fileName: lessonNotes.fileName,
      createdAt: lessonNotes.createdAt,
      updatedAt: lessonNotes.updatedAt,
      lessonStatus: lessons.status,
    })
    .from(lessonNotes)
    .innerJoin(lessons, eq(lessons.id, lessonNotes.lessonId))
    .where(
      and(
        eq(lessonNotes.id, noteId),
        eq(lessonNotes.lessonId, lessonId),
        eq(lessons.tutorId, tutorId),
      ),
    );
  if (!row || row.lessonStatus === 'cancelled') {
    throw new AppError(404, 'Lesson note not found');
  }
  return row;
}

export async function addLessonNote(
  tutor: AuthUser,
  lessonId: string,
  title: string | undefined,
  file: UploadedFile,
): Promise<LessonNote> {
  assertPdf(file.buffer);
  await assertTutorLesson(tutor.userId, lessonId);

  const id = randomUUID();
  const key = `lessons/${lessonId}/notes/${id}/${randomUUID()}.pdf`;
  await uploadPdf(key, file.buffer);

  try {
    const [created] = await db
      .insert(lessonNotes)
      .values({
        id,
        lessonId,
        title: title?.trim() || null,
        fileKey: key,
        fileName: file.filename,
        uploadedBy: tutor.userId,
      })
      .returning({
        id: lessonNotes.id,
        title: lessonNotes.title,
        fileName: lessonNotes.fileName,
        createdAt: lessonNotes.createdAt,
        updatedAt: lessonNotes.updatedAt,
      });
    if (!created) throw new Error('Failed to create lesson note');
    return toNote(created);
  } catch (error) {
    await deleteObject(key);
    throw error;
  }
}

export async function renameLessonNote(
  tutorId: string,
  lessonId: string,
  noteId: string,
  title: string | null,
): Promise<LessonNote> {
  await noteOwnedByTutor(tutorId, lessonId, noteId);
  const [updated] = await db
    .update(lessonNotes)
    .set({ title: title?.trim() || null, updatedAt: new Date() })
    .where(eq(lessonNotes.id, noteId))
    .returning({
      id: lessonNotes.id,
      title: lessonNotes.title,
      fileName: lessonNotes.fileName,
      createdAt: lessonNotes.createdAt,
      updatedAt: lessonNotes.updatedAt,
    });
  if (!updated) throw new AppError(404, 'Lesson note not found');
  return toNote(updated);
}

export async function replaceLessonNote(
  tutorId: string,
  lessonId: string,
  noteId: string,
  file: UploadedFile,
): Promise<LessonNote> {
  assertPdf(file.buffer);
  const existing = await noteOwnedByTutor(tutorId, lessonId, noteId);
  const newKey = `lessons/${existing.lessonId}/notes/${noteId}/${randomUUID()}.pdf`;
  await uploadPdf(newKey, file.buffer);

  try {
    const [updated] = await db
      .update(lessonNotes)
      .set({
        fileKey: newKey,
        fileName: file.filename,
        updatedAt: new Date(),
      })
      .where(eq(lessonNotes.id, noteId))
      .returning({
        id: lessonNotes.id,
        title: lessonNotes.title,
        fileName: lessonNotes.fileName,
        createdAt: lessonNotes.createdAt,
        updatedAt: lessonNotes.updatedAt,
      });
    if (!updated) throw new AppError(404, 'Lesson note not found');
    await deleteObject(existing.fileKey);
    return toNote(updated);
  } catch (error) {
    await deleteObject(newKey);
    throw error;
  }
}

export async function deleteLessonNote(
  tutorId: string,
  lessonId: string,
  noteId: string,
): Promise<{ id: string }> {
  const existing = await noteOwnedByTutor(tutorId, lessonId, noteId);
  const [deleted] = await db
    .delete(lessonNotes)
    .where(eq(lessonNotes.id, noteId))
    .returning({ id: lessonNotes.id });
  if (!deleted) throw new AppError(404, 'Lesson note not found');
  await deleteObject(existing.fileKey);
  return deleted;
}

export async function getLessonNoteFile(
  user: AuthUser,
  lessonId: string,
  noteId: string,
): Promise<{ url: string; filename: string }> {
  const [row] = await db
    .select({
      lessonId: lessonNotes.lessonId,
      fileKey: lessonNotes.fileKey,
      fileName: lessonNotes.fileName,
      tutorId: lessons.tutorId,
      lessonStatus: lessons.status,
    })
    .from(lessonNotes)
    .innerJoin(lessons, eq(lessons.id, lessonNotes.lessonId))
    .where(
      and(eq(lessonNotes.id, noteId), eq(lessonNotes.lessonId, lessonId)),
    );
  if (!row || row.lessonStatus === 'cancelled') {
    throw new AppError(404, 'Lesson note not found');
  }

  let allowed = row.tutorId === user.userId;
  if (!allowed) {
    const [participant] = await db
      .select({ id: lessonParticipants.id })
      .from(lessonParticipants)
      .where(
        and(
          eq(lessonParticipants.lessonId, row.lessonId),
          eq(lessonParticipants.tuteeId, user.userId),
        ),
      );
    allowed = !!participant;
  }
  if (!allowed) {
    throw new AppError(403, 'You do not have access to this lesson note');
  }

  return {
    url: await getSignedUrl(row.fileKey),
    filename: row.fileName,
  };
}
