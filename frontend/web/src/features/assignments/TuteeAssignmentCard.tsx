import { useRef, useState } from 'react';
import { api, openFile, type TuteeAssignment } from '../../lib/api';
import { StatusBadge } from '../../components/StatusBadge';
import { LazyReviewModal } from '../annotations/LazyReviewModal';

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString() : '—');

/**
 * A single assignment from a tutee's perspective: download the question,
 * submit (once), and see the grade + feedback. `showTutor` adds a label for
 * who assigned it (used in the flat list, hidden in the per-tutor view).
 */
export function TuteeAssignmentCard({
  token,
  assignment,
  onChanged,
  showTutor = true,
}: {
  token: string;
  assignment: TuteeAssignment;
  onChanged: () => void;
  showTutor?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);

  async function downloadQuestion() {
    try {
      openFile(await api.getQuestionFile(token, assignment.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed');
    }
  }

  async function submit() {
    const file = fileRef.current?.files?.[0];
    if (!file) return setError('Choose your completed PDF first');
    setError(null);
    setLoading(true);
    try {
      await api.submitAssignment(token, assignment.id, file);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Submit failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <li className="rounded-lg border border-slate-200 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-900 truncate">{assignment.title}</p>
          <p className="text-xs text-slate-500">Due {fmtDate(assignment.dueAt)}</p>
        </div>
        <StatusBadge status={assignment.status} />
      </div>

      {showTutor && (
        <p className="mt-1 text-xs text-slate-400">Assigned by {assignment.tutorEmail}</p>
      )}

      {assignment.instructions && (
        <p className="mt-2 text-sm text-slate-600">{assignment.instructions}</p>
      )}

      <button
        onClick={downloadQuestion}
        className="mt-2 text-sm font-medium text-slate-900 hover:underline"
      >
        Download question PDF
      </button>

      {assignment.status === 'assigned' && (
        <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf"
            className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-slate-200"
          />
          <button
            onClick={submit}
            disabled={loading}
            className="shrink-0 bg-slate-900 text-white rounded-lg px-4 py-2 text-sm font-medium hover:bg-slate-800 disabled:opacity-60 transition"
          >
            {loading ? 'Uploading…' : 'Submit'}
          </button>
        </div>
      )}

      {assignment.status === 'submitted' && (
        <p className="mt-3 text-sm text-amber-700">Submitted — awaiting marking.</p>
      )}

      {assignment.status === 'marked' && (
        <div className="mt-3 rounded-lg bg-green-50 border border-green-100 p-3">
          <p className="text-sm font-medium text-green-800">Grade: {assignment.grade}</p>
          {assignment.feedback && (
            <p className="mt-1 text-sm text-green-700">{assignment.feedback}</p>
          )}
          {assignment.submissionId && (
            <button
              onClick={() => setReviewOpen(true)}
              className="mt-2 text-sm font-medium text-green-800 hover:underline"
            >
              View marked worksheet
            </button>
          )}
        </div>
      )}

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      {reviewOpen && assignment.submissionId && (
        <LazyReviewModal
          token={token}
          submissionId={assignment.submissionId}
          onClose={() => setReviewOpen(false)}
        />
      )}
    </li>
  );
}
