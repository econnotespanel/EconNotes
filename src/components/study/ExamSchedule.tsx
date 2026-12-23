import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import {
  addDays,
  changeJournal,
  courseFor,
  dayLabel,
  distance,
  makePlan,
  noteLink,
  tasksFor,
  validNote,
  type Journal,
  type LessonNote,
  type Plan,
} from '@/lib/studyDay';

const field =
  'mt-1.5 block h-11 w-full min-w-0 max-w-full rounded-xl border border-input bg-background px-3 text-base font-normal sm:text-sm';
type Props = { user: string; day: string; data: Journal };
function ScheduleCard({ user, day, data, plan, edit }: Props & { plan: Plan; edit: () => void }) {
  const [date, setDate] = useState(day);
  const [removing, setRemoving] = useState(false);
  const remaining = distance(day, plan.exam);
  const today = date === day;
  const tasks = tasksFor(plan, date);
  const slots = tasksFor(plan, plan.start).length * (distance(plan.start, plan.exam) + 1);
  function toggle(id: string) {
    changeJournal(user, (d) => {
      const old = d.done[day] || [];
      d.done[day] = old.includes(id) ? old.filter((x) => x !== id) : [...old, id];
    });
  }
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-semibold text-blue-700 dark:text-blue-300">
            {remaining < 0 ? 'Sınav geçti' : remaining === 0 ? 'Sınav bugün' : 'Sınava ' + remaining + ' gün'}{' '}
            · {dayLabel(plan.exam)}
          </p>
          <h3 className="break-words text-lg font-bold">{plan.course}</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Günde {plan.minutes} dk · {plan.notes.length} not
          </p>
        </div>
        {removing ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">Plan silinsin mi?</span>
            <Button variant="outline" onClick={() => setRemoving(false)}>
              Vazgeç
            </Button>
            <Button
              variant="destructive"
              onClick={() =>
                changeJournal(user, (d) => {
                  d.plans = d.plans.filter((p) => p.course !== plan.course);
                })
              }
            >
              Planı sil
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button variant="outline" onClick={edit}>
              Düzenle
            </Button>
            <Button variant="ghost" onClick={() => setRemoving(true)}>
              Kaldır
            </Button>
          </div>
        )}
      </div>
      {remaining >= 0 && (
        <>
          {slots < plan.notes.length && (
            <p className="mt-3 text-sm text-amber-800 dark:text-amber-200">
              Bu sürede {plan.notes.length} notun {slots} tanesi programa sığıyor. Günlük süreyi
              artırabilirsin.
            </p>
          )}
          <div className="my-4 flex items-center justify-between rounded-xl bg-muted/60 px-2 py-1 text-sm font-semibold">
            <Button
              size="icon"
              variant="ghost"
              aria-label="Önceki gün"
              disabled={date <= day}
              onClick={() => setDate(addDays(date, -1))}
            >
              <ChevronLeft />
            </Button>
            <button className="min-h-10 px-1" onClick={() => setDate(day)}>
              {today ? 'Bugün · ' : ''}
              {dayLabel(date)}
            </button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Sonraki gün"
              disabled={date >= plan.exam}
              onClick={() => setDate(addDays(date, 1))}
            >
              <ChevronRight />
            </Button>
          </div>
          <div className="divide-y">
            {tasks.map((t) => {
              const checked = data.done[date]?.includes(t.id) || false;
              return (
                <div key={t.id} className="flex flex-wrap items-center gap-3 py-3">
                  {today && (
                    <button
                      className={
                        'grid size-9 shrink-0 place-items-center rounded-full border ' +
                        (checked
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-400 hover:border-blue-600')
                      }
                      role="checkbox"
                      aria-label={t.title + ' tamamlandı'}
                      aria-checked={checked}
                      onClick={() => toggle(t.id)}
                    >
                      {checked && <Check className="size-5" />}
                    </button>
                  )}
                  <div className="min-w-[7rem] flex-1">
                    <p
                      className={
                        'break-words text-sm font-semibold ' +
                        (checked ? 'text-muted-foreground line-through' : '')
                      }
                    >
                      {t.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t.label} · {t.minutes} dk
                    </p>
                  </div>
                  <Link
                    to={noteLink(t.id)}
                    className="inline-flex min-h-10 items-center gap-1 text-sm font-bold text-blue-700 dark:text-blue-300"
                  >
                    Prova <ArrowUpRight className="size-4" />
                  </Link>
                </div>
              );
            })}
          </div>
          {!today && (
            <button className="mt-2 text-sm font-semibold underline" onClick={() => setDate(day)}>
              Bugüne dön
            </button>
          )}
        </>
      )}
    </div>
  );
}

export default function ExamSchedule(props: Props) {
  const { user, day, data } = props;
  const [items, setItems] = useState<LessonNote[]>();
  const [failed, setFailed] = useState(false);
  const [refresh, reload] = useState(0);
  const [editing, setEditing] = useState('');
  const [course, setCourse] = useState('');
  const [exam, setExam] = useState('');
  const [minutes, setMinutes] = useState('20');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        setFailed(false);
        const { data, error } = await supabase
          .from('notes')
          .select('id, title, course, file_url, status')
          .eq('status', 'approved')
          .order('course')
          .abortSignal(controller.signal);
        if (error) throw error;
        if (!controller.signal.aborted) setItems((data || []).filter(validNote));
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [refresh, user]);
  const courses = [...new Set(items?.map(courseFor))].sort((a, b) => a.localeCompare(b, 'tr'));
  function open(plan?: Plan) {
    setEditing(plan?.course || '');
    setCourse(plan?.course || '');
    setExam(plan?.exam || '');
    setMinutes(String(plan?.minutes ?? 20));
    setError('');
    setNotice('');
    if (plan) document.getElementById('exam-editor')?.scrollIntoView?.({ block: 'center' });
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    try {
      if (data.plans.some((p) => p.course === course && p.course !== editing))
        throw new Error('Bu ders için planın var. Düzenle ile güncelleyebilirsin.');
      const plan = makePlan(items || [], course, exam, Number(minutes), day, data.answers);
      changeJournal(user, (d) => {
        d.plans = [...d.plans.filter((p) => p.course !== editing), plan];
      });
      open();
      setNotice(plan.course + ' için plan hazır.');
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <div className="space-y-4">
      <form id="exam-editor" onSubmit={submit} className="rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
        <h2 className="text-lg font-bold">{editing ? 'Planını güncelle' : 'Sınav planı oluştur'}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Planını oluştururken en çok yanlışın olan notlara öncelik veririz. Süreler günlük çalışma
          hedefindir.
        </p>
        {failed ? (
          <div role="alert" className="mt-4">
            Dersler yüklenemedi.{' '}
            <Button variant="outline" type="button" onClick={() => reload((v) => v + 1)}>
              Tekrar dene
            </Button>
          </div>
        ) : !items ? (
          <p className="mt-4" role="status">
            Dersler yükleniyor…
          </p>
        ) : !courses.length ? (
          <p className="mt-4">
            Henüz planlanabilecek bir not yok.{' '}
            <Link to="/notes" className="underline">
              Notlara git
            </Link>
          </p>
        ) : (
          <>
            <div className="mt-5 grid gap-4 text-sm font-semibold sm:grid-cols-[1.4fr_1fr_1fr]">
              <label className="min-w-0">
                Ders
                <select required className={field} value={course} onChange={(e) => setCourse(e.target.value)}>
                  <option value="">Ders seç</option>
                  {courses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="min-w-0">
                Sınav tarihi
                <input
                  type="date"
                  required
                  className={field}
                  min={day}
                  value={exam}
                  onChange={(e) => setExam(e.target.value)}
                />
              </label>
              <label className="min-w-0">
                Günlük dakika
                <input
                  type="number"
                  required
                  min={5}
                  max={240}
                  className={field}
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                />
              </label>
            </div>
            {error && (
              <p role="alert" className="mt-2 text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button type="submit" className="min-h-11 rounded-xl bg-blue-700 text-white hover:bg-blue-800">
                {editing ? 'Değişiklikleri kaydet' : 'Planı oluştur'}
              </Button>
              {editing && (
                <Button type="button" variant="outline" onClick={() => open()}>
                  Vazgeç
                </Button>
              )}
              {notice && (
                <span role="status" className="text-sm">
                  {notice}
                </span>
              )}
            </div>
          </>
        )}
      </form>
      {[...data.plans]
        .sort((a, b) => Number(a.exam < day) - Number(b.exam < day) || a.exam.localeCompare(b.exam))
        .map((p) => (
          <ScheduleCard
            {...props}
            plan={p}
            key={JSON.stringify([p.course, day, p.exam, p.minutes, p.start])}
            edit={() => open(p)}
          />
        ))}
    </div>
  );
}
