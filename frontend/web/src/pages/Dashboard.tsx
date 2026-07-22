export function Dashboard({
  token,
  onLogout,
}: {
  token: string;
  onLogout: () => void;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center">
        <h1 className="text-2xl font-semibold text-slate-900">You're in 🎉</h1>
        <p className="text-sm text-slate-500 mt-2">
          Authenticated. Your token is stored in localStorage.
        </p>
        <code className="block mt-4 text-xs bg-slate-100 rounded-lg p-3 break-all text-slate-600">
          {token.slice(0, 40)}…
        </code>
        <button
          onClick={onLogout}
          className="mt-6 w-full bg-slate-900 text-white rounded-lg py-2.5 font-medium hover:bg-slate-800 transition"
        >
          Log out
        </button>
      </div>
    </div>
  );
}
