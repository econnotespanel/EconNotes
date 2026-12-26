import {
  distance,
  examInstant,
  examSortKey,
  noteLink,
  retryLink,
  tabLink,
  tasksFor,
  type Journal,
  type Plan,
} from './studyDay';

// Older plans only have a date. Keep them active through that day without
// pretending to know the starting hour. All exam times are entered in Turkey.
export function examClock(plan: Plan, day: string, now: number) {
  const days = distance(day, plan.exam);
  const instant = examInstant(plan);
  const left = instant === null ? null : instant - now;
  const past = left === null ? days < 0 : left <= 0;
  const lastDay = left !== null && !past && left <= 86_400_000;
  const minutes = Math.ceil((left ?? 0) / 60_000);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const label = past
    ? 'Tarihi geçti'
    : lastDay
      ? [h && h + ' sa', m && m + ' dk'].filter(Boolean).join(' ') + ' kaldı'
      : days === 0
        ? 'Bugün'
        : days === 1
          ? 'Yarın'
          : days + ' gün kaldı';
  return { past, lastDay, label };
}

export function orderedExams(plans: Plan[], day: string, now: number) {
  return plans
    .map((plan) => ({ plan, ...examClock(plan, day, now) }))
    .sort(
      (a, b) =>
        Number(a.past) - Number(b.past) ||
        (a.past ? -1 : 1) * examSortKey(a.plan).localeCompare(examSortKey(b.plan)) ||
        a.plan.course.localeCompare(b.plan.course, 'tr'),
    );
}

export const finalLink = (course: string) => tabLink('plan') + '&ders=' + encodeURIComponent(course);
export const fromFinal = (url: string, course: string) => url + '&final=' + encodeURIComponent(course);

export function examFocus(plan: Plan, data: Journal, day: string, lastDay: boolean) {
  const tasks = tasksFor(plan, day);
  const left = tasks.filter((t) => !data.done[day]?.includes(t.id));
  const errors = data.answers.filter((a) => a.status === 'wrong' && a.source.course === plan.course);
  const retry = errors.find((a) => lastDay || a.due <= day);
  const step = retry || (!left.length && errors[0]);
  const next = step
    ? {
        target: fromFinal(retryLink(step.key), plan.course),
        action: 'Yanlışı tekrar çöz',
        title: step.source.title + ' · Soru ' + step.position,
      }
    : left.length
      ? {
          target: fromFinal(noteLink(left[0].id), plan.course),
          action: 'Provaya başla',
          title: left[0].title + ' · ' + left[0].minutes + ' dk',
        }
      : { target: tabLink('hafta'), action: 'Gelişimimi gör', title: 'Bugünün planını tamamladın.' };
  return { tasks, done: tasks.length - left.length, next, errors };
}
