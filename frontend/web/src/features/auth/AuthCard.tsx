import { useState, type SyntheticEvent } from 'react';
import { api } from '../../lib/api';
import { Field, inputClass } from '../../components/Field';
import { ToggleButton } from '../../components/ToggleButton';

type Mode = 'login' | 'signup';
type SignupKind = 'organisation' | 'tutor' | 'tutee';

const KIND_LABEL: Record<SignupKind, string> = {
  organisation: 'Organisation',
  tutor: 'Tutor',
  tutee: 'Tutee',
};

export function AuthCard({ onLogin }: { onLogin: (token: string) => void }) {
  const [mode, setMode] = useState<Mode>('login');
  const [kind, setKind] = useState<SignupKind>('tutor');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [orgName, setOrgName] = useState('');
  const [inviteCode, setInviteCode] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: SyntheticEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const { token } = await api.login(email, password);
        onLogin(token);
      } else {
        const code = inviteCode.trim() || undefined;
        if (kind === 'organisation') {
          await api.signupOrganisation(orgName, email, password);
        } else if (kind === 'tutor') {
          await api.signupTutor(email, password, code);
        } else {
          await api.signupTutee(email, password, code);
        }
        // Sign up succeeds, then log the user in for a token.
        const { token } = await api.login(email, password);
        onLogin(token);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
        <h1 className="text-2xl font-semibold text-slate-900 text-center">
          {mode === 'login' ? 'Welcome back' : 'Create your account'}
        </h1>
        <p className="text-sm text-slate-500 text-center mt-1">
          {mode === 'login'
            ? 'Log in to your tutoring workspace'
            : 'Sign up as an organisation, tutor, or tutee'}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === 'signup' && (
            <div className="grid grid-cols-3 gap-2 p-1 bg-slate-100 rounded-lg">
              {(Object.keys(KIND_LABEL) as SignupKind[]).map((k) => (
                <ToggleButton key={k} active={kind === k} onClick={() => setKind(k)}>
                  {KIND_LABEL[k]}
                </ToggleButton>
              ))}
            </div>
          )}

          {mode === 'signup' && kind === 'organisation' && (
            <Field label="Organisation name">
              <input
                className={inputClass}
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Acme Tutoring"
                required
              />
            </Field>
          )}

          {mode === 'signup' && (kind === 'tutor' || kind === 'tutee') && (
            <Field label="Invite code (optional)">
              <input
                className={inputClass}
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="Have a code? Paste it to join an org/tutor"
              />
            </Field>
          )}

          <Field label="Email">
            <input
              className={inputClass}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </Field>

          <Field label="Password">
            <input
              className={inputClass}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </Field>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-slate-900 text-white rounded-lg py-2.5 font-medium hover:bg-slate-800 disabled:opacity-60 transition"
          >
            {loading
              ? 'Please wait…'
              : mode === 'login'
                ? 'Log in'
                : 'Sign up'}
          </button>
        </form>

        <p className="text-sm text-slate-500 text-center mt-6">
          {mode === 'login' ? "Don't have an account? " : 'Already have one? '}
          <button
            onClick={() => {
              setMode(mode === 'login' ? 'signup' : 'login');
              setError(null);
            }}
            className="text-slate-900 font-medium hover:underline"
          >
            {mode === 'login' ? 'Sign up' : 'Log in'}
          </button>
        </p>
      </div>
    </div>
  );
}
