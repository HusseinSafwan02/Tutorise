const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type Tenant = { id: string; name: string };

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
  listTenants: () => request<Tenant[]>('/tenants'),

  signupCreate: (tenantName: string, email: string, password: string) =>
    request<{ id: string; email: string }>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ mode: 'create', tenantName, email, password }),
    }),

  signupJoin: (tenantId: string, email: string, password: string) =>
    request<{ id: string; email: string }>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ mode: 'join', tenantId, email, password }),
    }),

  login: (email: string, password: string) =>
    request<{ token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
};
