import { useCallback, useEffect, useState } from 'react';
import {
  api,
  openFile,
  type TuteeRef,
  type TutorTuteeAssignment,
} from '../../lib/api';
import { StatusBadge } from '../../components/StatusBadge';
import { SubmissionMark } from '../assignments/SubmissionMark';

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString() : '—');

export function TuteeRoster({ token }: { token: string }) {
  const [selected, setSelected] = useState<TuteeRef | null>(null);

  if (selected) {
    return (
      <div>
        <button
          onClick={() => setSelected(null)}
          className="text-sm font-medium text-slate-600 hover:underline"
        >
          ← All tutees
        </button>
        <TuteeAssignments token={token} tutee={selected} />
      </div>
    );
  }

  return <TuteeList token={token} onOpen={setSelected} />;
}

function TuteeList({ token, onOpen }: { token: string; onOpen: (t: TuteeRef) => void }) {
  const [tutees, setTutees] = useState<TuteeRef[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getTutees(token)
      .then((t) => active && setTutees(t))
      .catch((e) => active && setError(e instanceof Error ? e.message : 'Failed to load'));
    return () => {
      active = false;
    };
  }, [token]);

  if (error) return <p className="mt-3 text-sm text-red-600">{error}</p>;
  if (!tutees) return <p className="mt-3 text-sm text-slate-500">Loading…</p>;
  if (tutees.length === 0)
    return <p className="mt-3 text-sm text-slate-500">No tutees yet. Invite one below.</p>;

  return (
    <ul className="mt-3 divide-y divide-slate-100">
      {tutees.map((t) => (
        <li key={t.id}>
          <button
            onClick={() => onOpen(t)}
            className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 rounded-lg px-2 -mx-2 transition"
          >
            <span className="text-sm font-medium text-slate-900 truncate">{t.email}</span>
            <span className="text-xs text-slate-400 shrink-0">View →</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function TuteeAssignments({ token, tutee }: { token: string; tutee: TuteeRef }) {
  const [items, setItems] = useState<TutorTuteeAssignment[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .getAssignmentsForTutee(token, tutee.id)
      .then(setItems)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'));
  }, [token, tutee.id]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="mt-3">
      <h3 className="text-sm font-semibold text-slate-900 truncate">{tutee.email}</h3>

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {!items && !error && <p className="mt-2 text-sm text-slate-500">Loading…</p>}
      {items && items.length === 0 && (
        <p className="mt-2 text-sm text-slate-500">Nothing assigned to this tutee yet.</p>
      )}

      {items && items.length > 0 && (
        <ul className="mt-3 space-y-3">
          {items.map((a) => (
            <li key={a.id} className="rounded-lg border border-slate-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{a.title}</p>
                  <p className="text-xs text-slate-500">Due {fmtDate(a.dueAt)}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {a.status === 'marked' && a.grade && (
                    <span className="text-xs font-medium text-slate-500">{a.grade}</span>
                  )}
                  <StatusBadge status={a.status} />
                </div>
              </div>

              {a.submissionId ? (
                <div className="mt-2">
                  <SubmissionMark
                    token={token}
                    submissionId={a.submissionId}
                    status={a.status}
                    onMarked={load}
                  />
                </div>
              ) : (
                <button
                  onClick={async () => openFile(await api.getQuestionFile(token, a.id))}
                  className="mt-2 text-xs font-medium text-slate-900 hover:underline"
                >
                  Download question PDF
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
