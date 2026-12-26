import type { Grade } from './studyRehearsal';

export interface Source {
  kind: 'note' | 'material';
  id: string;
  title: string;
  course: string;
}
export interface LessonNote {
  id: string;
  title: string;
  course?: string | null;
  status?: string;
  file_url?: string | null;
}
export interface Plan {
  course: string;
  start: string;
  exam: string;
  examTime?: string;
  minutes: number;
  notes: { id: string; title: string }[];
}
export interface Trace {
  key: string;
  source: Source;
  position: number;
  day: string;
  due: string;
  status: 'wrong' | 'fixed' | 'known';
}
export interface Count {
  course: string;
  total: number;
  right: number;
  fixed: number;
}
export interface Journal {
  answers: Trace[];
  days: Record<string, Count[]>;
  plans: Plan[];
  done: Record<string, string[]>;
}
export function emptyJournal(): Journal {
  return { answers: [], days: {}, plans: [], done: {} };
}

const istanbul = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Istanbul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export function studyDay(now = new Date()) {
  const parts = istanbul.formatToParts(now);
  return ['year', 'month', 'day'].map((k) => parts.find((p) => p.type === k)!.value).join('-');
}
export const addDays = (day: string, n: number) =>
  new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const distance = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400000;
export const dayLabel = (date: string) =>
  new Date(date + 'T12:00:00Z').toLocaleDateString('tr-TR', {
    timeZone: 'Europe/Istanbul',
    day: 'numeric',
    month: 'short',
    weekday: 'short',
  });
export const courseFor = (note: LessonNote) => note.course?.trim() || 'Diğer notlar';
export const validNote = (n: LessonNote) => !!n.file_url && n.status === 'approved';

export const home = '/study/gunluk';
export const dayTabs = [
  { id: 'plan', label: 'Final Merkezi' },
  { id: 'hatalar', label: 'Hata Defterim' },
  { id: 'hafta', label: 'Haftalık gelişim' },
] as const;
export const tabLink = (id: string) => home + '?bolum=' + id;
export const noteLink = (id: string) => home + '?not=' + encodeURIComponent(id);
export const retryLink = (key: string) => home + '?tekrar=' + encodeURIComponent(key);

function dateOk(d: string) {
  return (
    typeof d === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) &&
    addDays(d, 0) === d
  );
}
const validTime = (time: string) => typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);

// Use the same Turkey-local time on every device. An untimed plan lasts all day.
export const examInstant = (plan: Plan) =>
  plan.examTime ? Date.parse(plan.exam + 'T' + plan.examTime + ':00+03:00') : null;
export const examSortKey = (plan: Plan) => plan.exam + (plan.examTime || '24:00');

function planOk(p: Plan) {
  return (
    !!p &&
    typeof p.course === 'string' &&
    p.course.trim().length > 0 &&
    dateOk(p.start) &&
    dateOk(p.exam) &&
    (p.examTime === undefined || validTime(p.examTime)) &&
    p.start <= p.exam &&
    Number.isInteger(p.minutes) &&
    p.minutes >= 5 &&
    p.minutes <= 240 &&
    Array.isArray(p.notes) &&
    p.notes.length > 0 &&
    p.notes.every((n) => typeof n?.id === 'string' && typeof n.title === 'string')
  );
}
export function makePlan(
  notes: LessonNote[],
  course: string,
  exam: string,
  minutes: number,
  start: string,
  history: Trace[] = [],
  examTime?: string,
): Plan {
  const misses = new Map<string, number>();
  for (const a of history) {
    if (a.status === 'wrong' && a.source.kind === 'note' && a.source.course === course) {
      misses.set(a.source.id, (misses.get(a.source.id) || 0) + 1);
    }
  }
  const items = notes
    .filter((n) => validNote(n) && courseFor(n) === course)
    .map(({ id, title }) => ({ id, title }))
    .sort(
      (a, b) =>
        (misses.get(b.id) || 0) - (misses.get(a.id) || 0) ||
        a.title.localeCompare(b.title, 'tr', { numeric: true }) ||
        a.id.localeCompare(b.id),
    );
  const plan = { course, exam, minutes, start, notes: items, ...(examTime ? { examTime } : {}) };
  if (examTime && !validTime(examTime)) throw new Error('Sınav saatini kontrol et.');
  if (!items.length) throw new Error('Bu ders için erişilebilir dosyası olan bir not seç.');
  if (!dateOk(exam) || exam < start) throw new Error('Bugünü veya sonraki bir sınav tarihini seç.');
  if (!planOk(plan)) throw new Error('Günlük süre 5 ile 240 dakika arasında tam sayı olmalı.');
  return plan;
}

// Keep assignments stable when the student returns to a plan or a day rolls over.
export function tasksFor(p: Plan, date: string) {
  if (date < p.start || date > p.exam) return [];
  const n = p.notes.length;
  const slots = Math.min(n, Math.max(1, Math.floor(p.minutes / 10)));
  const span = distance(p.start, p.exam) + 1;
  const offset = distance(p.start, date);
  const begin = offset * slots;
  const minutes = Math.floor(p.minutes / slots);
  return Array.from({ length: slots }, (_, i) => {
    const note = p.notes[(begin + i) % n];
    const label =
      date === p.exam
        ? 'Son tekrar'
        : begin + i >= n
          ? 'Aralıklı tekrar'
          : n > slots * span
            ? 'Öncelikli çalışma'
            : 'Not ve prova';
    return { ...note, label, minutes: minutes + Number(i < p.minutes % slots) };
  });
}

export function tally(counts: Count[]) {
  const total = counts.reduce(
    (a, r) => ({ total: a.total + r.total, right: a.right + r.right, fixed: a.fixed + r.fixed }),
    { total: 0, right: 0, fixed: 0 },
  );
  return { ...total, rate: total.total ? Math.round((100 * total.right) / total.total) : null };
}
export function week(data: Journal, end: string) {
  const daily = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(end, i - 6);
    return { date, ...tally(data.days[date] || []) };
  });
  const all = daily.flatMap(({ date }) => data.days[date] || []);
  const courses = Array.from(new Set(all.map((r) => r.course)), (course) => ({
    course,
    ...tally(all.filter((r) => r.course === course)),
  })).sort((a, b) => b.total - a.total);
  return { ...tally(all), daily, courses, active: daily.filter((d) => d.total > 0).length };
}
export function record(data: Journal, src: Source, key: string, position: number, grade: Grade, day: string) {
  if (grade === 'pass') return;
  const old = data.answers.find((x) => x.key === key);
  const right = grade === 'known' || grade === 'guess';
  const fixed = right && old?.status === 'wrong';
  const counts = (data.days[day] ||= []);
  let row = counts.find((x) => x.course === src.course);
  if (!row) {
    row = { course: src.course, total: 0, right: 0, fixed: 0 };
    counts.push(row);
  }
  row.total++;
  if (right) row.right++;
  if (fixed) row.fixed++;
  data.answers = data.answers.filter((x) => x.key !== key);
  data.answers.unshift({
    key,
    position,
    source: { id: src.id, kind: src.kind, title: src.title, course: src.course },
    day,
    due: addDays(day, !right || fixed || grade === 'guess' ? 1 : 3),
    status: !right ? 'wrong' : fixed || old?.status === 'fixed' ? 'fixed' : 'known',
  });
  // Keep open mistakes. Drop older fluent cards and aggregates outside the two report weeks.
  const cutoff = addDays(day, -89);
  data.answers = data.answers.filter((a) => a.status === 'wrong' || a.day >= cutoff);
  for (const group of [data.days, data.done]) {
    for (const d of Object.keys(group)) if (d < addDays(day, -13)) delete group[d];
  }
}

export function nextStudy(data: Journal, day: string, recent?: LessonNote, now = Date.now()) {
  const tasks = data.plans
    .filter((p) => p.exam >= day && (examInstant(p) ?? Infinity) > now)
    .sort((a, b) => examSortKey(a).localeCompare(examSortKey(b)))
    .flatMap((plan) => tasksFor(plan, day).map((task) => ({ task, plan })));
  const remaining = tasks.filter(({ task }) => !data.done[day]?.includes(task.id));
  const due = data.answers
    .filter((a) => a.due <= day)
    .sort(
      (a, b) => Number(b.status === 'wrong') - Number(a.status === 'wrong') || a.due.localeCompare(b.due),
    );
  const note = remaining[0];
  if (due.length && (due[0].status === 'wrong' || !note)) {
    return {
      title: due[0].source.title,
      info: due[0].source.course + ' · ' + due.length + ' soru tekrar için hazır',
      path: retryLink(due[0].key),
      action: 'Tekrarı başlat',
    };
  }
  if (note)
    return {
      title: note.task.title,
      info:
        note.plan.course +
        ' · ' +
        note.task.minutes +
        ' dk · ' +
        (note.plan.exam === day ? 'Sınav bugün' : 'Sınava ' + distance(day, note.plan.exam) + ' gün'),
      path: noteLink(note.task.id),
      action: 'Provaya başla',
    };
  if (tasks.length || data.days[day]?.length)
    return {
      title: 'Bugünlük tamam',
      info: 'Son çalışmalarını haftalık raporunda inceleyebilirsin.',
      path: tabLink('hafta'),
      action: 'Gelişimimi gör',
    };
  if (recent)
    return {
      title: recent.title,
      info: courseFor(recent) + ' · Son açtığın nottan kısa prova',
      path: noteLink(recent.id),
      action: 'Kendimi dene',
    };
  return {
    title: 'Hangi derse çalışıyorsun?',
    info: 'Bir not seçip üç soruluk ilk provanı başlat.',
    path: '/notes',
    action: 'Ders notlarını aç',
  };
}

export const journalEvent = 'econnotes:study-day-change';
export const storageKey = (user: string) => 'econnotes:study-day:v1:' + user;
const temporary = new Map<string, Journal>();
function validJournal(d: Journal) {
  const text = (v: unknown) => typeof v === 'string';
  const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
  return (
    d &&
    Array.isArray(d.plans) &&
    d.plans.every(planOk) &&
    Array.isArray(d.answers) &&
    d.answers.every(
      (a) =>
        a &&
        text(a.key) &&
        dateOk(a.day) &&
        dateOk(a.due) &&
        text(a.source?.title) &&
        text(a.source.id) &&
        text(a.source.course) &&
        ['note', 'material'].includes(a.source.kind) &&
        ['known', 'wrong', 'fixed'].includes(a.status) &&
        count(a.position),
    ) &&
    !!d.days &&
    !!d.done &&
    typeof d.days === 'object' &&
    typeof d.done === 'object' &&
    !Array.isArray(d.days) &&
    !Array.isArray(d.done) &&
    Object.entries(d.days).every(
      ([date, rows]) =>
        dateOk(date) &&
        Array.isArray(rows) &&
        rows.every((r) => text(r?.course) && count(r.total) && count(r.right) && count(r.fixed)),
    ) &&
    Object.entries(d.done).every(([date, ids]) => dateOk(date) && Array.isArray(ids) && ids.every(text))
  );
}
export function readJournal(user: string) {
  const cached = temporary.get(user);
  if (cached) return { data: cached, saved: false };
  try {
    const raw = localStorage.getItem(storageKey(user));
    if (!raw) return { data: emptyJournal(), saved: true };
    const data: Journal = JSON.parse(raw);
    if (validJournal(data)) return { data, saved: true };
  } catch {
    /* storage access is optional */
  }
  return { data: emptyJournal(), saved: false };
}
export function changeJournal(user: string, edit: (journal: Journal) => void) {
  if (!user) return false;
  const { data } = readJournal(user);
  const next: Journal = JSON.parse(JSON.stringify(data));
  edit(next);
  let saved = true;
  try {
    localStorage.setItem(storageKey(user), JSON.stringify(next));
    temporary.delete(user);
  } catch {
    temporary.set(user, next);
    saved = false;
  }
  window.dispatchEvent(new CustomEvent(journalEvent, { detail: user }));
  return saved;
}
