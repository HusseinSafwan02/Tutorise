import { useCallback, useEffect, useRef, useState } from 'react';
import {
  api,
  type AttemptReview,
  type InProgressAttempt,
  type TakePayload,
} from '../../lib/api';
import { ModalShell, formatDuration } from './quizUi';
import { QuizReview } from './QuizReview';

type Phase =
  | { name: 'landing' }
  | { name: 'taking'; attempt: InProgressAttempt }
  | { name: 'done'; review: AttemptReview };

export function QuizTakeModal({
  token,
  quizId,
  onClose,
  onDone,
}: {
  token: string;
  quizId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [take, setTake] = useState<TakePayload | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: 'landing' });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError(null);
    api
      .getQuizTake(token, quizId)
      .then(setTake)
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : 'Failed to load quiz'),
      );
  }, [token, quizId]);

  useEffect(() => {
    load();
  }, [load]);

  async function begin() {
    setError(null);
    setBusy(true);
    try {
      const attempt = await api.startQuizAttempt(token, quizId);
      setAnswers({});
      setPhase({ name: 'taking', attempt });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Failed to start attempt');
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (phase.name !== 'taking' || !take) return;
    setError(null);
    setBusy(true);
    try {
      const payload = take.questions.map((question) => ({
        questionId: question.id,
        selectedOptionId: answers[question.id] ?? null,
      }));
      const review = await api.submitQuizAttempt(token, quizId, phase.attempt.id, payload);
      setPhase({ name: 'done', review });
      onDone();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Failed to submit attempt');
    } finally {
      setBusy(false);
    }
  }

  const title = take?.title ?? 'Quiz';

  return (
    <ModalShell title={title} onClose={onClose} wide>
      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {!take && !error && <p className="text-sm text-slate-500">Loading…</p>}

      {take && phase.name === 'landing' && (
        <Landing take={take} busy={busy} onBegin={begin} />
      )}

      {take && phase.name === 'taking' && (
        <Taking
          take={take}
          attempt={phase.attempt}
          answers={answers}
          onSelect={(questionId, optionId) =>
            setAnswers((current) => ({ ...current, [questionId]: optionId }))
          }
          busy={busy}
          onSubmit={submit}
        />
      )}

      {phase.name === 'done' && (
        <div>
          <QuizReview review={phase.review} />
          <button
            type="button"
            onClick={onClose}
            className="mt-5 w-full rounded-lg bg-slate-900 py-2.5 font-medium text-white hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      )}
    </ModalShell>
  );
}

function Landing({
  take,
  busy,
  onBegin,
}: {
  take: TakePayload;
  busy: boolean;
  onBegin: () => void;
}) {
  const canStart = take.attemptsRemaining > 0 || take.inProgress !== null;
  return (
    <div>
      {take.instructions && (
        <p className="whitespace-pre-wrap text-sm text-slate-700">{take.instructions}</p>
      )}
      <ul className="mt-4 space-y-1 text-sm text-slate-600">
        <li>{take.questions.length} questions</li>
        <li>
          Attempts: {take.attemptsUsed} used ·{' '}
          {take.attemptsRemaining} of {take.maxAttempts} remaining
        </li>
        <li>
          Time limit:{' '}
          {take.timeLimitSeconds
            ? formatDuration(take.timeLimitSeconds)
            : 'None'}
        </li>
      </ul>
      {take.timeLimitSeconds && (
        <p className="mt-3 text-xs text-slate-500">
          The timer keeps running past the limit — you can still submit, but it will be
          flagged as exceeded.
        </p>
      )}
      <button
        type="button"
        disabled={busy || !canStart}
        onClick={onBegin}
        className="mt-5 w-full rounded-lg bg-slate-900 py-2.5 font-medium text-white hover:bg-slate-800 disabled:opacity-60"
      >
        {!canStart
          ? 'No attempts remaining'
          : busy
            ? 'Starting…'
            : take.inProgress
              ? 'Resume attempt'
              : 'Start attempt'}
      </button>
    </div>
  );
}

function Taking({
  take,
  attempt,
  answers,
  onSelect,
  busy,
  onSubmit,
}: {
  take: TakePayload;
  attempt: InProgressAttempt;
  answers: Record<string, string>;
  onSelect: (questionId: string, optionId: string) => void;
  busy: boolean;
  onSubmit: () => void;
}) {
  const elapsed = useElapsed(attempt.startedAt);
  const exceeded =
    attempt.timeLimitSeconds !== null && elapsed > attempt.timeLimitSeconds;
  const answeredCount = take.questions.filter((q) => answers[q.id]).length;

  return (
    <div>
      <div className="sticky top-0 z-10 -mx-5 mb-4 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-2">
        <span className="text-sm text-slate-500">
          {answeredCount} / {take.questions.length} answered
        </span>
        <span
          className={`text-sm font-medium tabular-nums ${
            exceeded ? 'text-red-600' : 'text-slate-700'
          }`}
        >
          {exceeded ? 'Time exceeded · ' : ''}
          {formatDuration(elapsed)}
          {attempt.timeLimitSeconds !== null &&
            ` / ${formatDuration(attempt.timeLimitSeconds)}`}
        </span>
      </div>

      <ol className="space-y-4">
        {take.questions.map((question, index) => (
          <li key={question.id} className="rounded-lg border border-slate-200 p-4">
            <p className="text-sm font-medium text-slate-900">
              {index + 1}. {question.prompt}
              <span className="ml-2 text-xs font-normal text-slate-400">
                {question.points} {question.points === 1 ? 'point' : 'points'}
              </span>
            </p>
            <div className="mt-3 space-y-1.5">
              {question.options.map((option) => (
                <label
                  key={option.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                    answers[question.id] === option.id
                      ? 'border-slate-900 bg-slate-50 text-slate-900'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name={question.id}
                    checked={answers[question.id] === option.id}
                    onChange={() => onSelect(question.id, option.id)}
                  />
                  <span>{option.text}</span>
                </label>
              ))}
            </div>
          </li>
        ))}
      </ol>

      <button
        type="button"
        disabled={busy}
        onClick={onSubmit}
        className="mt-5 w-full rounded-lg bg-slate-900 py-2.5 font-medium text-white hover:bg-slate-800 disabled:opacity-60"
      >
        {busy ? 'Submitting…' : 'Submit quiz'}
      </button>
    </div>
  );
}

/** Whole seconds elapsed since an ISO start time, ticking every second. */
function useElapsed(startedAtIso: string): number {
  const start = useRef(new Date(startedAtIso).getTime());
  const [elapsed, setElapsed] = useState(() =>
    Math.max(0, Math.round((Date.now() - start.current) / 1000)),
  );
  useEffect(() => {
    start.current = new Date(startedAtIso).getTime();
    const tick = () =>
      setElapsed(Math.max(0, Math.round((Date.now() - start.current) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startedAtIso]);
  return elapsed;
}
