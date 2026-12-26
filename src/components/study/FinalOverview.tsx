import { ArrowRight, CalendarDays, Check, ChevronRight, Clock3, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { examFocus, fromFinal, type orderedExams } from '@/lib/finals';
import { dayLabel, retryLink, week, type Journal } from '@/lib/studyDay';

type Entry = ReturnType<typeof orderedExams>[number];

function ProgressDial({ done, total }: { done: number; total: number }) {
  return (
    <div
      className="relative grid size-20 shrink-0 place-items-center min-[352px]:size-24 min-[390px]:size-28 sm:size-36"
      role="progressbar"
      aria-label="Bugün tamamlanan görevler"
      aria-valuemin={0}
      aria-valuenow={done}
      aria-valuemax={total}
    >
      <svg viewBox="0 0 150 150" className="absolute inset-0 size-full -rotate-90" fill="none" aria-hidden>
        <circle
          cx="75"
          cy="75"
          r="71"
          stroke="#c7edff"
          strokeWidth="4"
          pathLength="120"
          strokeDasharray="0.4 1.6"
          opacity=".48"
        />
        <circle cx="75" cy="75" r="60" stroke="white" strokeWidth="9" opacity=".17" />
        <circle
          cx="75"
          cy="75"
          r="60"
          stroke="#81f2db"
          pathLength="100"
          strokeLinecap="round"
          strokeWidth="9"
          strokeDasharray={(100 * done) / total + ' 100'}
          opacity={done ? 1 : 0}
          className="motion-safe:transition-all"
        />
      </svg>
      <div className="text-center">
        <div className="text-lg font-semibold tracking-tight tabular-nums min-[390px]:text-2xl sm:text-3xl">
          {done}
          <span className="text-blue-200">/{total}</span>
        </div>
        <div className="text-[11px] text-blue-100 sm:text-xs">Bugün</div>
      </div>
    </div>
  );
}

export function FinalFocus({ entry, day, data }: { entry?: Entry; day: string; data: Journal }) {
  const current = entry && !entry.past ? entry : undefined;
  const focus = current && examFocus(current.plan, data, day, current.lastDay);
  return (
    <section
      className="relative isolate overflow-hidden rounded-[24px] bg-[#0b255a] text-white shadow-sm"
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 93% 14%, #216ae1 0%, transparent 62%), linear-gradient(118deg, #081d48, #144496)',
      }}
    >
      <svg
        viewBox="0 0 780 260"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 -z-10 size-full"
        aria-hidden="true"
      >
        {Array.from({ length: 19 }, (_, i) => (
          <path
            key={i}
            d={'M 155 278 C 395 ' + (210 - 7 * i) + ' 480 ' + (360 + 5 * i) + ' 804 ' + (26 + i * 8)}
            stroke="#70c8ff"
            fill="none"
            strokeOpacity=".22"
            strokeWidth="1"
          />
        ))}
      </svg>
      {current && focus ? (
        <div className="flex min-h-[232px] flex-wrap items-center justify-between gap-2 p-4 min-[390px]:gap-4 min-[390px]:p-5 sm:gap-7 sm:p-8">
          <div className="min-w-0 flex-1 basis-36 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-blue-100">
              <Clock3 aria-hidden className="size-4 text-teal-200" />
              {current.lastDay && <span className="text-teal-200">Son 24 saat ·</span>}
              {current.label}
            </div>
            <h2 className="break-words text-xl min-[390px]:text-2xl font-bold leading-tight tracking-tight sm:text-[32px]">
              {current.plan.course}
            </h2>
            <p className="break-words text-sm leading-relaxed text-blue-100">{focus.next.title}</p>
            <Link
              to={focus.next.target}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-3 sm:px-4 text-sm font-semibold text-[#103d90] transition hover:bg-blue-50"
            >
              {focus.next.action}
              <ArrowRight className="size-4" />
            </Link>
          </div>
          {!!focus.tasks.length && <ProgressDial done={focus.done} total={focus.tasks.length} />}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-4 p-6 sm:p-8">
          <div className="max-w-lg space-y-2">
            <h2 className="text-2xl font-bold tracking-tight">
              {entry ? 'Sınav tarihi geçti' : 'İlk sınavını planla'}
            </h2>
            <p className="text-sm leading-relaxed text-blue-100">
              {entry
                ? 'Yeni bir sınav ekleyebilir ya da mevcut planın tarihini düzenleyebilirsin.'
                : 'Dersini ve sınav tarihini seç. Bugün hangi nottan başlayacağını ve hangi soruları tekrar edeceğini burada göreceksin.'}
            </p>
          </div>
          <CalendarDays
            aria-hidden
            className="hidden size-20 -rotate-6 text-blue-200 sm:block"
            strokeWidth={1.3}
          />
        </div>
      )}
    </section>
  );
}

export function FinalList({
  exams,
  selected,
  day,
  data,
  select,
  add,
}: {
  exams: Entry[];
  selected: Entry;
  day: string;
  data: Journal;
  select: (course: string) => void;
  add: () => void;
}) {
  const results = week(data, day).courses;
  const wrong = data.answers.filter((a) => a.status === 'wrong' && a.source.course === selected.plan.course);
  return (
    <aside className="min-w-0 space-y-4">
      <section className="rounded-[22px] border bg-card p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-base font-bold">Sınavlarım</h2>
          <button
            type="button"
            onClick={add}
            className="hidden lg:inline-flex min-h-10 items-center gap-1 rounded-lg bg-primary/10 px-3 text-xs font-bold text-primary hover:bg-primary/15"
          >
            <Plus className="size-4" />
            Sınav ekle
          </button>
        </div>
        <div className="space-y-2">
          {exams.map(({ plan, label, past }) => {
            const active = selected.plan.course === plan.course;
            const stats = results.find((r) => r.course === plan.course);
            return (
              <button
                key={plan.course}
                type="button"
                aria-pressed={active}
                onClick={() => select(plan.course)}
                className={
                  'flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ' +
                  (active ? 'border-primary/40 bg-primary/[.06]' : 'border-transparent hover:bg-muted/60')
                }
              >
                <div
                  className={
                    'grid w-12 shrink-0 place-content-center rounded-xl py-2 text-center ' +
                    (active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')
                  }
                >
                  <span className="text-lg font-bold leading-tight">{Number(plan.exam.slice(-2))}</span>
                  <span className="text-[11px] font-semibold">
                    {new Date(plan.exam + 'T12:00:00Z').toLocaleDateString('tr-TR', {
                      month: 'short',
                      timeZone: 'Europe/Istanbul',
                    })}
                  </span>
                </div>
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block break-words text-sm font-semibold">{plan.course}</span>
                  <span className="block text-xs text-muted-foreground">
                    {label}
                    {plan.examTime && ' · ' + plan.examTime}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {stats?.total
                      ? stats.right + '/' + stats.total + ' doğru · %' + stats.rate
                      : past
                        ? dayLabel(plan.exam)
                        : 'Henüz prova yok'}
                  </span>
                </span>
                {active ? (
                  <Check className="size-4 shrink-0 text-primary" />
                ) : (
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                )}
              </button>
            );
          })}
        </div>
        <p className="mt-4 border-t pt-3 text-xs leading-relaxed text-muted-foreground">
          Doğru oranı son 7 gündeki prova yanıtlarını ve tekrarları kapsar.
        </p>
      </section>
      {!!wrong.length && (
        <section className="space-y-3 rounded-[22px] border bg-card p-5 shadow-sm">
          <h2 className="font-bold">Tekrar edilecekler · {wrong.length}</h2>
          {wrong.slice(0, 3).map((a) => (
            <Link
              key={a.key}
              to={fromFinal(retryLink(a.key), selected.plan.course)}
              className="flex min-h-10 items-center justify-between gap-3 text-sm hover:text-primary"
            >
              <span className="min-w-0 break-words">
                {a.source.title} · Soru {a.position}
              </span>
              <ArrowRight className="size-4 shrink-0 text-primary" />
            </Link>
          ))}
          {wrong.length > 3 && (
            <Link to="/study/gunluk?bolum=hatalar" className="block text-sm font-semibold text-primary">
              Hata defterini aç
            </Link>
          )}
        </section>
      )}
    </aside>
  );
}
