import { useState } from 'react';
import { ToggleButton } from '../../components/ToggleButton';
import { TuteeAssignments } from './TuteeAssignments';
import { TutorRoster } from '../tutors/TutorRoster';
import { LessonCalendar } from '../lessons/LessonCalendar';
import { QuizzesTab } from '../quizzes/QuizzesTab';

type Tab = 'calendar' | 'assignments' | 'quizzes' | 'tutors';

/** The tutee's workspace: all assignments, or browse by tutor. */
export function TuteeWorkspace({ token }: { token: string }) {
  const [tab, setTab] = useState<Tab>('calendar');

  return (
    <div>
      <div className="grid grid-cols-4 gap-2 p-1 bg-slate-100 rounded-lg">
        <ToggleButton active={tab === 'calendar'} onClick={() => setTab('calendar')}>
          Calendar
        </ToggleButton>
        <ToggleButton active={tab === 'assignments'} onClick={() => setTab('assignments')}>
          Assignments
        </ToggleButton>
        <ToggleButton active={tab === 'quizzes'} onClick={() => setTab('quizzes')}>
          Quizzes
        </ToggleButton>
        <ToggleButton active={tab === 'tutors'} onClick={() => setTab('tutors')}>
          By tutor
        </ToggleButton>
      </div>

      <div className="mt-4">
        {tab === 'calendar' ? (
          <LessonCalendar token={token} role="tutee" />
        ) : tab === 'assignments' ? (
          <TuteeAssignments token={token} />
        ) : tab === 'quizzes' ? (
          <QuizzesTab token={token} role="tutee" />
        ) : (
          <section className="rounded-xl border border-slate-200 bg-white p-5 text-left">
            <h2 className="text-base font-semibold text-slate-900">Your tutors</h2>
            <TutorRoster token={token} />
          </section>
        )}
      </div>
    </div>
  );
}
