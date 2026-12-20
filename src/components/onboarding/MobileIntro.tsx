import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { BookOpen, ChartNoAxesCombined, ChevronDown, GraduationCap, Play, Volume2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useOnboarding } from '@/contexts/OnboardingContext';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import EconLogo from '@/components/EconLogo';
import { CUE_SECONDS, INTRO_DURATION, formatIntroTime, introChapters } from './introChapters';

const film = '/econnotes-intro-v1.mp4?v=5';
const segment = CUE_SECONDS * 2;
const acknowledged = new Set<string>();

function hasSeen(key: string) {
  if (acknowledged.has(key)) return true;
  try { return localStorage.getItem(key) === '1'; }
  catch { return false; }
}

function remember(key: string) {
  acknowledged.add(key);
  try { localStorage.setItem(key, '1'); } catch { /* The in-memory record still covers this visit. */ }
}

export default function MobileIntro({ splash }: { splash: boolean }) {
  const { user, isApproved, isAdmin, loading } = useAuth();
  const { isTourOpen } = useOnboarding();
  const { pathname } = useLocation();
  if (!user || (!isApproved && !isAdmin) || loading || isTourOpen || splash) return null;
  const storage = 'econnotes_intro_3_' + user.id;
  return <IntroGate key={storage + pathname} storage={storage} auto={pathname === '/' || pathname === '/welcome'} />;
}

function IntroGate({ storage, auto }: { storage: string; auto: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const replay = () => setOpen(true);
    window.addEventListener('econnotes:play-intro', replay);
    return () => window.removeEventListener('econnotes:play-intro', replay);
  }, []);

  useEffect(() => {
    if (!auto || open || hasSeen(storage)) return;
    // Wait for higher priority notices and never cover a menu, a form or an active tour.
    const timer = window.setInterval(() => {
      if (hasSeen(storage)) { window.clearInterval(timer); return; }
      if (document.hidden || document.querySelector(
        '[role="dialog"], [role="alertdialog"], #mobile-sidebar[data-open="true"], input:focus, textarea:focus',
      )) return;
      window.clearInterval(timer);
      setOpen(true);
    }, 1450);
    return () => window.clearInterval(timer);
  }, [auto, open, storage]);

  const close = () => { remember(storage); setOpen(false); };
  if (!open) return null;
  return (
    <Dialog open onOpenChange={value => { if (!value) close(); }}>
      <DialogContent data-mobile-intro="" className="max-w-[460px] sm:max-w-[clamp(330px,80dvh,640px)] grid-cols-[minmax(0,1fr)] gap-0 overflow-x-hidden border-0 p-0 sm:p-0 [&>button]:right-2 [&>button]:top-1.5 [&>button]:size-11">
        <DialogTitle className="sr-only">EconNotes nedir ve nasıl kullanılır?</DialogTitle>
        <DialogDescription className="sr-only">Not arama, paylaşım, çalışma araçları ve destek için sesli video rehberi.</DialogDescription>
        <IntroPlayer onClose={close} />
      </DialogContent>
    </Dialog>
  );
}

function IntroPlayer({ onClose }: { onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [ended, setEnded] = useState(false);
  const [failure, setFailure] = useState(false);
  const [chapter, setChapter] = useState(0);
  useEffect(() => {
    const player = video.current;
    const pauseHidden = () => { if (document.hidden) player?.pause(); };
    document.addEventListener('visibilitychange', pauseHidden);
    return () => {
      document.removeEventListener('visibilitychange', pauseHidden);
      player?.pause();
    };
  }, []);

  function play() {
    const player = video.current;
    if (!player) return;
    if (!started || failure) {
      player.src = film;
      setChapter(0);
    }
    setStarted(true);
    setFailure(false);
    setEnded(false);
    void player.play().catch(error => {
      if (error.name !== 'AbortError') setFailure(true);
    });
  }

  return (
    <div className="min-w-0">
      {!started && <div className="relative isolate overflow-hidden bg-gradient-to-br from-[#081c46] via-[#123a90] to-[#154bd0] px-6 pb-6 pt-5 text-white">
        <EconLogo allWhite className="h-6"/>
        <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-12 -z-10 size-80 rounded-full border border-white/10 shadow-[0_0_0_32px_#ffffff09,0_0_0_70px_#ffffff08,0_0_0_115px_#ffffff07]"/>
        <div aria-hidden="true" className="mb-8 mt-6 flex h-[clamp(84px,min(19dvh,37vw),154px)] items-center justify-center">
          {([['-rotate-[14deg] translate-y-2 from-sky-300 to-sky-700', BookOpen],
            ['z-10 -translate-y-1 from-blue-400 to-blue-700', GraduationCap],
            ['rotate-[14deg] translate-y-2 from-violet-400 to-violet-700', ChartNoAxesCombined]] as const).map(([style, Icon]) => (
            <div key={style} className={'-mx-2 flex aspect-[.74] h-full flex-col justify-between rounded-[18px] border border-white/40 bg-gradient-to-br p-3 shadow-xl ' + style}>
              <Icon className="size-8" strokeWidth={1.5}/>
              <div className="space-y-2"><div className="h-1 w-2/3 rounded-full bg-white/70"/><div className="h-1 rounded-full bg-white/40"/></div>
            </div>
          ))}
        </div>
        <p className="text-xs font-semibold uppercase tracking-[.14em] text-blue-100">Sesli rehber · {formatIntroTime(INTRO_DURATION)}</p>
        <h2 className="mt-2 text-[26px] font-bold leading-[1.15] tracking-tight">EconNotes nedir?<br />Nasıl kullanılır?</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-blue-100">Birlikte bir ders notu bulalım, önizleyelim ve sınava hazırlanalım.</p>
        <button type="button" onClick={play} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-sm font-bold text-blue-900">
          <Play className="size-4 fill-current"/>Tanıtımı izle
        </button>
      </div>}
      {started && <div className="flex h-14 items-center gap-2 px-4 pr-16 text-sm font-semibold">
        <Volume2 aria-hidden="true" className="size-5 text-primary"/>Sesli rehber
        <span className="font-normal text-muted-foreground">· {formatIntroTime(INTRO_DURATION)}</span>
      </div>}
      <video ref={video} controls playsInline preload="none" aria-label="EconNotes tanıtım videosu, Türkçe sesli ve altyazılı"
        className={started && !failure ? 'block aspect-[1/1.16] max-h-[max(12rem,calc(100dvh-13rem))] w-full bg-[#101e4a] object-contain object-top sm:aspect-square sm:object-center' : 'hidden'}
        onPlay={() => setEnded(false)}
        onTimeUpdate={event => setChapter(Math.min(introChapters.length - 1, Math.floor(event.currentTarget.currentTime / segment)))}
        onEnded={() => setEnded(true)} onError={() => { setEnded(false); setFailure(true); }}/>
      {failure && <div className="px-6 pb-2 pt-2">
        <p role="alert" className="text-sm">Video açılamadı. Bağlantını kontrol edebilir veya rehberi okuyabilirsin.</p>
        <button type="button" onClick={play} className="min-h-11 font-semibold text-primary">Yeniden dene</button>
        <details><summary className="cursor-pointer py-2">Metin rehberi</summary>
          {introChapters.map(([title, first, second]) => <p key={title} className="mb-3 text-sm"><b>{title}</b><br/>{first} {second}</p>)}
        </details>
      </div>}
      <div className="space-y-1 px-4 py-2">
        {started && !failure && <div className="relative">
          <select aria-label="Video bölümü" value={chapter} className="h-11 w-full appearance-none truncate rounded-xl bg-muted pl-3 pr-8 text-sm font-medium"
            onChange={event => {
              const selected = Number(event.target.value);
              if (video.current) video.current.currentTime = selected * segment;
              setChapter(selected);
              play();
            }}>
            {introChapters.map(([title], i) => <option key={title} value={i}>{formatIntroTime(i * segment)} · {title}</option>)}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2 top-3.5 size-4"/>
        </div>}
        <button type="button" onClick={onClose} className="min-h-11 w-full text-center text-sm font-semibold">
          {ended ? 'Tamamla' : started ? 'Kapat ve devam et' : 'Şimdilik geç'}
        </button>
        {!started && <p className="pb-1 text-center text-xs text-muted-foreground">Tekrar izlemek için Menü’den Tanıtım’ı seç.</p>}
        {started && <p className="text-center text-xs text-muted-foreground"><a href="/econnotes-intro-credits.txt" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Ses ve müzik bilgisi</a></p>}
      </div>
    </div>
  );
}
