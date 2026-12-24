import type { GuideHelp } from './GuideControls';
import { StepHints } from '@/components/study/StepHints';
import { saveGrade } from '@/lib/dailyRecall';
import { courseFor } from '@/lib/studyDay';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, BookOpen, Check, CircleCheck, CircleHelp, Clock3, Play,
  RotateCcw, Target, TriangleAlert,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { formats } from '@/lib/studyGuide';
import { buildRecallCards, dueQueue, excerptFor, gradeRecall, loadSession, presentCard, recallAnswer, relatedPassage,
  sessionKey, startSession, submitGrade, type Grade, type RecallCard, type Session } from '@/lib/studyRehearsal';
import type { StudyMaterial, SummaryContent } from '@/types/study';
import { cn } from '@/lib/utils';

const VideoPlayer = lazy(() => import('./NeuralVideoStudio'));
const outcome: Record<Grade, string> = {
  known: 'Doğru ve emindin', guess: 'Doğru, bir kez daha deneyelim', miss: 'Bir noktayı kaçırdın',
  surprise: 'Emindin ama yanıt farklı', pass: 'Birlikte gözden geçirelim',
};
const dateLabel = (time: number) => new Date(time).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
const iconButton = 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-semibold transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary';
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white transition-colors hover:bg-blue-700 disabled:opacity-45 focus-visible:ring-2 focus-visible:ring-primary';

export function StudyRehearsal({ material, summary, viewer, onHelp }: {
  onHelp?:GuideHelp;
  material: StudyMaterial; summary: SummaryContent; viewer?: string;
}) {
  const cards = useMemo(() => buildRecallCards(summary), [summary]);
  const storage = useMemo(() => sessionKey(viewer || material.user_id || 'guest', material.id, cards),
    [viewer, material.id, material.user_id, cards]);
  if (!cards.length) return null;
  return <Rehearsal onHelp={onHelp} viewer={viewer || material.user_id} key={storage} storage={storage} cards={cards} material={material} summary={summary} />;
}

function SourcePassage({ card, showClip }: { card: RecallCard; showClip?: () => void }) {
  const index = card.context?.indexOf(card.evidence) ?? -1;
  return (
    <div className="space-y-3 rounded-2xl border bg-muted/40 p-4">
      <h4 className="flex items-start gap-2 text-xs font-semibold text-muted-foreground">
        <BookOpen className="size-4 shrink-0" />
        <span className="break-words">{card.ref || card.topic}</span>
      </h4>
      <blockquote className="border-l-2 border-blue-500 pl-3 text-sm leading-6">{card.evidence}</blockquote>
      {index >= 0 && card.context && card.context !== card.evidence && (
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold text-primary">Bölüm içinde gör</summary>
          <p className="mt-2 whitespace-pre-wrap leading-6">{card.context.slice(0, index)}
            <mark className="rounded bg-amber-100 px-0.5 text-amber-950">{card.evidence}</mark>
            {card.context.slice(index + card.evidence.length)}</p>
        </details>
      )}
      {showClip && <button type="button" className={cn(iconButton, 'bg-card text-primary')} onClick={showClip}>
        <Play className="size-4"/>Bu kısmı izle
      </button>}
    </div>
  );
}

function Rehearsal({ storage, cards, material, summary: source, viewer, onHelp }: {
  onHelp?:GuideHelp;
  viewer?: string;
  storage: string; cards: RecallCard[]; material: StudyMaterial; summary: SummaryContent;
}) {
  const [session, setSession] = useState(() => loadSession(storage, cards));
  const [saved, setSaved] = useState(true);
  const [open, setOpen] = useState(false);
  const [watching, setWatching] = useState(false);
  const [response, setResponse] = useState('');
  const [comparing, setComparing] = useState(false);
  const [feedback, setFeedback] = useState<{ id: number; grade: Grade; again: boolean } | null>(null);
  const [now, setNow] = useState(Date.now);
  const panel = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const due = dueQueue(session, now);
  const records = Object.values(session.results);
  const known = records.filter(r => r.last === 'known').length;
  const first = records.filter(r => r.first === 'known' || r.first === 'guess').length;
  const corrected = records.filter(r => r.first !== 'known' && r.last === 'known').length;
  const done = session.queue.length === 0;
  const id = feedback?.id ?? session.queue[0];
  const again = feedback?.again ?? !!session.results[id];
  const card = cards[id] && presentCard(cards[id], again);
  const clip = useMemo(() => id === undefined ? undefined :
    excerptFor(cards[id], material.content.studyPack?.video), [cards, id, material.content.studyPack]);
  const correct = feedback?.grade === 'known' || feedback?.grade === 'guess';
  const options = card?.format === 'boolean' ? ['Doğru', 'Yanlış'] : card?.options;
  const written = card?.format === 'written';
  const alternative = useMemo(() => feedback && !correct && card?.format === 'test' && response
    ? relatedPassage(source, response, card.evidence) : undefined,
    [feedback, correct, card?.format, card?.evidence, response, source]);
  const surprising = records.filter(r => r.first === 'surprise').length;
  const nextDate = records.length ? Math.min(...records.map(r => r.due)) : 0;

  useEffect(() => {
    if (!done || due.length) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(50, Math.min(86400000, nextDate - Date.now() + 50)));
    return () => window.clearTimeout(timer);
  }, [done, due.length, nextDate, now]);

  useEffect(() => {
    if (!open || watching) return;
    const frame = requestAnimationFrame(() => {
      if (panel.current) panel.current.scrollTop = 0;
      title.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [id, open, watching, comparing, feedback]);

  function update(next: Session) {
    setSession(next);
    setNow(Date.now());
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      setSaved(true);
    } catch { setSaved(false); }
  }

  function mark(grade: Grade) {
    if (feedback || !card) return;
    setFeedback({ id, grade, again });
    setComparing(false);
    update(submitGrade(session, grade, Date.now()));
    if (viewer && grade !== 'pass' && (!material.user_id || material.user_id === viewer)) {
      const persisted = saveGrade(viewer, {
        kind:'material', id:material.id, title:material.title, course:courseFor(material),
      },cards[id],id+1,grade);
      if (!persisted) setSaved(false);
    }
  }

  function advance() {
    setResponse('');
    setFeedback(null);
    setComparing(false);
  }

  const startLabel = done ? (due.length ? due.length + ' kartı tekrarla' : 'Sonucuma bak')
    : records.length ? 'Provaya devam et' : 'Provayı başlat';
  const summary = done ? (due.length ? 'Tekrar zamanı gelen kartların var.' : 'Sonraki tekrar ' + dateLabel(nextDate))
    : records.length ? session.queue.length + ' kart kaldı. Kaldığın yerden devam edebilirsin.'
    : 'Kendini sına. Zorlandığın veya tahminle bildiğin soruları yeniden dene.';
  return (
    <>
      <Dialog open={open && !watching} onOpenChange={value => {
        setOpen(value);
        setNow(Date.now());
        if (!value) { setComparing(false); setResponse(''); setFeedback(null); }
      }}>
        <section aria-label="Akıllı Prova" className="relative isolate overflow-hidden rounded-[22px] bg-gradient-to-br from-[#0b214e] via-[#123575] to-[#164fc3] p-5 text-white shadow-sm sm:p-6">
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-28 -z-10 size-72 rounded-full border border-white/10 shadow-[0_0_0_28px_#ffffff07,0_0_0_62px_#ffffff06,0_0_0_98px_#ffffff04]"/>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1 basis-64 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-cyan-200"><Target className="size-4"/>
                {cards.length} kart<span className="opacity-60">/</span>{records.length ? known + ' kart pekişti' : 'Kendi notundan'}</div>
              <h2 className="text-2xl font-bold tracking-tight">Akıllı Prova</h2>
              <p className="max-w-lg text-sm leading-relaxed text-blue-100">{summary}</p>
            </div>
            <DialogTrigger asChild>
              <button type="button" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-blue-950 transition hover:bg-cyan-100 focus-visible:ring-2 focus-visible:ring-cyan-300 sm:w-auto"
                onClick={() => {
                  const ready = dueQueue(session, Date.now());
                  if (done && ready.length) update({ ...session, queue: ready });
                }}>
                {startLabel}<ArrowRight className="size-4"/>
              </button>
            </DialogTrigger>
          </div>
          {!!records.length && <div className="mt-4 flex gap-1" aria-hidden="true">{cards.map((_, i) =>
            <span key={i} className={cn('h-1 flex-1 rounded-full', !session.results[i] ? 'bg-white/20'
              : session.results[i].last === 'known' ? 'bg-emerald-300' : 'bg-amber-300')}/>)}</div>}
        </section>
        <DialogContent ref={panel} className="max-w-[670px] gap-0 overflow-x-hidden rounded-[24px] p-0 sm:p-0">
          <div className="min-w-0 border-b bg-muted/30 px-5 pb-4 pt-5 sm:px-7">
            <div className="mr-9 flex flex-wrap items-center justify-between gap-1.5">
              <DialogTitle className="flex items-center gap-2 text-base"><Target className="size-5 text-primary"/>Akıllı Prova</DialogTitle>
              <span className="text-xs font-medium tabular-nums text-muted-foreground">{records.length} / {cards.length} kart görüldü</span>
            </div>
            <DialogDescription className="mt-1 truncate text-xs">{material.title}</DialogDescription>
            <div className="mt-4 flex gap-1" aria-hidden="true">
              {cards.map((_, i) => <span key={i} className={cn('h-1.5 flex-1 rounded-full transition-colors',
                id === i && !feedback ? 'bg-blue-500' : !session.results[i] ? 'bg-muted-foreground/15'
                  : session.results[i].last === 'known' ? 'bg-emerald-500' : 'bg-amber-400')}/>)}
            </div>
          </div>
          <div className="min-w-0 space-y-5 break-words p-5 sm:p-7">
            {card ? <>
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-primary">
                  <span className="rounded-md bg-primary/10 px-2 py-1">{formats[card.format]}</span>
                  {card.format === 'test' && card.prompt.includes('_____') && !feedback && <span>Boşluğu tamamla</span>}
                  {again && <span className="flex items-center gap-1"><RotateCcw className="size-3.5"/>Tekrar</span>}
                  <span className="ml-auto font-medium text-muted-foreground">{id + 1}. kart</span>
                </div>
                <h3 ref={title} tabIndex={-1} className="text-lg font-semibold leading-relaxed tracking-tight outline-none sm:text-xl">
                  {card.prompt.split('_____').map((part, i) => <span key={i}>{i > 0 && <span className="mx-1 inline-block min-w-16 rounded-md border-b-2 border-blue-500 bg-blue-500/10 px-2 text-center text-primary">{feedback ? card.answer : <><span className="sr-only">Boşluk</span><span aria-hidden="true">…</span></>}</span>}{part}</span>)}
                </h3>
              </div>
              {onHelp && <button type="button" className="min-h-10 text-left text-sm font-semibold text-primary"
                onClick={()=>onHelp(card,!!feedback||comparing,response)}>{feedback||comparing?'AI Koç ile çözümü incele':'AI Koç’tan ipucu al'}</button>}
              {!feedback && !comparing ? <>
                <StepHints key={id} hints={card.hints} />
                {options ? (
                  <div role="group" aria-label="Cevap seçenekleri" className="grid gap-2 sm:grid-cols-2">
                    {options.map((option, i) => <button type="button" key={i} aria-pressed={response === option}
                      onClick={() => setResponse(option)}
                      className="flex min-h-14 min-w-0 items-center gap-3 rounded-xl border bg-card px-3 py-2 text-left text-sm font-medium transition-colors hover:border-blue-400 aria-pressed:border-primary aria-pressed:bg-primary/5 aria-pressed:ring-1 aria-pressed:ring-primary">
                      <span className={cn('grid size-7 shrink-0 place-items-center rounded-lg text-xs font-bold', response === option ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>{String.fromCharCode(65 + i)}</span>
                      <span className="min-w-0 break-words">{option}</span>
                    </button>)}
                  </div>
                ) : (
                  <textarea rows={written ? 4 : 1} aria-label="Cevabın" value={response} onChange={e => setResponse(e.target.value)}
                    className="min-h-12 w-full resize-y rounded-xl border bg-background p-3 text-base focus-visible:outline-primary"
                    placeholder={written ? 'Kendi cümlelerinle açıkla…' : 'Eksik kelimeyi yaz…'} maxLength={1200}/>
                )}
                <div className="space-y-2 border-t pt-4">
                  {!written && <p className="text-sm font-medium">{response.trim() ? 'Yanıtından ne kadar eminsin?' : 'Cevabını ver, ardından ne kadar emin olduğunu seç.'}</p>}
                  <div className="flex flex-wrap items-center gap-2">
                    {written ? <button type="button" className={primary} disabled={!response.trim()} onClick={() => setComparing(true)}>
                      Notumla karşılaştır <BookOpen className="size-4"/></button>
                    : <>
                      <button type="button" disabled={!response.trim()} className={primary} onClick={() => mark(gradeRecall(card, response, true))}>Eminim <Check className="size-4"/></button>
                      <button type="button" disabled={!response.trim()} className={cn(iconButton, 'disabled:opacity-45')} onClick={() => mark(gradeRecall(card, response, false))}>Kararsızım</button>
                    </>}
                    <button type="button" className="flex min-h-10 items-center gap-1.5 text-sm text-muted-foreground hover:text-primary sm:ml-auto" onClick={() => mark('pass')}><CircleHelp className="size-4"/>Hatırlamıyorum</button>
                  </div>
                </div>
              </> : <>
                {feedback && <div role="status" className={cn('flex gap-3 rounded-xl border p-4', correct
                  ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200')}>
                  {correct ? <CircleCheck className="size-5 shrink-0"/> : <TriangleAlert className="size-5 shrink-0"/>}
                  <div className="min-w-0 space-y-1 text-sm">
                    <strong>{written && feedback.grade === 'known' ? 'Kendi değerlendirmene göre doğru' : outcome[feedback.grade]}</strong>
                    {!written && <div>Beklenen yanıt <b>{recallAnswer(card)}</b></div>}
                    <p>{feedback.grade === 'known' ? 'Sonraki tekrar ' + dateLabel(session.results[id].due)
                      : again ? 'Bu kartı tur sonunda tekrar çalışabilirsin.'
                      : card.format === 'test' ? 'Aynı bilgiyi bu kez seçenekler olmadan hatırlamayı deneyeceksin.'
                      : 'Bu kart tur içinde tekrar karşına çıkacak.'}</p>
                  </div>
                </div>}
                {!!response.trim() && (written || !correct) && <p className="text-sm leading-relaxed"><b>Senin yanıtın</b> · {response}</p>}
                {written && card.solution && <p className="text-sm font-medium">{card.answer}</p>}
                {card.solution && <p className="rounded-xl bg-blue-500/5 p-3 text-sm leading-6">{card.solution}</p>}
                <SourcePassage card={card} showClip={clip ? () => setWatching(true) : undefined}/>
                {alternative && <details className="rounded-xl border p-3 text-sm">
                  <summary className="cursor-pointer font-semibold text-primary">“{response}” notta nerede geçiyor?</summary>
                  <p className="mt-2 text-xs text-muted-foreground">{alternative.ref}</p>
                  <blockquote className="mt-2 border-l-2 border-amber-400 pl-3 leading-6">{alternative.text}</blockquote>
                </details>}
                {comparing ? <>
                  <p className="text-sm font-medium">Cevabını notla karşılaştır. Ana fikri ve koşulları doğru açıkladın mı?</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={primary} onClick={() => mark('known')}>Evet, açıkladım</button>
                    <button type="button" className={iconButton} onClick={() => mark('miss')}>Eksiklerim var</button>
                  </div>
                </> : <button type="button" className={cn(primary, 'w-full')} onClick={advance}>
                  {done ? 'Sonucumu gör' : 'Sonraki kart'}<ArrowRight className="size-4"/>
                </button>}
              </>}
            </> : <>
              <h3 ref={title} tabIndex={-1} className="text-2xl font-bold tracking-tight outline-none">{known === cards.length ? 'Tüm kartları tamamladın' : 'Turun tamamlandı'}</h3>
              <div className="grid grid-cols-3 gap-2">{[
                ['İlk turda doğru', first + '/' + cards.length], ['Tekrarda pekişti', corrected], ['Yeniden çalış', cards.length - known],
              ].map(([label, value]) => <div key={label} className="rounded-xl bg-muted/60 p-3">
                <strong className="text-xl tabular-nums text-primary">{value}</strong><span className="mt-1 block text-xs text-muted-foreground">{label}</span>
              </div>)}</div>
              <div className="space-y-2">
                {surprising > 0 && <p className="mb-3 rounded-xl bg-amber-500/10 p-3 text-sm leading-6">İlk denemede emin olduğun {surprising} soruda yanıldın. Bu kartları aşağıda işaretledik.</p>}
                <p className="flex items-center gap-2 text-sm font-semibold"><Clock3 className="size-4 text-primary"/>Tekrar planın</p>
                {Object.keys(session.results).map(Number).sort((a,b) => session.results[a].due - session.results[b].due).map(i => (
                  <details key={i} className="rounded-xl border p-3">
                    <summary className="cursor-pointer text-sm font-medium">
                      {cards[i].topic} · {i + 1}. kart
                      <span className="ml-2 text-xs text-muted-foreground">{session.results[i].due <= now ? 'Şimdi' : dateLabel(session.results[i].due)}</span>
                      {session.results[i].first === 'surprise' && <span className="mt-1 block text-xs text-amber-800 dark:text-amber-200">İlk denemede emindin ama yanıldın</span>}
                    </summary>
                    <p className="mt-2 text-sm leading-6">{cards[i].evidence}</p>
                    {cards[i].ref && <p className="mt-1 text-xs text-muted-foreground">{cards[i].ref}</p>}
                  </details>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {!!due.length && <button type="button" className={primary} onClick={() => update({ ...session, queue: due })}>
                  {due.length} kartı tekrarla<RotateCcw className="size-4"/></button>}
                <Button variant="outline" onClick={() => update(startSession(cards))}>Baştan çalış</Button>
                <Button variant="ghost" onClick={() => setOpen(false)}>Nota dön</Button>
              </div>
            </>}
            <p className="text-xs text-muted-foreground">{saved ? 'İlerlemen bu tarayıcıda saklanır. Yazdığın cevaplar kaydedilmez.' : 'Tarayıcı kayda izin vermedi. Bu oturumda çalışmaya devam edebilirsin.'}</p>
          </div>
        </DialogContent>
      </Dialog>
      {watching && clip && (
        <Suspense fallback={<div role="status" className="fixed inset-0 z-[210] grid place-items-center bg-background">Video açılıyor…</div>}>
          <VideoPlayer reviewClip material={{ ...material, id: material.id + '-recall-' + id, material_type: 'video', content: clip }}
            onClose={() => setWatching(false)} />
        </Suspense>
      )}
    </>
  );
}
