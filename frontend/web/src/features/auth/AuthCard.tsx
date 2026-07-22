import { useEffect, useState, type SyntheticEvent } from 'react';
import { api, type Tenant } from '../../lib/api';
import { Field, inputClass } from '../../components/Field';
import { ToggleButton } from '../../components/ToggleButton';

type Mode = 'login' | 'signup';
type SignupKind = 'create' | 'join';

export function AuthCard({ onLogin }: { onLogin: (token: string) => void }) {
  const [mode, setMode] = useState<Mode>('login');
  const [kind, setKind] = useState<SignupKind>('create');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [tenantId, setTenantId] = useState('');
  const [tenants, setTenants] = useState<Tenant[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Load tenants for the "join" dropdown.
  useEffect(() => {
    if (mode === 'signup' && kind === 'join' && tenants.length === 0) {
      api.listTenants().then(setTenants).catch(() => setTenants([]));
    }
  }, [mode, kind, tenants.length]);

  async function handleSubmit(e: SyntheticEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const { token } = await api.login(email, password);
        onLogin(token);
      } else {
        if (kind === 'create') {
          await api.signupCreate(tenantName, email, password);
        } else {
          if (!tenantId) throw new Error('Please choose an organization');
          await api.signupJoin(tenantId, email, password);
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
            : 'Start or join a tutoring organization'}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === 'signup' && (
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
              <ToggleButton
                active={kind === 'create'}
                onClick={() => setKind('create')}
              >
                Create org
              </ToggleButton>
              <ToggleButton
                active={kind === 'join'}
                onClick={() => setKind('join')}
              >
                Join org
              </ToggleButton>
            </div>
          )}

          {mode === 'signup' && kind === 'create' && (
            <Field label="Organization name">
              <input
                className={inputClass}
                value={tenantName}
                onChange={(e) => setTenantName(e.target.value)}
                placeholder="Acme Tutoring"
                required
              />
            </Field>
          )}

          {mode === 'signup' && kind === 'join' && (
            <Field label="Organization">
              <select
                className={inputClass}
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                required
              >
                <option value="" disabled>
                  Select an organization…
                </option>
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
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
