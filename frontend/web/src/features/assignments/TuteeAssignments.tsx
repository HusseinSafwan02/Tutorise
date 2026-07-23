import { useCallback, useEffect, useState } from 'react';
import { api, type TuteeAssignment } from '../../lib/api';
import { TuteeAssignmentCard } from './TuteeAssignmentCard';

/** A tutee's flat list of all their assignments, each labelled with its tutor. */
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
    <section className="rounded-xl border border-slate-200 bg-white p-5 text-left">
      <h2 className="text-base font-semibold text-slate-900">Your assignments</h2>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {!items && !error && <p className="mt-3 text-sm text-slate-500">Loading…</p>}
      {items && items.length === 0 && (
        <p className="mt-3 text-sm text-slate-500">Nothing assigned yet.</p>
      )}

      {items && items.length > 0 && (
        <ul className="mt-3 space-y-3">
          {items.map((a) => (
            <TuteeAssignmentCard key={a.id} token={token} assignment={a} onChanged={load} />
          ))}
        </ul>
      )}
    </section>
  );
}
