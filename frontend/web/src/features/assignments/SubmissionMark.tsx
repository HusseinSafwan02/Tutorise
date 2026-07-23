import { useState, type SyntheticEvent } from 'react';
import { api, openFile, type SubmissionStatus } from '../../lib/api';
import { inputClass } from '../../components/Field';

/**
 * Inline controls for a tutor to download a tutee's submission and record a
 * grade + feedback. Shared by the assignment-centric and tutee-centric views.
 */
export function SubmissionMark({
  token,
  submissionId,
  status,
  onMarked,
}: {
  token: string;
  submissionId: string;
  status: SubmissionStatus;
  onMarked: () => void;
}) {
  const [grade, setGrade] = useState('');
  const [feedback, setFeedback] = useState('');
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function download() {
    try {
      openFile(await api.getSubmissionFile(token, submissionId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed');
    }
  }

  async function save(e: SyntheticEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.markSubmission(token, submissionId, grade, feedback || undefined);
      setOpen(false);
      onMarked();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save mark');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="flex items-center gap-3">
        <button onClick={download} className="text-xs font-medium text-slate-900 hover:underline">
          Download submission
        </button>
        <button
          onClick={() => setOpen((o) => !o)}
          className="text-xs font-medium text-slate-900 hover:underline"
        >
          {status === 'marked' ? 'Update mark' : 'Mark'}
        </button>
      </div>

      {open && (
        <form onSubmit={save} className="mt-3 space-y-2">
          <input
            className={inputClass}
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            placeholder="Grade (e.g. A-, 82%)"
            required
          />
          <textarea
            className={inputClass}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            rows={2}
            placeholder="Feedback (optional)"
          />
          {error && <p className="text-xs text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="bg-slate-900 text-white rounded-lg px-3 py-1.5 text-sm font-medium hover:bg-slate-800 disabled:opacity-60 transition"
          >
            {loading ? 'Saving…' : 'Save mark'}
          </button>
        </form>
      )}

      {!open && error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}
