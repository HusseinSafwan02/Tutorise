import { useEffect, useState } from 'react';
import { api, type InviteRole, type Member, type Role } from '../lib/api';
import { ToggleButton } from '../components/ToggleButton';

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
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <h1 className="text-2xl font-semibold text-slate-900 text-center">
          You're in 🎉
        </h1>
        <p className="text-sm text-slate-500 mt-2 text-center">
          Signed in as{' '}
          <span className="font-medium text-slate-700 capitalize">{role}</span>.
        </p>

        {/* Admins manage the org: see members and invite tutors or tutees. */}
        {role === 'admin' && (
          <>
            <MembersList token={token} />
            <InvitePanel token={token} roles={['tutor', 'tutee']} />
          </>
        )}

        {/* Tutors can invite tutees to enroll with them. */}
        {role === 'tutor' && <InvitePanel token={token} roles={['tutee']} />}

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

function MembersList({ token }: { token: string }) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getMembers(token)
      .then((m) => active && setMembers(m))
      .catch((err) => active && setError(err instanceof Error ? err.message : 'Failed to load members'));
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="mt-6 rounded-xl border border-slate-200 p-4 text-left">
      <h2 className="text-sm font-semibold text-slate-900">Organisation members</h2>

      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      {!members && !error && (
        <p className="mt-2 text-xs text-slate-500">Loading…</p>
      )}

      {members && (
        <ul className="mt-3 space-y-2">
          {members.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-2">
              <span className="text-sm text-slate-700 truncate">{m.email}</span>
              <span className="text-xs font-medium text-slate-500 capitalize shrink-0 rounded-full bg-slate-100 px-2 py-0.5">
                {m.role}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function InvitePanel({ token, roles }: { token: string; roles: InviteRole[] }) {
  const [grantsRole, setGrantsRole] = useState<InviteRole>(roles[0]!);
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  async function generate() {
    setError(null);
    setLoading(true);
    try {
      const invite = await api.createInvite(token, grantsRole);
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
    <div className="mt-4 rounded-xl border border-slate-200 p-4 text-left">
      <h2 className="text-sm font-semibold text-slate-900">Invite someone</h2>
      <p className="text-xs text-slate-500 mt-1">
        Generate a one-time code and share it. They sign up with it.
      </p>

      {roles.length > 1 && (
        <div className="mt-3 grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
          {roles.map((r) => (
            <ToggleButton
              key={r}
              active={grantsRole === r}
              onClick={() => setGrantsRole(r)}
            >
              <span className="capitalize">{r}</span>
            </ToggleButton>
          ))}
        </div>
      )}

      <button
        onClick={generate}
        disabled={loading}
        className="mt-3 w-full bg-slate-100 text-slate-900 rounded-lg py-2 text-sm font-medium hover:bg-slate-200 disabled:opacity-60 transition"
      >
        {loading ? 'Generating…' : `Generate ${grantsRole} invite code`}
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
