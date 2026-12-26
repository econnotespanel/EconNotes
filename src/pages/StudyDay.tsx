import { lazy, Suspense, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ArrowUpRight } from 'lucide-react';
import { finalLink } from '@/lib/finals';
import Layout from '@/components/Layout';
import { useAuth } from '@/contexts/AuthContext';
import { useStudyDay } from '@/hooks/useStudyDay';
import { tabIcons } from '@/components/study/dayIcons';
import ExamSchedule from '@/components/study/ExamSchedule';
import { addDays, dayLabel, dayTabs, retryLink, tabLink, week, type Journal } from '@/lib/studyDay';

const QuickRecall = lazy(() => import('@/components/study/QuickRecall'));

function Mistakes({ data, day }: { data: Journal; day: string }) {
  const [fixed, showFixed] = useState(false);
  const all = data.answers.filter((a) => a.status === (fixed ? 'fixed' : 'wrong'));
  const courses = [...new Set(all.map((a) => a.source.course))].sort((a, b) => a.localeCompare(b, 'tr'));
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[false, true].map((done) => (
          <button
            key={String(done)}
            type="button"
            aria-pressed={fixed === done}
            className={
              'min-h-11 rounded-full border px-4 text-sm font-semibold ' +
              (fixed === done ? 'bg-foreground text-background' : 'bg-card hover:bg-muted')
            }
            onClick={() => showFixed(done)}
          >
            {done ? 'Düzelttiklerim' : 'Tekrar edilecekler'} ·{' '}
            {data.answers.filter((a) => a.status === (done ? 'fixed' : 'wrong')).length}
          </button>
        ))}
      </div>
      {!all.length && (
        <div className="space-y-3 rounded-2xl border bg-card p-6">
          <h2 className="text-lg font-bold">
            {fixed ? 'Henüz düzeltilen soru yok' : 'Bekleyen yanlışın yok'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {fixed
              ? 'Bir yanlışı yeniden çözüp doğru yanıtladığında burada göreceksin.'
              : 'Akıllı Prova’da zorlandığın sorular buraya otomatik olarak eklenir.'}
          </p>
          <Link to="/notes" className="inline-block font-semibold text-blue-700 dark:text-blue-300">
            Notlardan prova başlat
          </Link>
        </div>
      )}
      {courses.map((course) => (
        <div className="rounded-2xl border bg-card p-4 sm:p-6" key={course}>
          <h2 className="break-words text-lg font-bold">{course}</h2>
          <div className="mt-2 divide-y">
            {all
              .filter((a) => a.source.course === course)
              .map((a) => (
                <Link
                  to={retryLink(a.key)}
                  key={a.key}
                  className="flex flex-wrap items-center justify-between gap-3 py-4 hover:bg-muted/50"
                >
                  <div className="min-w-0 flex-1 basis-40">
                    <h3 className="break-words text-sm font-semibold">
                      {a.source.title} · Soru {a.position}
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {fixed
                        ? 'Düzeltildi · ' + dayLabel(a.day)
                        : a.due <= day
                          ? 'Tekrar zamanı geldi'
                          : 'Önerilen tekrar · ' + dayLabel(a.due)}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-blue-700 dark:text-blue-300">
                    Yeniden çöz <ArrowUpRight className="size-4" />
                  </span>
                </Link>
              ))}
          </div>
        </div>
      ))}
    </section>
  );
}

function Weekly({ data, day }: { data: Journal; day: string }) {
  const w = week(data, day);
  const prev = week(data, addDays(day, -7));
  const pending = data.answers
    .filter((a) => a.status === 'wrong' && a.day >= addDays(day, -6) && a.day <= day)
    .sort((a, b) => a.due.localeCompare(b.due));
  const max = Math.max(1, ...w.daily.map((row) => row.total));
  const delta = (n: number) => (n > 0 ? '+' : '') + n;
  return (
    <section className="space-y-4">
      <div className="space-y-5 rounded-2xl border bg-card p-5 shadow-sm sm:p-7">
        <div>
          <h2 className="text-lg font-bold">Son 7 gün · Akıllı Prova</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {dayLabel(addDays(day, -6))} – {dayLabel(day)} · İstanbul
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['Çalışılan gün', w.active],
            ['Yanıt', w.total],
            ['Doğruluk', w.rate === null ? '—' : '%' + w.rate],
            ['Düzeltilen yanlış', w.fixed],
          ].map(([name, v]) => (
            <div key={name} className="rounded-xl bg-muted/60 p-3">
              <p className="text-xs text-muted-foreground">{name}</p>
              <strong className="mt-1 block text-2xl tabular-nums">{v}</strong>
            </div>
          ))}
        </div>
        {w.total > 0 ? (
          <div className="grid grid-cols-7 gap-2" aria-label="Günlük yanıt sayıları">
            {w.daily.map((row) => (
              <div key={row.date} className="text-center text-xs">
                <span className="font-semibold">{row.total}</span>
                <div className="mx-auto my-2 flex h-24 w-5 items-end overflow-hidden rounded-lg bg-muted sm:w-9">
                  <div
                    className="w-full rounded-lg bg-blue-600"
                    style={{ height: (100 * row.total) / max + '%' }}
                  />
                </div>
                <span className="text-muted-foreground">
                  {new Date(row.date + 'T12:00Z').toLocaleDateString('tr-TR', {
                    weekday: 'short',
                    timeZone: 'Europe/Istanbul',
                  })}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm">
            Son yedi günde henüz yanıtın yok.{' '}
            <Link to="/notes" className="font-bold underline">
              İlk provanı başlat
            </Link>
          </p>
        )}
        <p className="border-t pt-4 text-sm text-muted-foreground">
          {prev.total
            ? 'Önceki 7 günde ' +
              prev.total +
              ' yanıt, %' +
              prev.rate +
              ' doğruluk. Değişim ' +
              delta(w.total - prev.total) +
              ' yanıt' +
              (w.rate === null ? '.' : ', ' + delta(w.rate - prev.rate) + ' yüzde puan.')
            : 'Önceki 7 günde karşılaştırma için yanıt yok.'}
        </p>
      </div>
      {pending.length > 0 && (
        <aside className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-600/20 bg-blue-500/[.06] p-5">
          <div className="min-w-0 flex-1 basis-48">
            <h3 className="text-sm font-semibold">Bu haftadan {pending.length} soru tekrar bekliyor</h3>
            <p className="mt-1 break-words text-sm text-muted-foreground">
              {pending[0].source.course} · {pending[0].source.title}
            </p>
          </div>
          <Link
            to={retryLink(pending[0].key)}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-blue-700 px-4 text-sm font-bold text-white hover:bg-blue-800"
          >
            Soruyu çöz <ArrowUpRight className="size-4" />
          </Link>
        </aside>
      )}
      {!!w.courses.length && (
        <div className="rounded-2xl border bg-card p-5 sm:p-7">
          <h3 className="mb-3 font-bold">Derslere göre</h3>
          <div className="divide-y">
            {w.courses.map((c) => (
              <div key={c.course} className="py-3">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 break-words font-semibold">{c.course}</span>
                  <span className="shrink-0 tabular-nums">
                    {c.right}/{c.total} doğru · %{c.rate}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-blue-600" style={{ width: c.rate + '%' }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        Her yanıt bir deneme sayılır. Tekrarlar ve klasik sorulardaki kendi değerlendirmen dahildir.
        Düzeltilen yanlış, daha önce yanlış yanıtladığın bir soruyu doğru çözmendir.
      </p>
    </section>
  );
}

function Daily({ user }: { user: string }) {
  const { data, day, saved } = useStudyDay(user);
  const [params] = useSearchParams();
  const note = params.get('not') || '';
  const retry = params.get('tekrar') || '';
  const tab = params.get('bolum');
  const quiz = !!(note || retry);
  const origin = params.get('final');
  const back = origin && data.plans.some((p) => p.course === origin) ? finalLink(origin) : '';
  const active = quiz ? '' : dayTabs.find((t) => t.id === tab)?.id || 'plan';
  return (
    <div className={'mx-auto space-y-5 pb-6 ' + (quiz ? 'max-w-4xl' : 'max-w-6xl')}>
      {quiz && (
        <Link
          to={back || (retry ? tabLink('hatalar') : '/notes')}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="size-4" />
          {back ? 'Final Merkezi' : retry ? 'Hata Defterim' : 'Ders notları'}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-1 sm:pt-3">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {quiz ? 'Akıllı Prova' : 'Final Merkezi'}
        </h1>
        {!quiz && (
          <nav
            aria-label="Günlük bölümleri"
            className="grid w-full grid-cols-3 gap-1 rounded-2xl border bg-muted/60 p-1 sm:w-auto"
          >
            {dayTabs.map(({ label, id }, idx) => {
              const Icon = tabIcons[idx];
              return (
                <Link
                  key={id}
                  aria-current={id === active ? 'page' : undefined}
                  to={tabLink(id)}
                  className={
                    'flex min-h-10 flex-col items-center justify-center gap-1 rounded-xl p-2 text-center text-xs font-semibold sm:flex-row sm:gap-2 sm:px-3 sm:text-[13px] ' +
                    (id === active
                      ? 'bg-card text-blue-700 shadow-sm dark:text-blue-300'
                      : 'hover:bg-card/70')
                  }
                >
                  <Icon className="size-4" />
                  {id === 'plan' ? 'Sınav planı' : label}
                </Link>
              );
            })}
          </nav>
        )}
      </div>
      {!saved && (
        <p role="alert" className="text-sm text-destructive">
          Tarayıcı kaydı kullanılamıyor. İlerlemen bu sayfa kapatıldığında kaybolabilir.
        </p>
      )}
      {quiz ? (
        <Suspense fallback={<p role="status">Prova yükleniyor…</p>}>
          <QuickRecall
            key={JSON.stringify([note, retry])}
            user={user}
            note={note}
            retry={retry}
            returnTo={back}
          />
        </Suspense>
      ) : active === 'hatalar' ? (
        <Mistakes data={data} day={day} />
      ) : active === 'hafta' ? (
        <Weekly data={data} day={day} />
      ) : (
        <ExamSchedule user={user} data={data} day={day} />
      )}
      <p className="pb-4 text-xs leading-relaxed text-muted-foreground">
        Planın ve prova geçmişin bu tarayıcıda hesabına özel tutulur. Yazdığın yanıtlar kaydedilmez. Tarayıcı
        verilerini temizlersen bu kayıtlar silinir.
      </p>
    </div>
  );
}

export default function StudyDayPage() {
  const { user } = useAuth();
  return <Layout>{user && <Daily key={user.id} user={user.id} />}</Layout>;
}
