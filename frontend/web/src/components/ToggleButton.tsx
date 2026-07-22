import type { ReactNode } from 'react';

export function ToggleButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-md py-1.5 text-sm font-medium transition ${
        active ? 'bg-white shadow text-slate-900' : 'text-slate-500'
      }`}
    >
      {children}
    </button>
  );
}
