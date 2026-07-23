/** Response shapes for the members module. */

export type Member = {
  id: string;
  email: string;
  role: 'admin' | 'tutor' | 'tutee';
  createdAt: Date;
};
