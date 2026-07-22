import { useCallback, useState } from 'react';

/** Holds the auth token and persists it to localStorage. */
export function useAuth() {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem('token'),
  );

  const login = useCallback((t: string) => {
    localStorage.setItem('token', t);
    setToken(t);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    setToken(null);
  }, []);

  return { token, login, logout };
}
