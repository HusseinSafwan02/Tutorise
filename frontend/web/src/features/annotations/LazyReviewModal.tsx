import { lazy, Suspense } from 'react';

// pdf.js is heavy (~1MB), so load the review modal (and pdf.js with it) only
// when a submission is actually opened — keeps it out of the initial bundle.
const Modal = lazy(() =>
  import('./SubmissionReviewModal').then((m) => ({ default: m.SubmissionReviewModal })),
);

export function LazyReviewModal(props: {
  token: string;
  submissionId: string;
  onClose: () => void;
  onSaved?: () => void;
}) {
  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center">
          <div className="bg-white rounded-lg px-4 py-3 text-sm text-slate-600">Loading…</div>
        </div>
      }
    >
      <Modal {...props} />
    </Suspense>
  );
}
