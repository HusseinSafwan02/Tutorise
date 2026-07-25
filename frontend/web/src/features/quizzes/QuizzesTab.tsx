import type { Role } from '../../lib/api';
import { TutorQuizzes } from './TutorQuizzes';
import { TuteeQuizzes } from './TuteeQuizzes';

/** Role-aware entry point for the Quizzes tab. */
export function QuizzesTab({
  token,
  role,
}: {
  token: string;
  role: Extract<Role, 'tutor' | 'tutee'>;
}) {
  return role === 'tutor' ? (
    <TutorQuizzes token={token} />
  ) : (
    <TuteeQuizzes token={token} />
  );
}
