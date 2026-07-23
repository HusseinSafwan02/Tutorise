import { useCallback, useEffect, useRef, useState } from 'react';
import { api, openFile, type TuteeAssignment } from '../../lib/api';
import { StatusBadge } from '../../components/StatusBadge';

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString() : '—');

export function TuteeAssignments({ token }: { token: string }) {
  const [items, setItems] = useState<TuteeAssignment[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .getTuteeAssignments(token)
      .then(setItems)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'));
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <section className="mt-6 rounded-xl border border-slate-200 p-5 text-left">
      <h2 className="text-base font-semibold text-slate-900">Your assignments</h2>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {!items && !error && <p className="mt-3 text-sm text-slate-500">Loading…</p>}
      {items && items.length === 0 && (
        <p className="mt-3 text-sm text-slate-500">Nothing assigned yet.</p>
      )}

      {items && items.length > 0 && (
        <ul className="mt-3 space-y-3">
          {items.map((a) => (
            <AssignmentRow key={a.id} token={token} assignment={a} onSubmitted={load} />
          ))}
        </ul>
      )}
    </section>
  );
}

function AssignmentRow({
  token,
  assignment,
  onSubmitted,
}: {
  token: string;
  assignment: TuteeAssignment;
  onSubmitted: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function downloadQuestion() {
    try {
      openFile(await api.getQuestionFile(token, assignment.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed');
    }
  }

  async function submit() {
    const file = fileRef.current?.files?.[0];
    if (!file) return setError('Choose your completed PDF first');
    setError(null);
    setLoading(true);
    try {
      await api.submitAssignment(token, assignment.id, file);
      onSubmitted();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Submit failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <li className="rounded-lg border border-slate-200 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-900 truncate">{assignment.title}</p>
          <p className="text-xs text-slate-500">Due {fmtDate(assignment.dueAt)}</p>
        </div>
        <StatusBadge status={assignment.status} />
      </div>

      {assignment.instructions && (
        <p className="mt-2 text-sm text-slate-600">{assignment.instructions}</p>
      )}

      <button
        onClick={downloadQuestion}
        className="mt-2 text-sm font-medium text-slate-900 hover:underline"
      >
        Download question PDF
      </button>

      {assignment.status === 'assigned' && (
        <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf"
            className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-slate-200"
          />
          <button
            onClick={submit}
            disabled={loading}
            className="shrink-0 bg-slate-900 text-white rounded-lg px-4 py-2 text-sm font-medium hover:bg-slate-800 disabled:opacity-60 transition"
          >
            {loading ? 'Uploading…' : 'Submit'}
          </button>
        </div>
      )}

      {assignment.status === 'submitted' && (
        <p className="mt-3 text-sm text-amber-700">Submitted — awaiting marking.</p>
      )}

      {assignment.status === 'marked' && (
        <div className="mt-3 rounded-lg bg-green-50 border border-green-100 p-3">
          <p className="text-sm font-medium text-green-800">Grade: {assignment.grade}</p>
          {assignment.feedback && (
            <p className="mt-1 text-sm text-green-700">{assignment.feedback}</p>
          )}
        </div>
      )}

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </li>
  );
}
