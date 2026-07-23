const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type Role = 'owner' | 'member';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { 'content-type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error ?? 'Something went wrong');
  }
  return data as T;
}

export const api = {
  signupCreate: (tenantName: string, email: string, password: string) =>
    request<{ id: string; email: string; role: Role }>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ mode: 'create', tenantName, email, password }),
    }),

  signupJoin: (code: string, email: string, password: string) =>
    request<{ id: string; email: string; role: Role }>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ mode: 'join', code, email, password }),
    }),

  login: (email: string, password: string) =>
    request<{ token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  createInvite: (token: string, expiresInDays?: number) =>
    request<{ code: string; expiresAt: string | null }>('/invites', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(expiresInDays ? { expiresInDays } : {}),
    }),
};
