import { useCallback, useEffect, useState } from 'react';
import { api, type TutorQuizSummary } from '../../lib/api';
import { QuizStatusBadge, formatDate, formatDuration } from './quizUi';
import { QuizBuilder } from './QuizBuilder';

type Editing = { mode: 'create' } | { mode: 'edit'; id: string } | null;

export function TutorQuizzes({ token }: { token: string }) {
  const [quizzes, setQuizzes] = useState<TutorQuizSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(null);

  const load = useCallback(() => {
    setError(null);
    api
      .getTutorQuizzes(token)
      .then(setQuizzes)
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : 'Failed to load quizzes'),
      );
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 text-left">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-slate-900">Quizzes</h2>
        <button
          type="button"
          onClick={() => setEditing({ mode: 'create' })}
          className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
        >
          New quiz
        </button>
      </div>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {!quizzes && !error && <p className="mt-3 text-sm text-slate-500">Loading…</p>}
      {quizzes && quizzes.length === 0 && (
        <p className="mt-3 text-sm text-slate-500">
          No quizzes yet. Create one and assign it to your tutees.
        </p>
      )}

      <ul className="mt-4 space-y-3">
        {quizzes?.map((quiz) => (
          <li key={quiz.id}>
            <button
              type="button"
              onClick={() => setEditing({ mode: 'edit', id: quiz.id })}
              className="block w-full rounded-lg border border-slate-200 p-4 text-left hover:bg-slate-50"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">{quiz.title}</p>
                <QuizStatusBadge status={quiz.status} />
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {quiz.questionCount} questions · {quiz.targetCount} assigned ·{' '}
                {quiz.attemptCount} attempts · Due {formatDate(quiz.dueAt)}
                {quiz.timeLimitSeconds
                  ? ` · ${formatDuration(quiz.timeLimitSeconds)} limit`
                  : ''}
              </p>
            </button>
          </li>
        ))}
      </ul>

      {editing && (
        <QuizBuilder
          token={token}
          quizId={editing.mode === 'edit' ? editing.id : undefined}
          onClose={() => setEditing(null)}
          onSaved={load}
        />
      )}
    </section>
  );
}
