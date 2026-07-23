/** Request/response shapes for the auth module. */

export type Role = 'admin' | 'tutor' | 'tutee';

// Organisation signup: creates the org plus its admin owner.
export type OrgSignupBody = { orgName: string; email: string; password: string };

// Tutor/tutee signup: independent when inviteCode is omitted, otherwise the
// code determines the org and/or tutor they are associated with.
export type TutorSignupBody = { email: string; password: string; inviteCode?: string };
export type TuteeSignupBody = { email: string; password: string; inviteCode?: string };

export type LoginBody = { email: string; password: string };

export type PublicUser = {
  id: string;
  email: string;
  role: Role;
  tenantId: string | null;
};
