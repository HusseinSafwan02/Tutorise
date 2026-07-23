import { useCallback, useMemo, useState } from 'react';
import type { Role } from '../../lib/api';

type TokenPayload = { userId: string; tenantId: string | null; role: Role };

/** Decode the JWT payload without verifying (server verifies on every request). */
function decodeToken(token: string): TokenPayload | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64)) as TokenPayload;
  } catch {
    return null;
  }
}

/** Holds the auth token and persists it to localStorage. */
export function useAuth() {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem('token'),
  );

  const user = useMemo(() => (token ? decodeToken(token) : null), [token]);

  const login = useCallback((t: string) => {
    localStorage.setItem('token', t);
    setToken(t);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    setToken(null);
  }, []);

  return { token, user, login, logout };
}
