import { lazy, Suspense } from 'react';

const Viewer = lazy(() =>
  import('./ReadOnlyPdfModal').then((module) => ({
    default: module.ReadOnlyPdfModal,
  })),
);

export function LazyPdfViewer(props: {
  fileUrl: string;
  fileName: string;
  onClose: () => void;
}) {
  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60">
          <div className="rounded-lg bg-white px-4 py-3 text-sm text-slate-600">
            Loading…
          </div>
        </div>
      }
    >
      <Viewer {...props} />
    </Suspense>
  );
}
