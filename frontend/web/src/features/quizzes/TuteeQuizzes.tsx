import { useCallback, useEffect, useState } from 'react';
import { api, type TuteeQuizSummary } from '../../lib/api';
import { formatDate, formatDuration, percent } from './quizUi';
import { QuizTakeModal } from './QuizTakeModal';

export function TuteeQuizzes({ token }: { token: string }) {
  const [quizzes, setQuizzes] = useState<TuteeQuizSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [takingId, setTakingId] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api
      .getTuteeQuizzes(token)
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
      <h2 className="text-base font-semibold text-slate-900">Quizzes</h2>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {!quizzes && !error && <p className="mt-3 text-sm text-slate-500">Loading…</p>}
      {quizzes && quizzes.length === 0 && (
        <p className="mt-3 text-sm text-slate-500">No quizzes have been assigned to you yet.</p>
      )}

      <ul className="mt-4 space-y-3">
        {quizzes?.map((quiz) => (
          <QuizCard key={quiz.id} quiz={quiz} onTake={() => setTakingId(quiz.id)} />
        ))}
      </ul>

      {takingId && (
        <QuizTakeModal
          token={token}
          quizId={takingId}
          onClose={() => setTakingId(null)}
          onDone={load}
        />
      )}
    </section>
  );
}

function QuizCard({
  quiz,
  onTake,
}: {
  quiz: TuteeQuizSummary;
  onTake: () => void;
}) {
  const pct = percent(quiz.lastScore, quiz.lastMaxPoints);
  const canTake = quiz.attemptsRemaining > 0 || quiz.hasInProgressAttempt;
  const label = quiz.hasInProgressAttempt
    ? 'Resume'
    : quiz.attemptsUsed > 0
      ? 'Retake'
      : 'Start';

  return (
    <li className="rounded-lg border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">{quiz.title}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {quiz.tutorEmail} · {quiz.questionCount} questions · Due {formatDate(quiz.dueAt)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {quiz.attemptsUsed}/{quiz.maxAttempts} attempts used
            {quiz.timeLimitSeconds
              ? ` · ${formatDuration(quiz.timeLimitSeconds)} limit`
              : ''}
            {pct !== null && ` · Last score ${quiz.lastScore}/${quiz.lastMaxPoints} (${pct}%)`}
          </p>
        </div>
        <button
          type="button"
          disabled={!canTake}
          onClick={onTake}
          className="shrink-0 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {canTake ? label : 'No attempts left'}
        </button>
      </div>
    </li>
  );
}
