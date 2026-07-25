import { useEffect, useState, type SyntheticEvent } from 'react';
import {
  api,
  type OptionInput,
  type QuestionInput,
  type QuizInput,
  type QuizQuestionAdmin,
  type TutorQuizDetail,
  type TuteeRef,
} from '../../lib/api';
import { Field, inputClass } from '../../components/Field';
import {
  ModalShell,
  QuizStatusBadge,
  formatDate,
  formatDateTime,
  formatDuration,
  percent,
} from './quizUi';
import { QuizReviewModal } from './QuizReview';

export function QuizBuilder({
  token,
  quizId,
  onClose,
  onSaved,
}: {
  token: string;
  quizId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [detail, setDetail] = useState<TutorQuizDetail | null>(null);
  const [tutees, setTutees] = useState<TuteeRef[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getTutees(token)
      .then((rows) => active && setTutees(rows))
      .catch((reason) =>
        active && setError(reason instanceof Error ? reason.message : 'Failed to load tutees'),
      );
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (!quizId) return;
    let active = true;
    api
      .getQuiz(token, quizId)
      .then((data) => active && setDetail(data))
      .catch((reason) =>
        active && setError(reason instanceof Error ? reason.message : 'Failed to load quiz'),
      );
    return () => {
      active = false;
    };
  }, [token, quizId]);

  // Any successful mutation returns the fresh detail and refreshes the list.
  function applied(next: TutorQuizDetail) {
    setDetail(next);
    onSaved();
  }

  const title = detail ? 'Edit quiz' : 'New quiz';
  const loading = quizId && !detail;

  return (
    <ModalShell title={title} onClose={onClose} wide>
      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {loading && <p className="text-sm text-slate-500">Loading…</p>}

      {!loading && (
        <div className="space-y-6">
          <SettingsForm
            token={token}
            detail={detail}
            tutees={tutees}
            onError={setError}
            onApplied={applied}
            onDeleted={() => {
              onSaved();
              onClose();
            }}
          />

          {detail && (
            <>
              <QuestionsSection
                token={token}
                detail={detail}
                onError={setError}
                onApplied={applied}
              />
              <PublishBar token={token} detail={detail} onError={setError} onApplied={applied} />
              <ResultsPanel token={token} detail={detail} />
            </>
          )}
        </div>
      )}
    </ModalShell>
  );
}

// --- Settings ---------------------------------------------------------------

function SettingsForm({
  token,
  detail,
  tutees,
  onError,
  onApplied,
  onDeleted,
}: {
  token: string;
  detail: TutorQuizDetail | null;
  tutees: TuteeRef[] | null;
  onError: (message: string | null) => void;
  onApplied: (next: TutorQuizDetail) => void;
  onDeleted: () => void;
}) {
  const [title, setTitle] = useState(detail?.title ?? '');
  const [instructions, setInstructions] = useState(detail?.instructions ?? '');
  const [maxAttempts, setMaxAttempts] = useState(detail?.maxAttempts ?? 1);
  const [timed, setTimed] = useState(detail?.timeLimitSeconds != null);
  const [minutes, setMinutes] = useState(
    detail?.timeLimitSeconds ? Math.round(detail.timeLimitSeconds / 60) : 20,
  );
  const [dueAt, setDueAt] = useState(detail?.dueAt ? detail.dueAt.slice(0, 10) : '');
  const [selected, setSelected] = useState(
    () => new Set(detail?.targets.map((target) => target.id) ?? []),
  );
  const [saving, setSaving] = useState(false);

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function save(event: SyntheticEvent) {
    event.preventDefault();
    onError(null);
    if (!title.trim()) return onError('Title is required');
    if (timed && (!Number.isFinite(minutes) || minutes <= 0)) {
      return onError('Enter a positive time limit');
    }

    const input: QuizInput = {
      title: title.trim(),
      instructions: instructions.trim() || null,
      maxAttempts,
      timeLimitSeconds: timed ? Math.round(minutes * 60) : null,
      dueAt: dueAt || null,
      tuteeIds: [...selected],
    };

    setSaving(true);
    try {
      const next = detail
        ? await api.updateQuiz(token, detail.id, input)
        : await api.createQuiz(token, input);
      onApplied(next);
    } catch (reason) {
      onError(reason instanceof Error ? reason.message : 'Failed to save quiz');
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!detail) return;
    if (!window.confirm(`Delete "${detail.title}"? This cannot be undone.`)) return;
    onError(null);
    try {
      await api.deleteQuiz(token, detail.id);
      onDeleted();
    } catch (reason) {
      onError(reason instanceof Error ? reason.message : 'Failed to delete quiz');
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex items-center gap-3">
        <h3 className="text-sm font-semibold text-slate-900">Settings</h3>
        {detail && <QuizStatusBadge status={detail.status} />}
      </div>

      <Field label="Title">
        <input
          className={inputClass}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Elasticity of demand"
          required
        />
      </Field>

      <Field label="Instructions (optional)">
        <textarea
          className={inputClass}
          value={instructions}
          onChange={(event) => setInstructions(event.target.value)}
          rows={2}
        />
      </Field>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Attempts allowed">
          <input
            className={inputClass}
            type="number"
            min={1}
            max={10}
            value={maxAttempts}
            onChange={(event) => setMaxAttempts(Number(event.target.value))}
          />
        </Field>
        <Field label="Due date (optional)">
          <input
            className={inputClass}
            type="date"
            value={dueAt}
            onChange={(event) => setDueAt(event.target.value)}
          />
        </Field>
        <Field label="Time limit">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={timed}
              onChange={(event) => setTimed(event.target.checked)}
            />
            <input
              className={`${inputClass} disabled:opacity-50`}
              type="number"
              min={1}
              value={minutes}
              disabled={!timed}
              onChange={(event) => setMinutes(Number(event.target.value))}
            />
            <span className="text-sm text-slate-500">min</span>
          </div>
        </Field>
      </div>

      <div>
        <span className="text-sm font-medium text-slate-700">Assigned tutees</span>
        <div className="mt-1 max-h-40 overflow-y-auto rounded-lg border border-slate-300 p-2">
          {!tutees && <p className="p-1 text-sm text-slate-500">Loading tutees…</p>}
          {tutees?.length === 0 && (
            <p className="p-1 text-sm text-slate-500">You have no enrolled tutees yet.</p>
          )}
          {tutees?.map((tutee) => (
            <label
              key={tutee.id}
              className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm text-slate-700 hover:bg-slate-50"
            >
              <input
                type="checkbox"
                checked={selected.has(tutee.id)}
                onChange={() => toggle(tutee.id)}
              />
              <span className="truncate">{tutee.email}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {saving ? 'Saving…' : detail ? 'Save settings' : 'Create quiz'}
        </button>
        {detail && !detail.locked && (
          <button
            type="button"
            onClick={remove}
            className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
          >
            Delete quiz
          </button>
        )}
      </div>
    </form>
  );
}

// --- Questions --------------------------------------------------------------

function QuestionsSection({
  token,
  detail,
  onError,
  onApplied,
}: {
  token: string;
  detail: TutorQuizDetail;
  onError: (message: string | null) => void;
  onApplied: (next: TutorQuizDetail) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  async function run(action: () => Promise<TutorQuizDetail>) {
    onError(null);
    try {
      onApplied(await action());
      setAdding(false);
      setEditingId(null);
    } catch (reason) {
      onError(reason instanceof Error ? reason.message : 'Failed to save question');
    }
  }

  return (
    <div className="border-t border-slate-200 pt-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900">
          Questions ({detail.questions.length})
        </h3>
        {!detail.locked && !adding && (
          <button
            type="button"
            onClick={() => {
              setAdding(true);
              setEditingId(null);
            }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Add question
          </button>
        )}
      </div>

      {detail.locked && (
        <p className="mt-2 text-xs text-slate-500">
          Questions are locked because a tutee has started an attempt. You can still edit
          settings and assign more tutees.
        </p>
      )}

      <ol className="mt-3 space-y-3">
        {detail.questions.map((question, index) =>
          editingId === question.id ? (
            <li key={question.id}>
              <QuestionForm
                initial={question}
                onCancel={() => setEditingId(null)}
                onSave={(input) =>
                  run(() => api.updateQuizQuestion(token, detail.id, question.id, input))
                }
              />
            </li>
          ) : (
            <QuestionCard
              key={question.id}
              index={index}
              question={question}
              locked={detail.locked}
              onEdit={() => {
                setEditingId(question.id);
                setAdding(false);
              }}
              onDelete={() =>
                window.confirm('Delete this question?') &&
                run(() => api.deleteQuizQuestion(token, detail.id, question.id))
              }
            />
          ),
        )}
      </ol>

      {adding && (
        <div className="mt-3">
          <QuestionForm
            onCancel={() => setAdding(false)}
            onSave={(input) => run(() => api.addQuizQuestion(token, detail.id, input))}
          />
        </div>
      )}
    </div>
  );
}

function QuestionCard({
  index,
  question,
  locked,
  onEdit,
  onDelete,
}: {
  index: number;
  question: QuizQuestionAdmin;
  locked: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <li className="rounded-lg border border-slate-200 p-3">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-900">
          {index + 1}. {question.prompt}
          <span className="ml-2 text-xs font-normal text-slate-400">
            {question.points} {question.points === 1 ? 'pt' : 'pts'}
          </span>
        </p>
        {!locked && (
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={onEdit}
              className="text-xs font-medium text-slate-700 hover:underline"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="text-xs font-medium text-red-700 hover:underline"
            >
              Delete
            </button>
          </div>
        )}
      </div>
      <ul className="mt-2 space-y-1">
        {question.options.map((option) => (
          <li
            key={option.id}
            className={`rounded px-2 py-1 text-sm ${
              option.isCorrect ? 'bg-green-50 text-green-800' : 'text-slate-600'
            }`}
          >
            {option.isCorrect ? '✓ ' : '• '}
            {option.text}
          </li>
        ))}
      </ul>
      {question.explanation && (
        <p className="mt-2 text-xs text-slate-500">Explanation: {question.explanation}</p>
      )}
    </li>
  );
}

function QuestionForm({
  initial,
  onCancel,
  onSave,
}: {
  initial?: QuizQuestionAdmin;
  onCancel: () => void;
  onSave: (input: QuestionInput) => void;
}) {
  const [prompt, setPrompt] = useState(initial?.prompt ?? '');
  const [explanation, setExplanation] = useState(initial?.explanation ?? '');
  const [points, setPoints] = useState(initial?.points ?? 1);
  const [options, setOptions] = useState<OptionInput[]>(
    initial
      ? initial.options.map((option) => ({ text: option.text, isCorrect: option.isCorrect }))
      : [
          { text: '', isCorrect: true },
          { text: '', isCorrect: false },
        ],
  );
  const [localError, setLocalError] = useState<string | null>(null);

  function setOption(index: number, text: string) {
    setOptions((current) =>
      current.map((option, i) => (i === index ? { ...option, text } : option)),
    );
  }

  function setCorrect(index: number) {
    setOptions((current) =>
      current.map((option, i) => ({ ...option, isCorrect: i === index })),
    );
  }

  function addOption() {
    if (options.length >= 6) return;
    setOptions((current) => [...current, { text: '', isCorrect: false }]);
  }

  function removeOption(index: number) {
    if (options.length <= 2) return;
    setOptions((current) => {
      const next = current.filter((_, i) => i !== index);
      // Keep exactly one correct option if we removed the marked one.
      if (!next.some((option) => option.isCorrect) && next[0]) next[0].isCorrect = true;
      return [...next];
    });
  }

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    setLocalError(null);
    if (!prompt.trim()) return setLocalError('Enter a question prompt');
    if (options.some((option) => !option.text.trim())) {
      return setLocalError('Every option needs text');
    }
    if (options.filter((option) => option.isCorrect).length !== 1) {
      return setLocalError('Mark exactly one option as correct');
    }
    onSave({
      prompt: prompt.trim(),
      explanation: explanation.trim() || null,
      points,
      options: options.map((option) => ({ text: option.text.trim(), isCorrect: option.isCorrect })),
    });
  }

  return (
    <form onSubmit={submit} className="rounded-lg border border-slate-300 bg-slate-50 p-3">
      <Field label="Question">
        <textarea
          className={inputClass}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          rows={2}
          required
        />
      </Field>

      <div className="mt-2">
        <span className="text-sm font-medium text-slate-700">
          Options (select the correct one)
        </span>
        <div className="mt-1 space-y-2">
          {options.map((option, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                type="radio"
                name="correct-option"
                checked={option.isCorrect}
                onChange={() => setCorrect(index)}
                aria-label={`Mark option ${index + 1} correct`}
              />
              <input
                className={inputClass}
                value={option.text}
                onChange={(event) => setOption(index, event.target.value)}
                placeholder={`Option ${index + 1}`}
              />
              <button
                type="button"
                onClick={() => removeOption(index)}
                disabled={options.length <= 2}
                className="text-xs text-slate-400 hover:text-red-600 disabled:opacity-40"
                aria-label="Remove option"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        {options.length < 6 && (
          <button
            type="button"
            onClick={addOption}
            className="mt-2 text-xs font-medium text-slate-700 hover:underline"
          >
            + Add option
          </button>
        )}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Points">
          <input
            className={inputClass}
            type="number"
            min={1}
            value={points}
            onChange={(event) => setPoints(Number(event.target.value))}
          />
        </Field>
      </div>

      <Field label="Explanation (optional, shown on review)">
        <textarea
          className={inputClass}
          value={explanation}
          onChange={(event) => setExplanation(event.target.value)}
          rows={2}
        />
      </Field>

      {localError && <p className="mt-2 text-sm text-red-600">{localError}</p>}

      <div className="mt-3 flex gap-2">
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Save question
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

// --- Publish + results ------------------------------------------------------

function PublishBar({
  token,
  detail,
  onError,
  onApplied,
}: {
  token: string;
  detail: TutorQuizDetail;
  onError: (message: string | null) => void;
  onApplied: (next: TutorQuizDetail) => void;
}) {
  const [publishing, setPublishing] = useState(false);
  if (detail.status === 'published') return null;

  async function publish() {
    onError(null);
    setPublishing(true);
    try {
      onApplied(await api.publishQuiz(token, detail.id));
    } catch (reason) {
      onError(reason instanceof Error ? reason.message : 'Failed to publish quiz');
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
      <p className="text-sm text-slate-600">
        This quiz is a draft — publish it to make it visible to assigned tutees.
      </p>
      <button
        type="button"
        onClick={publish}
        disabled={publishing}
        className="shrink-0 rounded-lg bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-600 disabled:opacity-60"
      >
        {publishing ? 'Publishing…' : 'Publish'}
      </button>
    </div>
  );
}

function ResultsPanel({ token, detail }: { token: string; detail: TutorQuizDetail }) {
  const [reviewing, setReviewing] = useState<string | null>(null);
  const anyAttempts = detail.attemptsByTutee.some((row) => row.attempts.length > 0);

  return (
    <div className="border-t border-slate-200 pt-5">
      <h3 className="text-sm font-semibold text-slate-900">Results</h3>
      {!anyAttempts && (
        <p className="mt-2 text-sm text-slate-500">No attempts yet.</p>
      )}

      <div className="mt-3 space-y-4">
        {detail.attemptsByTutee.map((row) => (
          <div key={row.tutee.id}>
            <p className="text-sm font-medium text-slate-700">{row.tutee.email}</p>
            <ul className="mt-1 flex flex-wrap gap-2">
              {row.attempts.map((attempt) => {
                const pct = percent(attempt.score, attempt.maxPoints);
                const inProgress = attempt.submittedAt === null;
                return (
                  <li key={attempt.id}>
                    <button
                      type="button"
                      disabled={inProgress}
                      onClick={() => setReviewing(attempt.id)}
                      className={`rounded-lg border px-3 py-1.5 text-left text-xs ${
                        inProgress
                          ? 'border-slate-200 text-slate-400'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="font-medium">#{attempt.attemptNumber}</span>{' '}
                      {inProgress ? (
                        'In progress'
                      ) : (
                        <>
                          {attempt.score}/{attempt.maxPoints}
                          {pct !== null && ` (${pct}%)`} ·{' '}
                          {formatDuration(attempt.timeTakenSeconds)}
                          {attempt.exceededTimeLimit && (
                            <span className="text-red-600"> · over</span>
                          )}
                          <span className="block text-slate-400">
                            {formatDateTime(attempt.submittedAt)}
                          </span>
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <p className="mt-4 text-xs text-slate-400">
        Due {formatDate(detail.dueAt)} · {detail.targets.length} assigned
      </p>

      {reviewing && (
        <QuizReviewModal
          token={token}
          quizId={detail.id}
          attemptId={reviewing}
          onClose={() => setReviewing(null)}
        />
      )}
    </div>
  );
}
