import { useEffect, useState } from 'react';
import { api, type AttemptReview } from '../../lib/api';
import { ModalShell, formatDuration, percent } from './quizUi';

/** Presentational graded review: score summary + per-question breakdown. */
export function QuizReview({ review }: { review: AttemptReview }) {
  const pct = percent(review.score, review.maxPoints);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-4">
        <div>
          <p className="text-2xl font-semibold text-slate-900">
            {review.score} / {review.maxPoints}
            {pct !== null && (
              <span className="ml-2 text-base font-medium text-slate-500">({pct}%)</span>
            )}
          </p>
          <p className="mt-0.5 text-sm text-slate-500">
            Attempt {review.attemptNumber} · {review.totalQuestions} questions
          </p>
        </div>
        <div className="text-right text-sm">
          <p className="text-slate-600">Time: {formatDuration(review.timeTakenSeconds)}</p>
          {review.exceededTimeLimit && (
            <p className="font-medium text-red-600">Time limit exceeded</p>
          )}
        </div>
      </div>

      <ol className="mt-4 space-y-4">
        {review.questions.map((question, index) => (
          <li key={question.id} className="rounded-lg border border-slate-200 p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-medium text-slate-900">
                {index + 1}. {question.prompt}
              </p>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                  question.isCorrect
                    ? 'bg-green-100 text-green-700'
                    : 'bg-red-100 text-red-700'
                }`}
              >
                {question.isCorrect ? `+${question.points}` : `0 / ${question.points}`}
              </span>
            </div>

            <ul className="mt-3 space-y-1.5">
              {question.options.map((option) => {
                const isChosen = option.id === question.selectedOptionId;
                const isKey = option.id === question.correctOptionId;
                return (
                  <li
                    key={option.id}
                    className={`flex items-center justify-between rounded-md border px-3 py-2 text-sm ${
                      isKey
                        ? 'border-green-300 bg-green-50 text-green-900'
                        : isChosen
                          ? 'border-red-300 bg-red-50 text-red-900'
                          : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    <span>{option.text}</span>
                    <span className="ml-2 shrink-0 text-xs font-medium">
                      {isKey && 'Correct answer'}
                      {!isKey && isChosen && 'Your answer'}
                    </span>
                  </li>
                );
              })}
            </ul>

            {question.selectedOptionId === null && (
              <p className="mt-2 text-xs text-slate-500">You left this question unanswered.</p>
            )}
            {question.explanation && (
              <p className="mt-3 rounded-md bg-slate-50 p-3 text-sm text-slate-600">
                <span className="font-medium text-slate-700">Explanation: </span>
                {question.explanation}
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Fetches and shows one attempt's review in a modal (tutor or tutee). */
export function QuizReviewModal({
  token,
  quizId,
  attemptId,
  onClose,
}: {
  token: string;
  quizId: string;
  attemptId: string;
  onClose: () => void;
}) {
  const [review, setReview] = useState<AttemptReview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getQuizAttemptReview(token, quizId, attemptId)
      .then((data) => active && setReview(data))
      .catch(
        (reason) =>
          active &&
          setError(reason instanceof Error ? reason.message : 'Failed to load attempt'),
      );
    return () => {
      active = false;
    };
  }, [token, quizId, attemptId]);

  return (
    <ModalShell title="Attempt review" onClose={onClose} wide>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!review && !error && <p className="text-sm text-slate-500">Loading…</p>}
      {review && <QuizReview review={review} />}
    </ModalShell>
  );
}
