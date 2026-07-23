const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type Role = 'admin' | 'tutor' | 'tutee';
export type InviteRole = 'tutor' | 'tutee';

export type PublicUser = {
  id: string;
  email: string;
  role: Role;
  tenantId: string | null;
};

export type Member = {
  id: string;
  email: string;
  role: Role;
  createdAt: string;
};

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

function authHeaders(token: string) {
  return { 'content-type': 'application/json', authorization: `Bearer ${token}` };
}

export const api = {
  // Organisation signup: creates the org and its admin owner.
  signupOrganisation: (orgName: string, email: string, password: string) =>
    request<PublicUser>('/auth/signup/organisation', {
      method: 'POST',
      body: JSON.stringify({ orgName, email, password }),
    }),

  // Tutor signup: independent when inviteCode is omitted, otherwise joins the org.
  signupTutor: (email: string, password: string, inviteCode?: string) =>
    request<PublicUser>('/auth/signup/tutor', {
      method: 'POST',
      body: JSON.stringify({ email, password, ...(inviteCode ? { inviteCode } : {}) }),
    }),

  // Tutee signup: independent, or via a tutor/org invite code.
  signupTutee: (email: string, password: string, inviteCode?: string) =>
    request<PublicUser>('/auth/signup/tutee', {
      method: 'POST',
      body: JSON.stringify({ email, password, ...(inviteCode ? { inviteCode } : {}) }),
    }),

  login: (email: string, password: string) =>
    request<{ token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  // Create an invite. Admins may grant 'tutor' or 'tutee'; tutors only 'tutee'.
  createInvite: (token: string, grantsRole: InviteRole, expiresInDays?: number) =>
    request<{ code: string; expiresAt: string | null }>('/invites', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ grantsRole, ...(expiresInDays ? { expiresInDays } : {}) }),
    }),

  // Admin-only: list members of the caller's own organisation.
  getMembers: (token: string) =>
    request<Member[]>('/members', {
      method: 'GET',
      headers: authHeaders(token),
    }),
};
