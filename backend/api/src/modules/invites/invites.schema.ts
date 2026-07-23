/** Request/response shapes for the invites module. */

export type InviteRole = 'tutor' | 'tutee';

export type CreateInviteBody = {
  grantsRole: InviteRole;
  expiresInDays?: number;
};
