import { useState } from 'react';
import { ToggleButton } from '../../components/ToggleButton';
import { TutorAssignments } from './TutorAssignments';
import { TuteeRoster } from '../tutees/TuteeRoster';
import { LessonCalendar } from '../lessons/LessonCalendar';
import { QuizzesTab } from '../quizzes/QuizzesTab';

type Tab = 'calendar' | 'assignments' | 'quizzes' | 'tutees';

/** The tutor's workspace: two tabs over the same assignment data. */
export function TutorWorkspace({ token }: { token: string }) {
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
        <ToggleButton active={tab === 'tutees'} onClick={() => setTab('tutees')}>
          By tutee
        </ToggleButton>
      </div>

      <div className="mt-4">
        {tab === 'calendar' ? (
          <LessonCalendar token={token} role="tutor" />
        ) : tab === 'assignments' ? (
          <TutorAssignments token={token} />
        ) : tab === 'quizzes' ? (
          <QuizzesTab token={token} role="tutor" />
        ) : (
          <section className="rounded-xl border border-slate-200 bg-white p-5 text-left">
            <h2 className="text-base font-semibold text-slate-900">Tutees</h2>
            <TuteeRoster token={token} />
          </section>
        )}
      </div>
    </div>
  );
}
