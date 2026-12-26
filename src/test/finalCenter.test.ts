import { describe, expect, it } from 'vitest';
import { examClock, examFocus, finalLink, orderedExams } from '@/lib/finals';
import { emptyJournal, makePlan, nextStudy, noteLink, type Plan, type Trace } from '@/lib/studyDay';

const day = '2026-12-27';
const tomorrow = '2026-12-28';
const now = Date.parse('2026-12-27T09:00:00Z');
const course = 'Para & Banka / I';
const note = { id: 'f1', course, title: 'Para arzı', status: 'approved', file_url: '1.pdf' };
const plan: Plan = makePlan([note], course, tomorrow, 15, day);
const mistake: Trace = {
  source: { ...note, kind: 'note' },
  status: 'wrong',
  key: 'a?b&c',
  position: 1,
  day,
  due: tomorrow,
};

describe('Final Merkezi', () => {
  it('starts the final 24 hours exactly at the Turkey-local boundary and expires at the exam time', () => {
    const timed = { ...plan, examTime: '12:00' };
    expect(examClock(timed, day, now - 1).lastDay).toBe(false);
    expect(examClock(timed, day, now)).toEqual({ past: false, lastDay: true, label: '24 sa kaldı' });
    expect(examClock(timed, tomorrow, now + 86400000).past).toBe(true);
  });
  it('keeps date-only plans through exam day without inventing a start time', () => {
    expect(examClock({ ...plan, exam: day }, day, now)).toEqual({
      past: false,
      lastDay: false,
      label: 'Bugün',
    });
    expect(examClock({ ...plan, exam: day }, tomorrow, now + 86400000).past).toBe(true);
    expect(() => makePlan([note], course, day, 20, day, [], '24:00')).toThrow(/saatini/);
  });
  it('orders the next timed exam first on both the dashboard and the plan page', () => {
    const journal = emptyJournal();
    const sameDay = { ...plan, exam: day };
    const past = { ...sameDay, course: 'A', examTime: '11:00' };
    const next = { ...sameDay, course: 'B', examTime: '12:10', notes: [{ id: 'b', title: 'Fayda' }] };
    journal.plans = [past, plan, sameDay, next];
    expect(orderedExams(journal.plans, day, now).map((e) => e.plan)).toEqual([next, sameDay, plan, past]);
    expect(nextStudy(journal, day, undefined, now).path).toBe(noteLink('b'));
    expect(journal.plans[0]).toBe(past);
  });
  it('prioritizes only unresolved questions for this exam in the final hours and preserves encoded links', () => {
    const journal = emptyJournal();
    journal.answers = [
      { ...mistake, key: 'other', source: { ...mistake.source, course: 'Başka ders' }, due: day },
      { ...mistake, key: 'fixed', status: 'fixed' },
      mistake,
    ];
    const regular = examFocus(plan, journal, day, false);
    expect(regular.next.target).toContain('?not=f1');
    const last = examFocus(plan, journal, day, true);
    expect(last.errors).toEqual([mistake]);
    const params = new URL(last.next.target, 'https://example.invalid').searchParams;
    expect(params.get('tekrar')).toBe(mistake.key);
    expect(params.get('final')).toBe(course);
    expect(new URL(finalLink(course), 'https://example.invalid').searchParams.get('ders')).toBe(course);
  });
  it('uses daily task completion independently of quiz scores', () => {
    const journal = emptyJournal();
    journal.days[day] = [{ course, total: 3, right: 3, fixed: 0 }];
    expect(examFocus(plan, journal, day, false).done).toBe(0);
    journal.done[day] = [note.id];
    expect(examFocus(plan, journal, day, false).next.target).toBe('/study/gunluk?bolum=hafta');
  });
});
