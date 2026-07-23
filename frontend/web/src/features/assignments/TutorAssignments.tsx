import { useCallback, useEffect, useState, type SyntheticEvent } from 'react';
import {
  api,
  openFile,
  type TutorAssignment,
  type TutorAssignmentDetail,
  type TuteeRef,
} from '../../lib/api';
import { Field, inputClass } from '../../components/Field';
import { StatusBadge } from '../../components/StatusBadge';

type View = { name: 'list' } | { name: 'create' } | { name: 'detail'; id: string };

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString() : '—';

export function TutorAssignments({ token }: { token: string }) {
  const [view, setView] = useState<View>({ name: 'list' });

  return (
    <section className="mt-6 rounded-xl border border-slate-200 p-5 text-left">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-slate-900">Assignments</h2>
        {view.name === 'list' && (
          <button
            onClick={() => setView({ name: 'create' })}
            className="text-sm font-medium bg-slate-900 text-white rounded-lg px-3 py-1.5 hover:bg-slate-800 transition"
          >
            New assignment
          </button>
        )}
        {view.name !== 'list' && (
          <button
            onClick={() => setView({ name: 'list' })}
            className="text-sm font-medium text-slate-600 hover:underline"
          >
            ← Back
          </button>
        )}
      </div>

      {view.name === 'list' && (
        <AssignmentList token={token} onOpen={(id) => setView({ name: 'detail', id })} />
      )}
      {view.name === 'create' && (
        <CreateAssignmentForm token={token} onDone={() => setView({ name: 'list' })} />
      )}
      {view.name === 'detail' && <AssignmentDetail token={token} id={view.id} />}
    </section>
  );
}

function AssignmentList({ token, onOpen }: { token: string; onOpen: (id: string) => void }) {
  const [items, setItems] = useState<TutorAssignment[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getTutorAssignments(token)
      .then((a) => active && setItems(a))
      .catch((e) => active && setError(e instanceof Error ? e.message : 'Failed to load'));
    return () => {
      active = false;
    };
  }, [token]);

  if (error) return <p className="mt-3 text-sm text-red-600">{error}</p>;
  if (!items) return <p className="mt-3 text-sm text-slate-500">Loading…</p>;
  if (items.length === 0)
    return <p className="mt-3 text-sm text-slate-500">No assignments yet.</p>;

  return (
    <ul className="mt-3 divide-y divide-slate-100">
      {items.map((a) => (
        <li key={a.id}>
          <button
            onClick={() => onOpen(a.id)}
            className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 rounded-lg px-2 -mx-2 transition"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 truncate">{a.title}</p>
              <p className="text-xs text-slate-500">Due {fmtDate(a.dueAt)}</p>
            </div>
            <span className="text-xs text-slate-500 shrink-0">
              {a.submittedCount}/{a.targetCount} submitted · {a.markedCount} marked
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function CreateAssignmentForm({ token, onDone }: { token: string; onDone: () => void }) {
  const [tutees, setTutees] = useState<TuteeRef[] | null>(null);
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getTutees(token)
      .then((t) => active && setTutees(t))
      .catch((e) => active && setError(e instanceof Error ? e.message : 'Failed to load tutees'));
    return () => {
      active = false;
    };
  }, [token]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleSubmit(e: SyntheticEvent) {
    e.preventDefault();
    setError(null);
    if (!file) return setError('Please choose a PDF file');
    if (selected.size === 0) return setError('Select at least one tutee');
    setLoading(true);
    try {
      await api.createAssignment(
        token,
        {
          title,
          instructions: instructions || undefined,
          dueAt: dueAt || undefined,
          tuteeIds: [...selected],
        },
        file,
      );
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <Field label="Title">
        <input
          className={inputClass}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Algebra Worksheet 1"
          required
        />
      </Field>

      <Field label="Instructions (optional)">
        <textarea
          className={inputClass}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          rows={2}
          placeholder="Show your working."
        />
      </Field>

      <Field label="Due date (optional)">
        <input
          className={inputClass}
          type="date"
          value={dueAt}
          onChange={(e) => setDueAt(e.target.value)}
        />
      </Field>

      <div>
        <span className="text-sm font-medium text-slate-700">Assign to</span>
        <div className="mt-1 rounded-lg border border-slate-300 p-2 max-h-40 overflow-y-auto">
          {!tutees && <p className="text-sm text-slate-500 p-1">Loading tutees…</p>}
          {tutees && tutees.length === 0 && (
            <p className="text-sm text-slate-500 p-1">
              You have no tutees yet. Invite one first.
            </p>
          )}
          {tutees?.map((t) => (
            <label
              key={t.id}
              className="flex items-center gap-2 py-1 px-1 text-sm text-slate-700 cursor-pointer hover:bg-slate-50 rounded"
            >
              <input
                type="checkbox"
                checked={selected.has(t.id)}
                onChange={() => toggle(t.id)}
              />
              <span className="truncate">{t.email}</span>
            </label>
          ))}
        </div>
      </div>

      <Field label="Question PDF">
        <input
          type="file"
          accept="application/pdf"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-slate-200"
          required
        />
      </Field>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-slate-900 text-white rounded-lg py-2.5 font-medium hover:bg-slate-800 disabled:opacity-60 transition"
      >
        {loading ? 'Creating…' : 'Create assignment'}
      </button>
    </form>
  );
}

function AssignmentDetail({ token, id }: { token: string; id: string }) {
  const [detail, setDetail] = useState<TutorAssignmentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .getAssignmentDetail(token, id)
      .then(setDetail)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'));
  }, [token, id]);

  useEffect(() => {
    load();
  }, [load]);

  async function downloadQuestion() {
    try {
      openFile(await api.getQuestionFile(token, id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed');
    }
  }

  if (error) return <p className="mt-3 text-sm text-red-600">{error}</p>;
  if (!detail) return <p className="mt-3 text-sm text-slate-500">Loading…</p>;

  return (
    <div className="mt-4">
      <h3 className="text-sm font-semibold text-slate-900">{detail.title}</h3>
      {detail.instructions && (
        <p className="text-sm text-slate-600 mt-1">{detail.instructions}</p>
      )}
      <button
        onClick={downloadQuestion}
        className="mt-2 text-sm font-medium text-slate-900 hover:underline"
      >
        Download question PDF
      </button>

      <ul className="mt-4 space-y-3">
        {detail.targets.map((t) => (
          <TargetRow key={t.tuteeId} token={token} target={t} onMarked={load} />
        ))}
      </ul>
    </div>
  );
}

function TargetRow({
  token,
  target,
  onMarked,
}: {
  token: string;
  target: TutorAssignmentDetail['targets'][number];
  onMarked: () => void;
}) {
  const [grade, setGrade] = useState('');
  const [feedback, setFeedback] = useState('');
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function download() {
    if (!target.submissionId) return;
    try {
      openFile(await api.getSubmissionFile(token, target.submissionId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed');
    }
  }

  async function save(e: SyntheticEvent) {
    e.preventDefault();
    if (!target.submissionId) return;
    setError(null);
    setLoading(true);
    try {
      await api.markSubmission(token, target.submissionId, grade, feedback || undefined);
      setOpen(false);
      onMarked();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save mark');
    } finally {
      setLoading(false);
    }
  }

  return (
    <li className="rounded-lg border border-slate-200 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-slate-700 truncate">{target.email}</span>
        <div className="flex items-center gap-2 shrink-0">
          {target.status === 'marked' && target.grade && (
            <span className="text-xs font-medium text-slate-500">{target.grade}</span>
          )}
          <StatusBadge status={target.status} />
        </div>
      </div>

      {target.submissionId && (
        <div className="mt-2 flex items-center gap-3">
          <button onClick={download} className="text-xs font-medium text-slate-900 hover:underline">
            Download submission
          </button>
          <button
            onClick={() => setOpen((o) => !o)}
            className="text-xs font-medium text-slate-900 hover:underline"
          >
            {target.status === 'marked' ? 'Update mark' : 'Mark'}
          </button>
        </div>
      )}

      {open && target.submissionId && (
        <form onSubmit={save} className="mt-3 space-y-2">
          <input
            className={inputClass}
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            placeholder="Grade (e.g. A-, 82%)"
            required
          />
          <textarea
            className={inputClass}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            rows={2}
            placeholder="Feedback (optional)"
          />
          {error && <p className="text-xs text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="bg-slate-900 text-white rounded-lg px-3 py-1.5 text-sm font-medium hover:bg-slate-800 disabled:opacity-60 transition"
          >
            {loading ? 'Saving…' : 'Save mark'}
          </button>
        </form>
      )}

      {!open && error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </li>
  );
}
