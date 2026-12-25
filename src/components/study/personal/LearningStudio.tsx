import { useMemo, useState } from 'react';
import {
  BarChart3,
  FileSearch2,
  Mic,
  PenLine,
  Route,
  ArrowRight,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { ExtractedSourceItem, StudyMaterial, StudyProgressRow } from '@/types/study';
import {
  type Evidence,
  type ExamStyle,
  historyFor,
  topicStats,
  previousExams,
  remember,
} from '@/lib/studyInsights';
import { tracks, trackFor, probes, assessProbe, type Track } from '@/lib/studyFoundations';
import { readJournal, tabLink } from '@/lib/studyDay';
import { Link } from 'react-router-dom';
import PaperStudy from './PaperStudy';
import Interview from './Interview';
import Whiteboard from './Whiteboard';

import { field, panel } from './styles';

const modes = [
  ['profile', 'Öğrenme profilim', BarChart3],
  ['papers', 'Hocam nasıl sorar?', FileSearch2],
  ['oral', 'AI sözlü sınav', Mic],
  ['board', 'Akıllı tahta', PenLine],
  ['gaps', 'Eksik temel analizi', Route],
] as const;
type Mode = (typeof modes)[number][0];
interface Props {
  user: string;
  sources: ExtractedSourceItem[];
  progress: StudyProgressRow[];
  materials: StudyMaterial[];
  localOnly: boolean;
  onClose: () => void;
  draft?: ExamStyle;
  onDraft?: (style?: ExamStyle) => void;
  onExam: (style: ExamStyle) => void;
}
export default function LearningStudio({
  user,
  sources,
  materials,
  progress,
  localOnly,
  onClose,
  draft,
  onDraft,
  onExam,
}: Props) {
  const [mode, setMode] = useState<Mode>(draft ? 'papers' : 'profile');
  const [visited, visit] = useState<Mode[]>([mode]);
  const [rows, setRows] = useState(() => historyFor(user));
  const [warning, setWarning] = useState(false);
  const stats = useMemo(() => topicStats(rows), [rows]);
  const exams = useMemo(() => previousExams(progress, materials), [progress, materials]);
  const journal = useMemo(() => readJournal(user).data, [user]);
  const wrong = journal.answers.filter((a) => a.status === 'wrong');
  const [track, setTrack] = useState<Track>(
    () =>
      trackFor(stats.find((s) => s.recentMisses > 0)?.topic || '') ||
      trackFor(wrong[0]?.source.course || '') ||
      trackFor(sources[0]?.name || '') ||
      'rates',
  );
  const suggested = stats.find((s) => s.recentMisses > 0 && trackFor(s.topic));
  const go = (next: Mode) => {
    setMode(next);
    visit((old) => (old.includes(next) ? old : [...old, next]));
  };
  const practice = (key: Track) => {
    setTrack(key);
    go('gaps');
  };
  const record = (entry: Evidence) => {
    setWarning(!remember(user, [entry]));
    setRows((old) => [...old, entry].slice(-250));
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="flex max-h-[94dvh] w-[96vw] max-w-5xl flex-col gap-0 overflow-hidden rounded-2xl border bg-background p-0 sm:p-0 sm:rounded-3xl">
        <header className="shrink-0 border-b px-4 py-4 pr-12 sm:px-6 sm:pr-14">
          <DialogTitle className="text-lg font-bold tracking-tight">Kişisel çalışma</DialogTitle>
          <DialogDescription className="mt-1 truncate text-xs">
            {sources.length
              ? sources.length + ' seçili not · ' + sources.map((s) => s.name).join(' · ')
              : 'EconNotes · Çalışma Stüdyosu'}
            {localOnly ? ' · Yerel mod' : ''}
          </DialogDescription>
          <select
            aria-label="Çalışma aracı"
            className={field + ' mt-3 md:hidden'}
            value={mode}
            onChange={(e) => go(e.target.value as Mode)}
          >
            {modes.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </header>
        <div className="flex min-h-0 flex-1">
          <nav
            aria-label="Kişisel çalışma araçları"
            className="hidden w-56 shrink-0 space-y-1 overflow-y-auto border-r bg-muted/25 p-3 md:block"
          >
            {modes.map(([key, label, Icon]) => (
              <button
                key={key}
                aria-pressed={mode === key}
                onClick={() => go(key)}
                className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-medium focus-visible:outline-primary hover:bg-muted aria-pressed:bg-primary/10 aria-pressed:text-primary"
              >
                <Icon className="size-4 shrink-0" />
                {label}
              </button>
            ))}
          </nav>
          <div
            className="h-[min(69dvh,680px)] min-w-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6"
            ref={(el) => {
              if (el && el.dataset.mode !== mode) {
                el.dataset.mode = mode;
                el.scrollTop = 0;
              }
            }}
          >
            {warning && (
              <p role="alert" className="mb-3 text-sm">
                Tarayıcıya kaydedilemedi. Yeni sonuçlar bu oturumda görünür.
              </p>
            )}
            {mode === 'profile' && (
              <div className="space-y-5">
                <div className="space-y-3 rounded-2xl border border-primary/20 bg-primary/[.055] p-5">
                  <span className="text-xs font-semibold text-primary">Sıradaki adım</span>
                  <h2 className="text-xl font-bold tracking-tight">
                    {suggested
                      ? suggested.topic + ' · Temeli kontrol et'
                      : wrong.length
                        ? 'Yanlışlarına yeniden bak'
                        : rows.length
                          ? 'Yeni bir konuyla kendini sına'
                          : 'Nereden başlamak istersin?'}
                  </h2>
                  <p className="text-sm leading-6 text-muted-foreground">
                    {suggested
                      ? 'Son ' +
                        Math.min(suggested.total, 5) +
                        ' yanıtta ' +
                        suggested.recentMisses +
                        ' hatan var. Üç uygulama sorusuyla hangi adımda zorlandığını bulabilirsin.'
                      : wrong.length
                        ? wrong.length + ' soru Hata Defteri’nde seni bekliyor.'
                        : 'Bir sınavı incele, bir konuyu sesli anlat veya üç soruluk temel kontrolüyle başla.'}
                  </p>
                  {suggested ? (
                    <Button className="rounded-xl" onClick={() => practice(trackFor(suggested.topic)!)}>
                      Temelimi kontrol et <ArrowRight />
                    </Button>
                  ) : wrong.length ? (
                    <Button asChild>
                      <Link to={tabLink('hatalar')}>Hata Defterim</Link>
                    </Button>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => go('gaps')}>Temelimi kontrol et</Button>
                      <Button variant="outline" onClick={() => go('papers')}>
                        Sınav incele
                      </Button>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:hidden">
                  {modes.slice(1).map(([key, label, Icon]) => (
                    <button
                      className="rounded-xl border p-3 text-left text-sm font-medium"
                      key={key}
                      onClick={() => go(key)}
                    >
                      <Icon className="mb-2 size-5 text-primary" />
                      {label}
                    </button>
                  ))}
                </div>
                <section className={panel}>
                  <h3 className="font-semibold">Konu performansı</h3>
                  {!stats.length && (
                    <p>
                      İlk denemeni bitirdiğinde, sözlü yanıtını değerlendirdiğinde veya temel kontrolünü
                      yaptığında sonuçların burada görünecek.
                    </p>
                  )}
                  {stats.map((s) => (
                    <div key={s.topic} className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <b className="break-words">{s.topic}</b>
                        <span>
                          {s.right}/{s.total} doğru · %{s.rate}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div style={{ width: s.rate + '%' }} className="h-full rounded-full bg-primary" />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
                        <span>
                          {s.total < 4
                            ? 'İlk gözlemler'
                            : 'Son ' + Math.min(s.total, 5) + ' yanıtta ' + s.recentMisses + ' hata'}
                          {s.median ? ' · Ortanca süre ' + s.median + ' sn' : ''}
                        </span>
                        {trackFor(s.topic) && (
                          <button
                            onClick={() => practice(trackFor(s.topic)!)}
                            className="py-1 font-medium text-primary"
                          >
                            Temeli sına
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  <p className="text-xs leading-5 text-muted-foreground">
                    Bu cihazdaki son 250 yanıtın doğru oranı. Sözlü öz değerlendirmelerin de dahildir. Boş
                    cevaplar sayılmaz. Ses ve yanıt metni profile kaydedilmez.
                  </p>
                </section>
                {exams.length > 0 && (
                  <section className={panel}>
                    <h3 className="font-semibold">Hesabındaki son denemeler</h3>
                    {exams.map((p, i) => (
                      <div key={p.id || i} className="flex justify-between gap-3">
                        <span className="truncate">{p.label}</span>
                        <b>
                          {p.score}/{p.total_questions}
                        </b>
                      </div>
                    ))}
                  </section>
                )}
              </div>
            )}
            {visited.includes('papers') && (
              <div hidden={mode !== 'papers'}>
                <PaperStudy
                  draft={draft}
                  onDraft={onDraft}
                  onClose={onClose}
                  sources={sources}
                  onExam={onExam}
                  localOnly={localOnly}
                />
              </div>
            )}
            {visited.includes('oral') && (
              <div hidden={mode !== 'oral'}>
                <Interview active={mode === 'oral'} sources={sources} localOnly={localOnly} record={record} />
              </div>
            )}
            {visited.includes('board') && (
              <div hidden={mode !== 'board'}>
                <Whiteboard localOnly={localOnly} />
              </div>
            )}
            {visited.includes('gaps') && (
              <div hidden={mode !== 'gaps'}>
                <Foundation
                  key={track}
                  track={track}
                  choose={setTrack}
                  record={record}
                  profile={() => go('profile')}
                />
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Foundation({
  track,
  choose,
  record,
  profile,
}: {
  track: Track;
  choose: (t: Track) => void;
  record: (e: Evidence) => void;
  profile: () => void;
}) {
  const [round, setRound] = useState(0);
  const [index, next] = useState(0);
  const [answer, setAnswer] = useState('');
  const [grade, setGrade] = useState<NonNullable<ReturnType<typeof assessProbe>>>();
  const [misses, setMisses] = useState<number[]>([]);
  const [start, begin] = useState(Date.now);
  const [error, setError] = useState('');
  const items = probes(track, round);
  const q = items[index];
  const move = (i: number) => {
    next(i);
    setGrade(undefined);
    setAnswer('');
    setError('');
    begin(Date.now());
  };
  const check = () => {
    if (grade !== undefined || !q) return;
    const result = assessProbe(q, answer);
    if (!result) {
      setError('Sonucu sayı veya kesir olarak yaz. Yüzde işaretini yalnızca yüzde sorularında kullan.');
      return;
    }
    const { right } = result;
    if (!right) setMisses((old) => [...old, index]);
    setGrade(result);
    record({
      kind: 'foundation',
      topic: tracks[track],
      right,
      at: Date.now(),
      seconds: Math.round((Date.now() - start) / 1000),
    });
  };
  const first = items[misses[0]];
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold">Eksik temel analizi</h2>
      <label className="block text-sm font-medium">
        Konu
        <select value={track} onChange={(e) => choose(e.target.value as Track)} className={field + ' mt-1'}>
          {Object.entries(tracks).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <ol className="grid grid-cols-3 gap-1.5">
        {items.map((s, i) => (
          <li
            key={s.skill}
            className={
              'rounded-xl border p-2 text-xs leading-5 [overflow-wrap:anywhere] ' +
              (i === index
                ? 'border-primary bg-primary/5 font-bold text-primary'
                : i < index && misses.includes(i)
                  ? 'bg-amber-500/10'
                  : '')
            }
          >
            <span className="block font-semibold">
              {i < index ? (misses.includes(i) ? 'Tekrar et' : 'Doğru') : i + 1 + '. adım'}
            </span>
            {s.skill}
          </li>
        ))}
      </ol>
      {q ? (
        <form
          className={panel}
          onSubmit={(e) => {
            e.preventDefault();
            if (grade === undefined) check();
            else move(index + 1);
          }}
        >
          <h3 className="text-base font-semibold">{q.prompt}</h3>
          <p id="probe-format" className="text-xs text-muted-foreground">
            Kesir veya sayı yaz. Yuvarlama gerekiyorsa en az üç ondalık basamak kullan.
          </p>
          <input
            aria-describedby="probe-format"
            aria-label="Sayısal yanıt"
            value={answer}
            readOnly={grade !== undefined}
            maxLength={90}
            className={field}
            placeholder="Sayı veya kesir"
            onChange={(e) => {
              setAnswer(e.target.value);
              setError('');
            }}
          />
          {error && <p role="alert">{error}</p>}
          {grade !== undefined && (
            <div role="status" className="rounded-xl bg-muted/60 p-3">
              <b>
                {grade.right ? 'Doğru' : 'Bu adımı tekrar incele'} ·{' '}
                {q.answer.toLocaleString('tr-TR', { maximumFractionDigits: 5 })}
              </b>
              {grade.correction && <p className="my-1 font-medium text-primary">{grade.correction}</p>}
              <p>{q.method}</p>
            </div>
          )}
          <Button type="submit" disabled={!answer.trim()}>
            {grade === undefined ? 'Kontrol et' : index === 2 ? 'Analizi gör' : 'Sonraki adım'}
          </Button>
        </form>
      ) : (
        <section className={panel}>
          <div className="flex items-center gap-2 font-semibold text-primary">
            {first ? <BookOpen /> : <CheckCircle2 />}
            {3 - misses.length}/3 doğru
          </div>
          <h3 className="text-base font-bold">
            {first
              ? 'Önce ' + first.skill.toLocaleLowerCase('tr') + ' konusunu çalış'
              : 'Bu üç adımı da tamamladın'}
          </h3>
          {first && (
            <>
              <p>{first.method}</p>
              <p>
                {misses.length > 1
                  ? 'Ardından ' +
                    misses
                      .slice(1)
                      .map((i) => items[i].skill)
                      .join(' ve ') +
                    ' konusunu yeniden dene.'
                  : 'Diğer iki adımın doğru.'}
              </p>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                setRound((r) => r + 1);
                setMisses([]);
                move(0);
              }}
            >
              Yeni verilerle dene
            </Button>
            <Button variant="outline" onClick={profile}>
              Profilime dön
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
