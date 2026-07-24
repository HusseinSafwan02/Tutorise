import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type SyntheticEvent,
} from 'react';
import {
  api,
  type LessonCalendarEvent,
  type LessonDetail,
  type LessonInput,
  type EligibleLessonAssignment,
  type Role,
  type TuteeRef,
} from '../../lib/api';
import { Field, inputClass } from '../../components/Field';
import { LessonNotes } from './LessonNotes';
import { LessonAssignmentPanel } from './LessonAssignmentPanel';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function startOfMonth(month: Date) {
  return new Date(month.getFullYear(), month.getMonth(), 1);
}

function addMonths(month: Date, amount: number) {
  return new Date(month.getFullYear(), month.getMonth() + amount, 1);
}

function calendarDays(month: Date) {
  const first = startOfMonth(month);
  const start = new Date(first);
  start.setDate(first.getDate() - first.getDay());
  return Array.from({ length: 42 }, (_, index) => {
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    return day;
  });
}

function dayKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function timeValue(date: Date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString([], {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function sameDay(left: Date, right: Date) {
  return dayKey(left) === dayKey(right);
}

type Modal =
  | { name: 'none' }
  | { name: 'create'; date: Date }
  | { name: 'detail'; id: string };

export function LessonCalendar({
  token,
  role,
}: {
  token: string;
  role: Extract<Role, 'tutor' | 'tutee'>;
}) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [lessons, setLessons] = useState<LessonCalendarEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal>({ name: 'none' });

  const load = useCallback(() => {
    // Fetch the entire six-week grid, including the leading/trailing days
    // shown from adjacent months.
    const grid = calendarDays(month);
    const from = grid[0]!;
    const to = new Date(grid[grid.length - 1]!);
    to.setDate(to.getDate() + 1);
    setError(null);
    api
      .getLessons(token, from.toISOString(), to.toISOString())
      .then(setLessons)
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : 'Failed to load lessons'),
      );
  }, [month, token]);

  useEffect(() => {
    setLessons(null);
    load();
  }, [load]);

  const grouped = useMemo(() => {
    const result = new Map<string, LessonCalendarEvent[]>();
    for (const lesson of lessons ?? []) {
      const key = dayKey(new Date(lesson.startsAt));
      const list = result.get(key) ?? [];
      list.push(lesson);
      result.set(key, list);
    }
    return result;
  }, [lessons]);

  const days = useMemo(() => calendarDays(month), [month]);
  const today = new Date();

  function changed() {
    setModal({ name: 'none' });
    load();
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 text-left">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Lesson calendar</h2>
          <p className="text-sm text-slate-500">
            {month.toLocaleDateString([], { month: 'long', year: 'numeric' })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMonth(addMonths(month, -1))}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            aria-label="Previous month"
          >
            ←
          </button>
          <button
            type="button"
            onClick={() => setMonth(startOfMonth(new Date()))}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setMonth(addMonths(month, 1))}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            aria-label="Next month"
          >
            →
          </button>
          {role === 'tutor' && (
            <button
              type="button"
              onClick={() => setModal({ name: 'create', date: new Date() })}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
            >
              Schedule lesson
            </button>
          )}
        </div>
      </div>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {!lessons && !error && <p className="mt-3 text-sm text-slate-500">Loading…</p>}

      <div className="mt-4 overflow-x-auto">
        <div className="min-w-[700px]">
          <div className="grid grid-cols-7 border-b border-l border-slate-200">
            {WEEKDAYS.map((weekday) => (
              <div
                key={weekday}
                className="border-r border-slate-200 bg-slate-50 px-2 py-2 text-center text-xs font-medium text-slate-500"
              >
                {weekday}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 border-l border-slate-200">
            {days.map((day) => {
              const dayLessons = grouped.get(dayKey(day)) ?? [];
              const inMonth = day.getMonth() === month.getMonth();
              const isPastDay = dayKey(day) < dayKey(today);
              return (
                <div
                  key={day.toISOString()}
                  className={`min-h-28 border-r border-b border-slate-200 p-1.5 ${
                    inMonth ? 'bg-white' : 'bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    disabled={role !== 'tutor' || isPastDay}
                    onClick={() => setModal({ name: 'create', date: day })}
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                      sameDay(day, today)
                        ? 'bg-slate-900 text-white'
                        : inMonth
                          ? 'text-slate-700'
                          : 'text-slate-400'
                    }`}
                    aria-label={
                      role === 'tutor' && !isPastDay
                        ? `Schedule a lesson on ${day.toLocaleDateString()}`
                        : undefined
                    }
                  >
                    {day.getDate()}
                  </button>

                  <div className="mt-1 space-y-1">
                    {dayLessons.map((lesson) => (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => setModal({ name: 'detail', id: lesson.id })}
                        className={`block w-full rounded px-1.5 py-1 text-left text-[11px] leading-tight ${
                          lesson.status === 'completed'
                            ? 'bg-green-100 text-green-800 hover:bg-green-200'
                            : 'bg-blue-100 text-blue-800 hover:bg-blue-200'
                        }`}
                      >
                        <span className="font-semibold">{formatTime(lesson.startsAt)}</span>{' '}
                        <span>{lesson.title}</span>
                        <span className="mt-0.5 block truncate opacity-75">
                          {role === 'tutor'
                            ? participantLabel(lesson.participants)
                            : lesson.tutor.email}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {modal.name === 'create' && role === 'tutor' && (
        <LessonFormModal
          token={token}
          initialDate={modal.date}
          onClose={() => setModal({ name: 'none' })}
          onSaved={changed}
        />
      )}
      {modal.name === 'detail' && (
        <LessonDetailModal
          token={token}
          role={role}
          lessonId={modal.id}
          onClose={() => setModal({ name: 'none' })}
          onChanged={changed}
        />
      )}
    </section>
  );
}

function participantLabel(participants: LessonCalendarEvent['participants']) {
  if (participants.length === 0) return 'No participants';
  if (participants.length === 1) return participants[0]!.email;
  return `${participants.length} tutees`;
}

function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white shadow-xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3">
          <h2 className="font-semibold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-sm font-medium text-slate-500 hover:text-slate-900"
          >
            Close ✕
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

function LessonFormModal({
  token,
  initialDate,
  lesson,
  onClose,
  onSaved,
}: {
  token: string;
  initialDate: Date;
  lesson?: LessonDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  // Derive the initial start/end once; without a lesson, default to the next
  // whole hour today or 9am on a future day, running an hour long.
  const [lessonStart, lessonEnd] = useMemo(() => {
    if (lesson) return [new Date(lesson.startsAt), new Date(lesson.endsAt)];
    const start = new Date(initialDate);
    if (sameDay(start, new Date())) {
      start.setTime(Date.now());
      start.setMinutes(0, 0, 0);
      start.setHours(start.getHours() + 1);
    } else {
      start.setHours(9, 0, 0, 0);
    }
    return [start, new Date(start.getTime() + 60 * 60 * 1000)];
  }, [lesson, initialDate]);

  const [tutees, setTutees] = useState<TuteeRef[] | null>(null);
  const [title, setTitle] = useState(lesson?.title ?? '');
  const [description, setDescription] = useState(lesson?.description ?? '');
  const [date, setDate] = useState(dayKey(lessonStart));
  const [startTime, setStartTime] = useState(timeValue(lessonStart));
  const [endTime, setEndTime] = useState(timeValue(lessonEnd));
  const [selected, setSelected] = useState(
    () => new Set(lesson?.participants.map((participant) => participant.id) ?? []),
  );
  const [eligibleAssignments, setEligibleAssignments] = useState<
    EligibleLessonAssignment[] | null
  >(null);
  const [assignmentId, setAssignmentId] = useState<string | null>(
    lesson?.assignment?.id ?? null,
  );
  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getTutees(token)
      .then((rows) => active && setTutees(rows))
      .catch((reason) =>
        active &&
        setError(reason instanceof Error ? reason.message : 'Failed to load tutees'),
      );
    return () => {
      active = false;
    };
  }, [token]);

  const selectedKey = [...selected].sort().join(',');
  useEffect(() => {
    if (!selectedKey) {
      setEligibleAssignments([]);
      setAssignmentError(null);
      return;
    }
    let active = true;
    setEligibleAssignments(null);
    api
      .getEligibleLessonAssignments(token, selectedKey.split(','))
      .then((items) => {
        if (!active) return;
        setEligibleAssignments(items);
        setAssignmentError(null);
      })
      .catch((reason) => {
        if (!active) return;
        setEligibleAssignments([]);
        setAssignmentError(
          reason instanceof Error
            ? reason.message
            : 'Failed to load eligible assignments',
        );
      });
    return () => {
      active = false;
    };
  }, [selectedKey, token]);

  function toggleTutee(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function submit(event: SyntheticEvent) {
    event.preventDefault();
    setError(null);

    const startsAt = new Date(`${date}T${startTime}`);
    const endsAt = new Date(`${date}T${endTime}`);
    if (
      Number.isNaN(startsAt.getTime()) ||
      Number.isNaN(endsAt.getTime()) ||
      endsAt <= startsAt
    ) {
      return setError('End time must be after start time');
    }
    if (startsAt.getTime() <= Date.now()) {
      return setError('Lesson start time must be in the future');
    }
    if (selected.size === 0) return setError('Select at least one tutee');
    if (
      assignmentId &&
      !eligibleAssignments?.some((assignment) => assignment.id === assignmentId)
    ) {
      return setError(
        'The selected assignment is not assigned to every participant. Remove or replace it before saving.',
      );
    }

    const input: LessonInput = {
      title,
      description: description || undefined,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      tuteeIds: [...selected],
      assignmentId,
    };

    setSaving(true);
    try {
      if (lesson) await api.updateLesson(token, lesson.id, input);
      else await api.createLesson(token, input);
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Failed to save lesson');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell
      title={lesson ? 'Edit lesson' : 'Schedule lesson'}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Title">
          <input
            className={inputClass}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Algebra revision"
            required
          />
        </Field>

        <Field label="Description (optional)">
          <textarea
            className={inputClass}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
          />
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Date">
            <input
              className={inputClass}
              type="date"
              min={dayKey(new Date())}
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
            />
          </Field>
          <Field label="Starts">
            <input
              className={inputClass}
              type="time"
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
              required
            />
          </Field>
          <Field label="Ends">
            <input
              className={inputClass}
              type="time"
              value={endTime}
              onChange={(event) => setEndTime(event.target.value)}
              required
            />
          </Field>
        </div>

        <div>
          <span className="text-sm font-medium text-slate-700">Participants</span>
          <div className="mt-1 max-h-44 overflow-y-auto rounded-lg border border-slate-300 p-2">
            {!tutees && <p className="p-1 text-sm text-slate-500">Loading tutees…</p>}
            {tutees?.length === 0 && (
              <p className="p-1 text-sm text-slate-500">
                You have no enrolled tutees. Invite one first.
              </p>
            )}
            {tutees?.map((tutee) => (
              <label
                key={tutee.id}
                className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm text-slate-700 hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  checked={selected.has(tutee.id)}
                  onChange={() => toggleTutee(tutee.id)}
                />
                <span className="truncate">{tutee.email}</span>
              </label>
            ))}
          </div>
        </div>

        <Field label="Associated assignment (optional)">
          <select
            className={inputClass}
            value={assignmentId ?? ''}
            onChange={(event) => setAssignmentId(event.target.value || null)}
            disabled={selected.size === 0 || eligibleAssignments === null}
          >
            <option value="">
              {selected.size === 0
                ? 'Select participants first'
                : eligibleAssignments === null
                  ? 'Loading compatible assignments…'
                  : 'No associated assignment'}
            </option>
            {assignmentId &&
              eligibleAssignments &&
              !eligibleAssignments.some((item) => item.id === assignmentId) && (
                <option value={assignmentId}>
                  Current assignment — incompatible with participants
                </option>
              )}
            {eligibleAssignments?.map((assignment) => (
              <option key={assignment.id} value={assignment.id}>
                {assignment.title}
              </option>
            ))}
          </select>
        </Field>
        {assignmentError && (
          <p className="text-sm text-red-600">{assignmentError}</p>
        )}
        {assignmentId &&
          eligibleAssignments &&
          !eligibleAssignments.some((item) => item.id === assignmentId) && (
            <p className="text-sm text-amber-700">
              This assignment does not include every selected participant.
              Remove it or choose a compatible assignment.
            </p>
          )}

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-lg bg-slate-900 py-2.5 font-medium text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {saving ? 'Saving…' : lesson ? 'Save changes' : 'Schedule lesson'}
        </button>
      </form>
    </ModalShell>
  );
}

function LessonDetailModal({
  token,
  role,
  lessonId,
  onClose,
  onChanged,
}: {
  token: string;
  role: Extract<Role, 'tutor' | 'tutee'>;
  lessonId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [lesson, setLesson] = useState<LessonDetail | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const load = useCallback(() => {
    setError(null);
    api
      .getLesson(token, lessonId)
      .then(setLesson)
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : 'Failed to load lesson'),
      );
  }, [lessonId, token]);

  useEffect(() => {
    load();
  }, [load]);

  async function act(action: 'cancel' | 'complete') {
    if (
      action === 'cancel' &&
      !window.confirm('Cancel this lesson? It will disappear from every calendar.')
    ) {
      return;
    }
    setError(null);
    setWorking(true);
    try {
      if (action === 'cancel') await api.cancelLesson(token, lessonId);
      else await api.completeLesson(token, lessonId);
      onChanged();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : `Failed to ${action} lesson`);
    } finally {
      setWorking(false);
    }
  }

  if (editing && lesson) {
    return (
      <LessonFormModal
        token={token}
        initialDate={new Date(lesson.startsAt)}
        lesson={lesson}
        onClose={() => setEditing(false)}
        onSaved={onChanged}
      />
    );
  }

  const hasEnded = lesson ? Date.now() >= new Date(lesson.endsAt).getTime() : false;

  return (
    <ModalShell title="Lesson details" onClose={onClose}>
      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {!lesson && !error && <p className="text-sm text-slate-500">Loading…</p>}
      {lesson && (
        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">{lesson.title}</h3>
              <p className="mt-1 text-sm text-slate-600">
                {formatDateTime(lesson.startsAt)} – {formatDateTime(lesson.endsAt)}
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium capitalize ${
                lesson.status === 'completed'
                  ? 'bg-green-100 text-green-700'
                  : 'bg-blue-100 text-blue-700'
              }`}
            >
              {lesson.status}
            </span>
          </div>

          {lesson.description && (
            <p className="mt-4 whitespace-pre-wrap text-sm text-slate-700">
              {lesson.description}
            </p>
          )}

          <div className="mt-5">
            <h4 className="text-sm font-medium text-slate-900">Tutor</h4>
            <p className="mt-1 text-sm text-slate-600">{lesson.tutor.email}</p>
          </div>

          <div className="mt-4">
            <h4 className="text-sm font-medium text-slate-900">Participants</h4>
            <ul className="mt-1 space-y-1">
              {lesson.participants.map((participant) => (
                <li key={participant.id} className="text-sm text-slate-600">
                  {participant.email}
                </li>
              ))}
            </ul>
          </div>

          {lesson.assignment && (
            <LessonAssignmentPanel
              token={token}
              role={role}
              assignment={lesson.assignment}
              onChanged={load}
            />
          )}

          <LessonNotes
            token={token}
            role={role}
            lessonId={lesson.id}
            notes={lesson.notes}
            onChanged={load}
          />

          {role === 'tutor' && (
            <div className="mt-6 border-t border-slate-200 pt-4">
              {!lesson.canEdit && lesson.status === 'scheduled' && (
                <p className="mb-3 text-xs text-slate-500">
                  Lesson details are locked within two hours of the start time.
                  Cancellation remains available.
                </p>
              )}
              {!hasEnded && lesson.status === 'scheduled' && (
                <p className="mb-3 text-xs text-slate-500">
                  The lesson can be marked completed after it ends.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {lesson.canEdit && (
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    disabled={working}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Edit lesson
                  </button>
                )}
                {lesson.status === 'scheduled' && (
                  <button
                    type="button"
                    onClick={() => act('complete')}
                    disabled={working || !hasEnded}
                    className="rounded-lg bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-600 disabled:opacity-40"
                  >
                    Mark completed
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => act('cancel')}
                  disabled={working}
                  className="rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                >
                  Cancel lesson
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </ModalShell>
  );
}
