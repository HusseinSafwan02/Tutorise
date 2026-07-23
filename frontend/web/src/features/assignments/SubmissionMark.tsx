import { useState } from 'react';
import { api, openFile, type SubmissionStatus } from '../../lib/api';
import { LazyReviewModal } from '../annotations/LazyReviewModal';

/**
 * Tutor controls for a submission: download the raw PDF, or open the review
 * modal to annotate and record a grade + feedback.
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
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    try {
      openFile(await api.getSubmissionFile(token, submissionId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed');
    }
  }

  return (
    <div>
      <div className="flex items-center gap-3">
        <button onClick={download} className="text-xs font-medium text-slate-900 hover:underline">
          Download submission
        </button>
        <button
          onClick={() => setOpen(true)}
          className="text-xs font-medium text-slate-900 hover:underline"
        >
          {status === 'marked' ? 'Review & update mark' : 'Review & mark'}
        </button>
      </div>

      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}

      {open && (
        <LazyReviewModal
          token={token}
          submissionId={submissionId}
          onClose={() => setOpen(false)}
          onSaved={onMarked}
        />
      )}
    </div>
  );
}
