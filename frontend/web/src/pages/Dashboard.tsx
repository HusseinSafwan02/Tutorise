import { useState } from 'react';
import { api, type Role } from '../lib/api';

export function Dashboard({
  token,
  role,
  onLogout,
}: {
  token: string;
  role: Role;
  onLogout: () => void;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center">
        <h1 className="text-2xl font-semibold text-slate-900">You're in 🎉</h1>
        <p className="text-sm text-slate-500 mt-2">
          Signed in as{' '}
          <span className="font-medium text-slate-700 capitalize">{role}</span>.
        </p>

        {role === 'owner' && <InvitePanel token={token} />}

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

function InvitePanel({ token }: { token: string }) {
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  async function generate() {
    setError(null);
    setLoading(true);
    try {
      const invite = await api.createInvite(token);
      setCode(invite.code);
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  async function copy() {
    if (!code) return;
    await navigator.clipboard.writeText(code);
    setCopied(true);
  }

  return (
    <div className="mt-6 rounded-xl border border-slate-200 p-4 text-left">
      <h2 className="text-sm font-semibold text-slate-900">Invite a member</h2>
      <p className="text-xs text-slate-500 mt-1">
        Generate a one-time code and share it. New members sign up with it.
      </p>

      <button
        onClick={generate}
        disabled={loading}
        className="mt-3 w-full bg-slate-100 text-slate-900 rounded-lg py-2 text-sm font-medium hover:bg-slate-200 disabled:opacity-60 transition"
      >
        {loading ? 'Generating…' : 'Generate invite code'}
      </button>

      {code && (
        <div className="mt-3 flex items-center gap-2">
          <code className="flex-1 text-xs bg-slate-100 rounded-lg px-3 py-2 break-all text-slate-700">
            {code}
          </code>
          <button
            onClick={copy}
            className="text-xs font-medium text-slate-900 hover:underline shrink-0"
          >
            {copied ? 'Copied!' : 'Copy'}
          </button>
        </div>
      )}

      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}
