import { useCallback, useEffect, useState } from 'react';
import { api, type TutorRef, type TuteeAssignment } from '../../lib/api';
import { TuteeAssignmentCard } from '../assignments/TuteeAssignmentCard';

/** Tutee's view of their tutors; drill into one to see that tutor's assignments. */
export function TutorRoster({ token }: { token: string }) {
  const [selected, setSelected] = useState<TutorRef | null>(null);

  if (selected) {
    return (
      <div>
        <button
          onClick={() => setSelected(null)}
          className="text-sm font-medium text-slate-600 hover:underline"
        >
          ← All tutors
        </button>
        <TutorAssignments token={token} tutor={selected} />
      </div>
    );
  }

  return <TutorList token={token} onOpen={setSelected} />;
}

function TutorList({ token, onOpen }: { token: string; onOpen: (t: TutorRef) => void }) {
  const [tutors, setTutors] = useState<TutorRef[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getTutors(token)
      .then((t) => active && setTutors(t))
      .catch((e) => active && setError(e instanceof Error ? e.message : 'Failed to load'));
    return () => {
      active = false;
    };
  }, [token]);

  if (error) return <p className="mt-3 text-sm text-red-600">{error}</p>;
  if (!tutors) return <p className="mt-3 text-sm text-slate-500">Loading…</p>;
  if (tutors.length === 0)
    return <p className="mt-3 text-sm text-slate-500">You have no tutors yet.</p>;

  return (
    <ul className="mt-3 divide-y divide-slate-100">
      {tutors.map((t) => (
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

function TutorAssignments({ token, tutor }: { token: string; tutor: TutorRef }) {
  const [items, setItems] = useState<TuteeAssignment[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .getAssignmentsFromTutor(token, tutor.id)
      .then(setItems)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'));
  }, [token, tutor.id]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="mt-3">
      <h3 className="text-sm font-semibold text-slate-900 truncate">{tutor.email}</h3>

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {!items && !error && <p className="mt-2 text-sm text-slate-500">Loading…</p>}
      {items && items.length === 0 && (
        <p className="mt-2 text-sm text-slate-500">Nothing assigned by this tutor yet.</p>
      )}

      {items && items.length > 0 && (
        <ul className="mt-3 space-y-3">
          {items.map((a) => (
            <TuteeAssignmentCard
              key={a.id}
              token={token}
              assignment={a}
              onChanged={load}
              showTutor={false}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
