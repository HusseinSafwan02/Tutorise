import { useRef, useState } from 'react';
import {
  api,
  openFile,
  type LessonAssignment,
  type Role,
} from '../../lib/api';
import { StatusBadge } from '../../components/StatusBadge';
import { SubmissionMark } from '../assignments/SubmissionMark';
import { LazyReviewModal } from '../annotations/LazyReviewModal';

const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString() : 'No due date';

export function LessonAssignmentPanel({
  token,
  role,
  assignment,
  onChanged,
}: {
  token: string;
  role: Extract<Role, 'tutor' | 'tutee'>;
  assignment: LessonAssignment;
  onChanged: () => void;
}) {
  const [error, setError] = useState<string | null>(null);

  async function downloadQuestion() {
    setError(null);
    try {
      openFile(await api.getQuestionFile(token, assignment.id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Download failed');
    }
  }

  return (
    <div className="mt-5 border-t border-slate-200 pt-4">
      <h4 className="text-sm font-medium text-slate-900">Associated assignment</h4>
      <div className="mt-2 rounded-lg border border-slate-200 p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-slate-900">{assignment.title}</p>
            <p className="text-xs text-slate-500">Due: {formatDate(assignment.dueAt)}</p>
          </div>
          <button
            type="button"
            onClick={downloadQuestion}
            className="text-xs font-medium text-slate-700 hover:underline"
          >
            Download question PDF
          </button>
        </div>
        {assignment.instructions && (
          <p className="mt-2 text-sm text-slate-600">{assignment.instructions}</p>
        )}

        {role === 'tutor' ? (
          <TutorParticipantStatuses
            token={token}
            participants={assignment.participants}
            onChanged={onChanged}
          />
        ) : (
          <TuteeAssignmentActions
            token={token}
            assignmentId={assignment.id}
            participant={assignment.participants[0]}
            onChanged={onChanged}
          />
        )}
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}

function TutorParticipantStatuses({
  token,
  participants,
  onChanged,
}: {
  token: string;
  participants: LessonAssignment['participants'];
  onChanged: () => void;
}) {
  return (
    <ul className="mt-3 space-y-2">
      {participants.map((participant) => (
        <li
          key={participant.tuteeId}
          className="rounded-md bg-slate-50 px-3 py-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm text-slate-700">{participant.email}</span>
            <div className="flex shrink-0 items-center gap-2">
              {participant.grade && (
                <span className="text-xs font-medium text-slate-500">
                  {participant.grade}
                </span>
              )}
              <StatusBadge status={participant.status} />
            </div>
          </div>
          {participant.submissionId && (
            <div className="mt-2">
              <SubmissionMark
                token={token}
                submissionId={participant.submissionId}
                status={participant.status}
                onMarked={onChanged}
              />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function TuteeAssignmentActions({
  token,
  assignmentId,
  participant,
  onChanged,
}: {
  token: string;
  assignmentId: string;
  participant: LessonAssignment['participants'][number] | undefined;
  onChanged: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);

  if (!participant) {
    return <p className="mt-3 text-sm text-red-600">Assignment status is unavailable.</p>;
  }

  async function submit() {
    const file = fileRef.current?.files?.[0];
    if (!file) return setError('Choose your completed PDF first');
    setError(null);
    setUploading(true);
    try {
      await api.submitAssignment(token, assignmentId, file);
      onChanged();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Submission failed');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="mt-3">
      <div className="flex items-center gap-2">
        <StatusBadge status={participant.status} />
        {participant.grade && (
          <span className="text-sm font-medium text-green-700">
            Grade: {participant.grade}
          </span>
        )}
      </div>

      {participant.status === 'assigned' && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf"
            className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-slate-200"
          />
          <button
            type="button"
            onClick={submit}
            disabled={uploading}
            className="shrink-0 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {uploading ? 'Uploading…' : 'Submit assignment'}
          </button>
        </div>
      )}

      {participant.status === 'submitted' && (
        <p className="mt-2 text-sm text-amber-700">Submitted — awaiting marking.</p>
      )}

      {participant.status === 'marked' && participant.submissionId && (
        <button
          type="button"
          onClick={() => setReviewOpen(true)}
          className="mt-2 text-sm font-medium text-green-700 hover:underline"
        >
          View marked worksheet
        </button>
      )}

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {reviewOpen && participant.submissionId && (
        <LazyReviewModal
          token={token}
          submissionId={participant.submissionId}
          onClose={() => setReviewOpen(false)}
        />
      )}
    </div>
  );
}
