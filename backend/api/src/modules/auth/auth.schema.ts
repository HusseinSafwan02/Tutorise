/** Request/response shapes for the auth module. */

export type SignupBody =
  | { mode: 'create'; tenantName: string; email: string; password: string }
  | { mode: 'join'; code: string; email: string; password: string };

export type LoginBody = { email: string; password: string };

export type PublicUser = { id: string; email: string; role: 'owner' | 'member' };
