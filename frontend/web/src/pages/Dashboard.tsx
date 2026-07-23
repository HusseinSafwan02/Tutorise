import { useEffect, useState } from 'react';
import { api, type InviteRole, type Member, type Role } from '../lib/api';
import { ToggleButton } from '../components/ToggleButton';
import { TutorAssignments } from '../features/assignments/TutorAssignments';
import { TuteeAssignments } from '../features/assignments/TuteeAssignments';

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
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
          <span className="font-semibold text-slate-900">Tutorise</span>
          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-500">
              Signed in as{' '}
              <span className="capitalize font-medium text-slate-700">{role}</span>
            </span>
            <button
              onClick={onLogout}
              className="text-sm font-medium text-slate-600 hover:text-slate-900 hover:underline"
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6">
        {role === 'admin' && (
          <>
            <MembersList token={token} />
            <InvitePanel token={token} roles={['tutor', 'tutee']} />
          </>
        )}

        {role === 'tutor' && (
          <>
            <TutorAssignments token={token} />
            <InvitePanel token={token} roles={['tutee']} />
          </>
        )}

        {role === 'tutee' && <TuteeAssignments token={token} />}
      </main>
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
      .catch(
        (err) => active && setError(err instanceof Error ? err.message : 'Failed to load members'),
      );
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 text-left">
      <h2 className="text-base font-semibold text-slate-900">Organisation members</h2>

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {!members && !error && <p className="mt-2 text-sm text-slate-500">Loading…</p>}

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
    <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5 text-left">
      <h2 className="text-base font-semibold text-slate-900">Invite someone</h2>
      <p className="text-xs text-slate-500 mt-1">
        Generate a one-time code and share it. They sign up with it.
      </p>

      {roles.length > 1 && (
        <div className="mt-3 grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
          {roles.map((r) => (
            <ToggleButton key={r} active={grantsRole === r} onClick={() => setGrantsRole(r)}>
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
