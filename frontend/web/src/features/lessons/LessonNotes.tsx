import { useRef, useState, type SyntheticEvent } from 'react';
import {
  api,
  openFile,
  type LessonNote,
  type Role,
  type SignedFile,
} from '../../lib/api';
import { Field, inputClass } from '../../components/Field';
import { LazyPdfViewer } from '../annotations/LazyPdfViewer';

export function LessonNotes({
  token,
  role,
  lessonId,
  notes,
  onChanged,
}: {
  token: string;
  role: Extract<Role, 'tutor' | 'tutee'>;
  lessonId: string;
  notes: LessonNote[];
  onChanged: () => void;
}) {
  const [viewer, setViewer] = useState<SignedFile | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function getFile(note: LessonNote, view: boolean) {
    setError(null);
    try {
      const signed = await api.getLessonNoteFile(token, lessonId, note.id);
      if (view) setViewer(signed);
      else openFile(signed);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Failed to open note');
    }
  }

  return (
    <div className="mt-5 border-t border-slate-200 pt-4">
      <h4 className="text-sm font-medium text-slate-900">Lesson notes</h4>

      {notes.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">No lesson notes uploaded yet.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {notes.map((note) => (
            <NoteRow
              key={note.id}
              token={token}
              role={role}
              lessonId={lessonId}
              note={note}
              onView={() => getFile(note, true)}
              onDownload={() => getFile(note, false)}
              onChanged={onChanged}
              onError={setError}
            />
          ))}
        </ul>
      )}

      {role === 'tutor' && (
        <AddNoteForm
          token={token}
          lessonId={lessonId}
          onChanged={onChanged}
          onError={setError}
        />
      )}

      {error && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {viewer && (
        <LazyPdfViewer
          fileUrl={viewer.url}
          fileName={viewer.filename}
          onClose={() => setViewer(null)}
        />
      )}
    </div>
  );
}

function AddNoteForm({
  token,
  lessonId,
  onChanged,
  onError,
}: {
  token: string;
  lessonId: string;
  onChanged: () => void;
  onError: (message: string | null) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event: SyntheticEvent) {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return onError('Choose a PDF to upload');
    onError(null);
    setSaving(true);
    try {
      await api.addLessonNote(token, lessonId, title.trim() || undefined, file);
      setTitle('');
      if (fileRef.current) fileRef.current.value = '';
      onChanged();
    } catch (reason) {
      onError(reason instanceof Error ? reason.message : 'Failed to upload note');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-4 rounded-lg bg-slate-50 p-3">
      <p className="text-sm font-medium text-slate-800">Add a PDF note</p>
      <div className="mt-2 space-y-2">
        <Field label="Display title (optional)">
          <input
            className={inputClass}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Lesson slides"
          />
        </Field>
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf"
          className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-slate-100"
        />
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {saving ? 'Uploading…' : 'Upload note'}
        </button>
      </div>
    </form>
  );
}

function NoteRow({
  token,
  role,
  lessonId,
  note,
  onView,
  onDownload,
  onChanged,
  onError,
}: {
  token: string;
  role: Extract<Role, 'tutor' | 'tutee'>;
  lessonId: string;
  note: LessonNote;
  onView: () => void;
  onDownload: () => void;
  onChanged: () => void;
  onError: (message: string | null) => void;
}) {
  const replaceRef = useRef<HTMLInputElement>(null);
  const [working, setWorking] = useState(false);

  async function rename() {
    const title = window.prompt('Note title (leave blank to use the filename):', note.title ?? '');
    if (title === null) return;
    await run(() => api.renameLessonNote(token, lessonId, note.id, title.trim() || null));
  }

  async function remove() {
    if (!window.confirm(`Remove "${note.title || note.fileName}"?`)) return;
    await run(() => api.deleteLessonNote(token, lessonId, note.id));
  }

  async function replace(file: File | undefined) {
    if (!file) return;
    await run(() => api.replaceLessonNote(token, lessonId, note.id, file));
    if (replaceRef.current) replaceRef.current.value = '';
  }

  async function run(action: () => Promise<unknown>) {
    onError(null);
    setWorking(true);
    try {
      await action();
      onChanged();
    } catch (reason) {
      onError(reason instanceof Error ? reason.message : 'Note action failed');
    } finally {
      setWorking(false);
    }
  }

  return (
    <li className="rounded-lg border border-slate-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-slate-800">
            {note.title || note.fileName}
          </p>
          {note.title && (
            <p className="truncate text-xs text-slate-400">{note.fileName}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onView}
            disabled={working}
            className="text-xs font-medium text-slate-700 hover:underline"
          >
            View
          </button>
          <button
            type="button"
            onClick={onDownload}
            disabled={working}
            className="text-xs font-medium text-slate-700 hover:underline"
          >
            Download
          </button>
          {role === 'tutor' && (
            <>
              <button
                type="button"
                onClick={rename}
                disabled={working}
                className="text-xs font-medium text-slate-700 hover:underline"
              >
                Rename
              </button>
              <label className="cursor-pointer text-xs font-medium text-slate-700 hover:underline">
                Replace
                <input
                  ref={replaceRef}
                  type="file"
                  accept="application/pdf"
                  disabled={working}
                  className="hidden"
                  onChange={(event) => replace(event.target.files?.[0])}
                />
              </label>
              <button
                type="button"
                onClick={remove}
                disabled={working}
                className="text-xs font-medium text-red-700 hover:underline"
              >
                Remove
              </button>
            </>
          )}
        </div>
      </div>
    </li>
  );
}
