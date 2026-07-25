import type { ReactNode } from 'react';

/** Centered overlay dialog, matching the lessons modal shell. */
export function ModalShell({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
      <div
        className={`max-h-[92vh] w-full overflow-y-auto rounded-xl bg-white shadow-xl ${
          wide ? 'max-w-3xl' : 'max-w-xl'
        }`}
      >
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

export function QuizStatusBadge({ status }: { status: 'draft' | 'published' }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium capitalize ${
        status === 'published'
          ? 'bg-green-100 text-green-700'
          : 'bg-slate-200 text-slate-600'
      }`}
    >
      {status}
    </span>
  );
}

export function formatDate(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString() : 'No due date';
}

export function formatDateTime(iso: string | null): string {
  return iso
    ? new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
    : '—';
}

/** "1m 05s" / "45s" from a whole number of seconds. */
export function formatDuration(seconds: number | null): string {
  if (seconds === null) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function percent(score: number | null, maxPoints: number | null): number | null {
  if (score === null || !maxPoints) return null;
  return Math.round((score / maxPoints) * 100);
}
