import type { SubmissionStatus } from '../lib/api';

const STYLES: Record<SubmissionStatus, string> = {
  assigned: 'bg-slate-100 text-slate-600',
  submitted: 'bg-amber-100 text-amber-700',
  marked: 'bg-green-100 text-green-700',
};

export function StatusBadge({ status }: { status: SubmissionStatus }) {
  return (
    <span
      className={`text-xs font-medium rounded-full px-2 py-0.5 capitalize shrink-0 ${STYLES[status]}`}
    >
      {status}
    </span>
  );
}
