import {LessonPreview} from '../video/LessonPreview';
import {direction,graphCaption} from '../video/lessonArtwork';
import {controls,exampleState} from '@/lib/lessonDirection';
import { CoachDrawer } from './NeuralCoachPanel';
import { questionFocus, type Focus, type Prompt } from '@/lib/studyCoachFocus';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  BookmarkPlus,
  Brain,
  Bug,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  FileDown,
  Headphones,
  Layout,
  Loader2,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Network,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Printer,
  RotateCcw,
  RotateCw,
  Search,
  Send,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Star,
  Subtitles,
  Trash2,
  Trophy,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { toast } from 'sonner';
import EconLogo from '@/components/EconLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import AccessibilityDialog, { type AccessibilitySettings } from '../video/AccessibilityDialog';
import ConceptKnowledgeMap from '../video/ConceptKnowledgeMap';
import InteractiveEconomicsLab from '../video/InteractiveEconomicsLab';
import LessonWrapUp from '../video/LessonWrapUp';
import SearchTranscriptModal from '../video/SearchTranscriptModal';
import SpacedRepetitionFlashcards from '../video/SpacedRepetitionFlashcards';
import { downloadVideoStudyNotes, printVideoStudyNotesPdf } from '../video/exportVideoStudyNotes';
import { STAGE_H, STAGE_W, renderStage } from '../video/renderStage';
import {
  buildStudioContent,
  formatTime,
  positionFromElapsed,
  type Speaker,
  type StudioContent,
} from '../video/sceneModel';
import {
  connectRecordingAudio,
  discoverTurkishVoices,
  playSceneConversationally,
  previewSpeakerVoice,
  stopVoicePreview,
  selectVoicesForSpeakers,
  WARM_NARRATOR,
  setStudioMasterVolume,
  unlockStudioAudio,
  visemeFromTurkishChar,
  type Viseme,
  type VoiceOption,
} from '../video/speechEngine';
import { loadCursor, locateTime, saveCursor, sentenceTime } from '../video/playback';
import { subscribeVitsStatus, type VitsEngineStatus } from '../video/vitsTurkishEngine';

export interface VideoMaterialRecord {
  id: string;
  title: string;
  material_type: string;
  course: string | null;
  content: unknown;
  created_at: string;
  exam_profile?: unknown;
}

interface PersonalNoteItem {
  id: string;
  sceneIndex: number;
  sceneTitle: string;
  timestampSec: number;
  text: string;
  createdAt: string;
  favorite?: boolean;
}

export interface NeuralVideoStudioProps {
  material: VideoMaterialRecord;
  reviewClip?: boolean;
  onClose?: () => void;
  onReport?: () => void;
}

type StudioLayoutMode = import('../video/renderStage').StageLayoutMode;
type DrawerTab = 'text' | 'chapters' | 'notes' | 'voices';
type ActiveOverlay = null | 'wrapup' | 'lab' | 'map' | 'srs' | 'search' | 'a11y';

const DEFAULT_A11Y: AccessibilitySettings = {
  subtitleSize: 'md',
  highContrast: false,
  reduceMotion: false,
  lowDataMode: false,
  explanationLevel: 'orta',
};

const SPEED_OPTIONS = [0.85, 1, 1.15, 1.25, 1.5, 1.75];

const LAYOUT_OPTIONS: Array<{ id: StudioLayoutMode; label: string }> = [
  { id: 'standard', label: 'Görsel ders' },
  { id: 'worked', label: 'Çözümlü tahta' },
  { id: 'whiteboard', label: 'Koyu Tahta' },
  { id: 'focus', label: 'Odak' },
];

export const NeuralVideoStudio: React.FC<NeuralVideoStudioProps> = props => {
  const { material, onClose } = props;
  const studio = useMemo(() => buildStudioContent(material.content, material.title, material.course || '', {
    disableCurriculumExpansion: true,
  }), [material.content, material.title, material.course]);

  if (!studio.scenes.length) {
    return (
      <div role="alert" className="mx-auto max-w-lg space-y-4 rounded-2xl border p-6 text-center">
        <h2 className="text-lg font-semibold">Video metni okunamadı</h2>
        <p>Notun metnini kontrol edip videoyu yeniden oluştur. Taranmış bir belgeyse daha net bir kopya yükleyebilirsin.</p>
        {onClose && <Button onClick={onClose}>Geri dön</Button>}
      </div>
    );
  }
  return <VideoPlayer key={material.id} {...props} studio={studio} />;
};

const VideoPlayer: React.FC<NeuralVideoStudioProps & { studio: StudioContent }> = ({
  material,
  studio,
  reviewClip,
  onClose,
  onReport,
}) => {
  const { scenes, totalDurationSec, keyFacts, examQuestions, matchingPairs } = studio;

  const isEconomicsStudio = useMemo(() => {
    const hay = `${material.course || ''} ${material.title || ''}`.toLocaleLowerCase('tr-TR');
    const econSceneCount = scenes.filter((s) => s.diagram.visualTheme === 'economics').length;
    const isMajorityEcon = scenes.length > 0 && econSceneCount >= Math.ceil(scenes.length * 0.6);
    const explicitNonEcon = /\b(hukuk|anayasa|borçlar|ceza|medeni|tarih|istatistik|tıp|anatomi|mühendislik|eğitim|psikoloji|sosyoloji)\b/i.test(
      hay,
    );
    if (explicitNonEcon && !/\b(iktisat|ekonomi|para\s+teorisi|makro|mikro)\b/i.test(hay)) {
      return false;
    }
    return (
      isMajorityEcon ||
      /\b(iktisat|ekonomi|para\s+teorisi|makroekonomi|mikroekonomi|ekonometri|maliye\s+politikası|merkez\s+bankası|enflasyon)\b/i.test(
        hay,
      )
    );
  }, [material.course, material.title, scenes]);

  const extractionNotices = useMemo<string[]>(() => {
    const raw = (material.content as { extractionNotices?: unknown } | null)?.extractionNotices;
    return Array.isArray(raw) ? raw.map(String).filter(Boolean) : [];
  }, [material.content]);

  const cursorKey = 'econnotes_video_cursor_v1_' + material.id;
  const [resume] = useState(() => reviewClip ? { index: 0, time: 0 } : loadCursor(cursorKey, scenes));
  const [activeSceneIndex, setActiveSceneIndex] = useState(resume.index);
  const [seekVersion, setSeekVersion] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);
  const [voiceFailed, setVoiceFailed] = useState(false);
  const [completedScenes, setCompletedScenes] = useState<Set<number>>(() => {
    try {
      const raw = localStorage.getItem(`econnotes_completed_scenes_${material.id}`);
      return raw ? new Set<number>(JSON.parse(raw)) : new Set<number>();
    } catch {
      return new Set<number>();
    }
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStartedOnce, setHasStartedOnce] = useState(false);
  const [elapsedSceneTime, setElapsedSceneTime] = useState(resume.time);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const guide = material.content as { guideLocal?: boolean; guidePace?: string; guideVoice?: string } | null;
  const offline = Boolean(guide?.guideLocal);
  const [playbackSpeed, setPlaybackSpeed] = useState(guide?.guidePace === 'calm' ? 0.85 : guide?.guidePace === 'brisk' ? 1.15 : 1);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [layoutMode, setLayoutMode] = useState<StudioLayoutMode>('standard');
  const [liveSpeaker, setLiveSpeaker] = useState<Speaker>(() =>
    positionFromElapsed(scenes[resume.index], resume.time).activeSpeaker);
  const [inBreathPause, setInBreathPause] = useState(false);
  const [isBufferingSpeech, setIsBufferingSpeech] = useState(false);

  const [voices, setVoices] = useState<VoiceOption[]>(() => discoverTurkishVoices());
  const [preferredDenizVoice, setPreferredDenizVoice] = useState(
    guide?.guideVoice === 'warm' ? WARM_NARRATOR : '',
  );
  const usingBrowserVoice = useRef(false);
  const cancelledRecording = useRef(false);
  const [preferredBarisVoice, setPreferredBarisVoice] = useState('');
  const [vitsStatus, setVitsStatus] = useState<VitsEngineStatus>({
    state: 'idle',
    progressPct: 0,
    activeLabel: '',
  });

  const [toolsOpen, setToolsOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(() => !reviewClip && typeof window !== 'undefined' && window.innerWidth >= 1180);
  const [explore,setExplore]=useState<number>();
  const lessonText=useRef<HTMLDivElement>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('chapters');
  const [chapterPopoverOpen, setChapterPopoverOpen] = useState(false);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [coach,setCoach]=useState<{focus:Focus;prompt?:Prompt} | null>(null);
  const [activeOverlay, setActiveOverlay] = useState<ActiveOverlay>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isRecordingWebm, setIsRecordingWebm] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);

  const [a11y, setA11y] = useState<AccessibilitySettings>(() => {
    try {
      const raw = localStorage.getItem('econnotes_studio_a11y_v1');
      return raw ? { ...DEFAULT_A11Y, ...JSON.parse(raw) } : DEFAULT_A11Y;
    } catch {
      return DEFAULT_A11Y;
    }
  });

  const [notes, setNotes] = useState<PersonalNoteItem[]>(() => {
    try {
      const raw = localStorage.getItem(`econnotes_video_notes_${material.id}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [noteDraft, setNoteDraft] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const portalRootRef = useRef<HTMLDivElement | null>(null);
  const stopSpeechRef = useRef<(() => void) | null>(null);
  const sceneClockRef = useRef(resume.time);
  const lastSentenceRef = useRef(0);
  const lastCharRef = useRef(0);
  const visemeRef = useRef<{ viseme: Viseme; open: number }>({ viseme: 'rest', open: 0 });
  const currentVolume = useRef(volume);
  currentVolume.current = volume;
  const silent = isMuted || volume <= 0.01;
  const running = isPlaying && !scrubbing;
  const savedScene = useRef(activeSceneIndex);
  const finished = useRef(false);

  useEffect(() => {
    if (reviewClip) return () => stopVoicePreview();
    const save = () => saveCursor(cursorKey, savedScene.current, sceneClockRef.current, finished.current);
    const interval = window.setInterval(save, 5000);
    window.addEventListener('pagehide', save);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', save);
      save();
      stopVoicePreview();
    };
  }, [cursorKey, reviewClip]);

  useEffect(() => {
    if (!running) {
      setElapsedSceneTime(sceneClockRef.current);
      if (!reviewClip) saveCursor(cursorKey, savedScene.current, sceneClockRef.current, finished.current);
    }
  }, [running, cursorKey, seekVersion, reviewClip]);

  const activeScene = scenes[activeSceneIndex] || scenes[0];
  const {kind, line: exampleLine} = direction(activeScene);
  const interactive=layoutMode==='standard' && controls[kind];
  const startExplore=()=>{ setIsPlaying(false);setExplore(kind==='fit'?60:50); };
  const openCoach=(text?:string,focus?:Focus)=>{
    setIsPlaying(false);
    setCoach({
      focus:focus||{title:activeScene.title,text:activeScene.narration||activeScene.sentences.join(' ')},
      prompt:text?{id:Date.now(),text,mode:focus?.explanation?'step_by_step':'socratic'}:undefined,
    });
  };
  const activeSentence = positionFromElapsed(activeScene, elapsedSceneTime).sentenceIndex;

  useEffect(()=>{
    const panel=lessonText.current;
    if(!panel||!isPlaying)return;
    const item=panel.querySelector<HTMLElement>('[aria-current="true"]');
    if(!item)return;
    const a=item.getBoundingClientRect(),b=panel.getBoundingClientRect();
    if(a.bottom>b.bottom-8||a.top<b.top) panel.scrollTop+=a.top-b.top-18;
  },[activeSceneIndex,activeSentence,drawerTab,drawerOpen,isPlaying]);
  useEffect(()=>{setExplore(undefined)},[layoutMode,seekVersion]);
  const deviceOnly = offline || a11y.lowDataMode;
  const voiceAssignments = useMemo(
    () =>
      selectVoicesForSpeakers(
        deviceOnly ? voices.filter(v => v.engine !== 'browser' || v.voice?.localService) : voices,
        preferredDenizVoice || undefined,
        preferredBarisVoice || undefined,
        deviceOnly,
      ),
    [voices, preferredDenizVoice, preferredBarisVoice, deviceOnly],
  );

  const allTerms = useMemo(
    () =>
      scenes.flatMap((sc, sceneIdx) =>
        (sc.keyTerms || []).map((kt) => ({
          term: kt.term,
          definition: kt.definition,
          sceneIdx,
        })),
      ),
    [scenes],
  );

  const sceneStartOffsets = useMemo(() => {
    const offsets: number[] = [];
    let acc = 0;
    for (const sc of scenes) {
      offsets.push(acc);
      acc += sc.durationSec;
    }
    return offsets;
  }, [scenes]);

  const totalElapsedSec = useMemo(() => {
    const base = sceneStartOffsets[activeSceneIndex] || 0;
    return Math.min(totalDurationSec, base + elapsedSceneTime);
  }, [sceneStartOffsets, activeSceneIndex, elapsedSceneTime, totalDurationSec]);

  const persistCompleted = useCallback(
    (idx: number) => {
      setCompletedScenes((prev) => {
        if (prev.has(idx)) return prev;
        const next = new Set(prev);
        next.add(idx);
        try {
          localStorage.setItem(`econnotes_completed_scenes_${material.id}`, JSON.stringify([...next]));
        } catch {
          // storage quota ignored
        }
        return next;
      });
    },
    [material.id],
  );

  useEffect(() => {
    const unsub = subscribeVitsStatus(setVitsStatus);
    const refreshVoices = () => {
      const next = discoverTurkishVoices();
      setVoices(prev => prev.length === next.length && prev.every((v, i) =>
        v.id === next[i].id && v.voice?.localService === next[i].voice?.localService) ? prev : next);
    };
    window.speechSynthesis?.addEventListener?.('voiceschanged', refreshVoices);
    refreshVoices();
    return () => {
      unsub();
      window.speechSynthesis?.removeEventListener?.('voiceschanged', refreshVoices);
    };
  }, []);

  useEffect(() => {
    setStudioMasterVolume(volume, isMuted);
  }, [volume, isMuted]);

  useEffect(() => {
    try {
      localStorage.setItem('econnotes_studio_a11y_v1', JSON.stringify(a11y));
    } catch {
      // ignore
    }
  }, [a11y]);

  const stopSpeech = useCallback(() => {
    if (stopSpeechRef.current) {
      try {
        stopSpeechRef.current();
      } catch {
        // ignore
      }
      stopSpeechRef.current = null;
    }
    setIsBufferingSpeech(false);
    setInBreathPause(false);
    visemeRef.current = { viseme: 'rest', open: 0 };
  }, []);

  const jumpToScene = useCallback(
    (sceneIdx: number, sceneTimeSec = 0, autoPlay = true) => {
      const clamped = Math.max(0, Math.min(scenes.length - 1, sceneIdx));
      stopSpeech();
      const targetScene = scenes[clamped];
      const clampedTime = targetScene
        ? Math.max(0, Math.min(targetScene.durationSec - 0.1, sceneTimeSec))
        : 0;
      finished.current = false;
      savedScene.current = clamped;
      sceneClockRef.current = clampedTime;
      setVoiceFailed(false);
      setSeekVersion(current => current + 1);
      setIsPlaying(autoPlay);
      setActiveSceneIndex(clamped);
      setElapsedSceneTime(clampedTime);
      setChapterPopoverOpen(false);
      if (targetScene) {
        const pos = positionFromElapsed(targetScene, clampedTime);
        lastSentenceRef.current = pos.sentenceIndex;
        lastCharRef.current = pos.charInSentence;
        setLiveSpeaker(targetScene.sentenceSpeakers[pos.sentenceIndex] || targetScene.speaker);
      }
      if (autoPlay) {
        unlockStudioAudio();
        setHasStartedOnce(true);
      }
    },
    [scenes, stopSpeech],
  );

  // Konuşma motoru döngüsü
  useEffect(() => {
    if (!running || !activeScene) {
      stopSpeech();
      return;
    }

    let cancelled = false;
    const pos = positionFromElapsed(activeScene, sceneClockRef.current);
    lastSentenceRef.current = pos.sentenceIndex;
    lastCharRef.current = pos.charInSentence;
    setLiveSpeaker(activeScene.sentenceSpeakers[pos.sentenceIndex] || activeScene.speaker);

    setVoiceFailed(false);
    usingBrowserVoice.current = false;
    const stopFn = playSceneConversationally({
      scene: activeScene,
      nextScene: a11y.lowDataMode ? undefined : scenes[activeSceneIndex + 1],
      assignments: voiceAssignments,
      playbackSpeed,
      volume: currentVolume.current,
      currentVolume: () => currentVolume.current,
      muted: silent,
      preferCloudNeural: !a11y.lowDataMode && !offline,
      startSentenceIndex: pos.sentenceIndex,
      startChar: pos.charInSentence,
      pauseOnVoiceFailure: true,
      onVoiceUnavailable: () => {
        if (cancelled) return;
        setVoiceFailed(true);
        setIsPlaying(false);
        setShowSubtitles(true);
        const recorder = mediaRecorderRef.current;
        if (recorder?.state === 'recording') recorder.pause();
      },
      onBrowserSpeech: () => {
        if (cancelled) return;
        usingBrowserVoice.current = true;
        const recorder = mediaRecorderRef.current;
        if (recorder && recorder.state !== 'inactive') {
          cancelledRecording.current = true;
          recorder.stop();
          toast.error('Tarayıcı sesi WebM dosyasına eklenemedi. Sesli kayıt için bir stüdyo sesi seç.');
        }
      },
      onSpeakerChange: (spk) => {
        if (!cancelled) { usingBrowserVoice.current = false; setLiveSpeaker(spk); }
      },
      onBoundaryProgress: (sentIdx, charIdx) => {
        if (cancelled) return;
        lastSentenceRef.current = sentIdx;
        lastCharRef.current = charIdx;
        const s = activeScene.sentences[sentIdx] || '';
        const ch = s[Math.min(s.length - 1, Math.max(0, Math.floor(charIdx)))] || ' ';
        visemeRef.current = visemeFromTurkishChar(ch);
        sceneClockRef.current = sentenceTime(activeScene, sentIdx, charIdx);
      },
      onAudioEnergy: (open, viseme) => {
        if (!cancelled) visemeRef.current = { viseme, open };
      },
      onBreathPause: (paused) => {
        if (!cancelled) setInBreathPause(paused);
      },
      onBuffering: (buf) => {
        if (!cancelled) setIsBufferingSpeech(buf);
      },
      onComplete: () => {
        if (cancelled) return;
        if (!reviewClip) persistCompleted(activeSceneIndex);
        if (activeSceneIndex + 1 < scenes.length) {
          jumpToScene(activeSceneIndex + 1, 0, true);
        } else {
          finished.current = true;
          sceneClockRef.current = activeScene.durationSec;
          setElapsedSceneTime(activeScene.durationSec);
          setIsPlaying(false);
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') mediaRecorderRef.current.stop();
          if (!reviewClip) setActiveOverlay('wrapup');
        }
      },
    });
    stopSpeechRef.current = stopFn;


    return () => {
      cancelled = true;
      stopSpeech();
    };
  }, [
    running,
    seekVersion,
    activeScene,
    activeSceneIndex,
    scenes,
    playbackSpeed,
    offline,
    voiceAssignments,
    a11y.lowDataMode,
    silent,
    stopSpeech,
    persistCompleted,
    reviewClip,
    jumpToScene,
  ]);

  // Draw idle slides once. Playback time comes exclusively from the audio/caption engine.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeScene) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const reduceMotion = a11y.reduceMotion || a11y.lowDataMode || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const fps = reduceMotion ? 15 : 30;
    let lastDraw = -Infinity;
    let lastSync = -Infinity;
    const tick = (now: number) => {
      if (running) rafId = requestAnimationFrame(tick);
      if (now - lastDraw < 1000 / fps - 1) return;
      lastDraw = now;
      if (now - lastSync >= 90) {
        lastSync = now;
        setElapsedSceneTime(sceneClockRef.current);
      }

      const pos = positionFromElapsed(activeScene, sceneClockRef.current);
      const sentIdx = running ? lastSentenceRef.current : pos.sentenceIndex;
      const charIdx = running ? lastCharRef.current : pos.charInSentence;
      const progress = activeScene.durationSec > 0
        ? Math.min(1, sceneClockRef.current / activeScene.durationSec)
        : 0;
      const sceneBase = sceneStartOffsets[activeSceneIndex] || 0;
      const overall = totalDurationSec > 0
        ? Math.min(1, (sceneBase + sceneClockRef.current) / totalDurationSec)
        : 0;

      renderStage(ctx, {
        scene: activeScene,
        sceneIndex: activeSceneIndex,
        sceneCount: scenes.length,
        progress,
        overall,
        sceneTime: sceneClockRef.current,
        sentenceIndex: sentIdx,
        charInSentence: charIdx,
        activeSpeaker: liveSpeaker,
        playing: running,
        poster: !hasStartedOnce && !seekVersion && !resume.index && !resume.time,
        now,
        courseLabel: material.course || 'Akademik Stüdyo',
        showSubtitles,
        viseme: visemeRef.current.viseme,
        mouthOpen: visemeRef.current.open,
        inBreathPause,
        layoutMode,
        subtitleSize: a11y.subtitleSize,
        reduceMotion,
        explore,
      });

    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    activeScene,
    activeSceneIndex,
    scenes.length,
    sceneStartOffsets,
    totalDurationSec,
    hasStartedOnce,
    running,
    seekVersion,
    resume,
    material.course,
    showSubtitles,
    liveSpeaker,
    inBreathPause,
    layoutMode,
    a11y.reduceMotion,
    a11y.lowDataMode,
    a11y.subtitleSize, explore,
  ]);

  const togglePlay = useCallback(() => {
    setExplore(undefined);
    if (isPlaying) {
      setIsPlaying(false);
    } else if (finished.current) {
      jumpToScene(0);
    } else {
      unlockStudioAudio();
      setHasStartedOnce(true);
      setIsPlaying(true);
    }
  }, [isPlaying, jumpToScene]);

  const toggleMute = useCallback(() => {
    if (!volume) setVolume(1);
    setIsMuted(!silent);
  }, [silent, volume]);

  const seekTo = useCallback((seconds: number) => {
    const { index, time } = locateTime(sceneStartOffsets, totalDurationSec, seconds);
    jumpToScene(index, time, isPlaying);
  }, [sceneStartOffsets, totalDurationSec, jumpToScene, isPlaying]);

  const seekBy = useCallback((delta: number) => {
    seekTo(sceneStartOffsets[activeSceneIndex] + sceneClockRef.current + delta);
  }, [seekTo, activeSceneIndex, sceneStartOffsets]);

  // Klavye kısayolları
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !activeOverlay) {
        setExplore(undefined);
        setChapterPopoverOpen(false);
        setSpeedMenuOpen(false);
        setToolsOpen(false);
        setDrawerOpen(false);
        stopVoicePreview();
        return;
      }
      const target = e.target as HTMLElement | null;
      if (activeOverlay || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey ||
          target?.isContentEditable || target?.closest?.('input, textarea, select, [role="dialog"]') ||
          (e.code === 'Space' && target?.closest?.('button, a'))) return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        seekBy(10);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        seekBy(-10);
      } else if (e.key.toLowerCase() === 'm') {
        toggleMute();
      } else if (e.key.toLowerCase() === 'c') {
        setShowSubtitles((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, seekBy, toggleMute, activeOverlay]);

  const handleAddNote = () => {
    const trimmed = noteDraft.trim();
    if (!trimmed || !activeScene) return;
    const item: PersonalNoteItem = {
      id: `${Date.now()}`,
      sceneIndex: activeSceneIndex,
      sceneTitle: activeScene.title,
      timestampSec: totalElapsedSec,
      text: trimmed,
      createdAt: new Date().toISOString(),
    };
    const next = [item, ...notes];
    setNotes(next);
    setNoteDraft('');
    try {
      localStorage.setItem(`econnotes_video_notes_${material.id}`, JSON.stringify(next));
    } catch {
      // ignore
    }
    toast.success('Zaman damgalı not kaydedildi.');
  };

  const handleDeleteNote = (id: string) => {
    const next = notes.filter((n) => n.id !== id);
    setNotes(next);
    try {
      localStorage.setItem(`econnotes_video_notes_${material.id}`, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleDownloadNotes = () => {
    downloadVideoStudyNotes({
      studio,
      courseName: material.course || undefined,
      userNotes: notes.map((n) => ({
        id: n.id,
        sceneIndex: n.sceneIndex,
        timeLabel: formatTime(n.timestampSec),
        text: n.text,
      })),
    });
    toast.success('Ders notları HTML olarak indirildi.');
  };

  const handlePrintNotes = () => {
    const ok = printVideoStudyNotesPdf({
      studio,
      courseName: material.course || undefined,
      userNotes: notes.map((n) => ({
        id: n.id,
        sceneIndex: n.sceneIndex,
        timeLabel: formatTime(n.timestampSec),
        text: n.text,
      })),
    });
    if (!ok) toast.error('Açılır pencere engellendi, lütfen izin verin.');
  };

  useEffect(() => {
    const sync = () => setIsFullscreen(document.fullscreenElement === portalRootRef.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const toggleFullscreen = async () => {
    const el = portalRootRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      toast.info('Bu tarayıcı tam ekranı desteklemiyor. Telefonu yatay çevirebilirsin.');
    }
  };

  const handleToggleWebmRecording = () => {
    if (isRecordingWebm) {
      try {
        mediaRecorderRef.current?.stop();
      } catch {
        setIsRecordingWebm(false);
      }
      return;
    }

    const canvas = canvasRef.current;
    if (
      !canvas ||
      typeof canvas.captureStream !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      toast.info(
        'Bu tarayıcı doğrudan WebM sahne kaydını desteklemiyor. Ders notu PDF / HTML dışa aktarımını kullanabilirsiniz.',
      );
      return;
    }

    if (!silent && running && usingBrowserVoice.current) {
      toast.info('Tarayıcı sesi kaydedilemiyor. Sesli kayıt için bir stüdyo sesi seç.');
      return;
    }
    if (!MediaRecorder.isTypeSupported('video/webm')) {
      toast.info('Bu tarayıcı WebM kaydını desteklemiyor.');
      return;
    }
    if (!window.confirm(silent ? 'Ses kapalı. WebM kaydına sessiz devam edilsin mi?'
      : 'WebM kaydına stüdyo sesi eklenecek. Tarayıcı sesine geçilirse kayıt iptal edilir. Başlatılsın mı?')) return;
    unlockStudioAudio();
    let release: (() => void) | undefined;
    try {
      const stream = canvas.captureStream(30);
      const disconnect = connectRecordingAudio(stream);
      release = () => {
        disconnect?.();
        stream.getTracks().forEach(tr => tr.stop());
      };
      if (!disconnect && !silent) {
        release();
        toast.error('Ses kanalı açılamadı. Dersi başlatıp tekrar dene.');
        return;
      }
      cancelledRecording.current = false;
      const preferred = disconnect ? 'video/webm;codecs=vp9,opus' : 'video/webm;codecs=vp9';
      const mimeType = MediaRecorder.isTypeSupported(preferred) ? preferred : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 });

      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = () => {
        setIsRecordingWebm(false);
        release?.();
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        recordedChunksRef.current = [];
        if (cancelledRecording.current) return;
        if (blob.size < 1024) {
          toast.error('Kaydedilecek görüntü bulunamadı. Videoyu birkaç saniye oynatıp tekrar dene.');
          return;
        }
        const slug = (studio.title || 'video-ders')
          .toLocaleLowerCase('tr-TR')
          .replace(/[^a-z0-9çğıöşü]+/gi, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 48);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `econnotes-${slug || 'video-ders'}.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        toast.success('Video ders kaydı (.webm) indirildi.');
      };
      mediaRecorderRef.current = recorder;
      recorder.start(500);
      setIsRecordingWebm(true);
      if (!isPlaying) {
        togglePlay();
      }
      if (!disconnect) toast.info('Bu cihazda kayıt yalnızca görüntü içerecek.');
      toast.info('Sahne kaydı başladı. Kaydı tamamlayıp indirmek için tekrar "Kaydı Bitir" butonuna tıklayın.');
    } catch {
      release?.();
      setIsRecordingWebm(false);
      toast.error('WebM video kaydı başlatılamadı.');
    }
  };

  useEffect(() => {
    return () => {
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore cleanup error
      }
    };
  }, []);

  useEffect(() => {
    const recorder = mediaRecorderRef.current;
    if (!isRecordingWebm || !recorder) return;
    if (running && !isBufferingSpeech) {
      if (recorder.state === 'paused') recorder.resume();
    } else if (recorder.state === 'recording') recorder.pause();
  }, [running, isBufferingSpeech, isRecordingWebm]);

  const overallPercent = totalDurationSec > 0 ? Math.round((completedScenes.size / scenes.length) * 100) : 0;

  const openVoiceSettings = () => {
    setDrawerTab('voices');
    setDrawerOpen(true);
  };
  const resumed = !hasStartedOnce && !seekVersion && totalElapsedSec > 0;
  const transcript = (
    <section aria-label="Bölüm metni" className="flex min-h-0 flex-1 flex-col gap-2 py-2">
      <div className="flex shrink-0 items-center justify-between gap-2 px-1">
        <h2 className="min-w-0 truncate text-sm font-semibold text-white">{activeScene.title}</h2>
        <span className="shrink-0 text-xs tabular-nums text-cyan-300">{activeSentence + 1} / {activeScene.sentences.length}</span>
      </div>
      {activeScene.sourceLabel && <p className="shrink-0 truncate px-1 text-xs text-slate-400">{activeScene.sourceLabel}</p>}
      <div ref={lessonText} className="space-y-1.5 overflow-y-auto overscroll-contain">
        {activeScene.recall && <details key={activeScene.id} className="mb-2 rounded-xl border border-cyan-300/25 bg-cyan-300/5 p-3 text-sm text-white"
          onToggle={e => { if (e.currentTarget.open) setIsPlaying(false); }}>
          <summary className="cursor-pointer text-cyan-200">
            <span className="text-xs font-semibold">Dur ve düşün</span>
            <span className="my-1 block break-words text-white">{activeScene.recall.question}</span>
            <span className="text-xs underline">Yanıtı kontrol et</span>
          </summary>
          <p className="mt-2 break-words border-t border-cyan-300/20 pt-2 leading-relaxed">{activeScene.recall.answer}</p>
          <button type="button" onClick={e => {
            e.currentTarget.closest('details')?.removeAttribute('open');
            setDrawerOpen(false);
            jumpToScene(activeSceneIndex, 0, true);
          }}
            className="mt-2 rounded-lg bg-cyan-300/15 px-3 py-2 text-xs text-cyan-100">Bölümü yeniden dinle</button>
        </details>}
        {activeScene.sentences.map((line, i) => {
          const time = sentenceTime(activeScene, i);
          const current = activeSentence === i;
          return (
            <button key={i} type="button" aria-current={current ? 'true' : undefined}
              onClick={() => jumpToScene(activeSceneIndex, time)}
              className={'flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left ' +
                (current ? 'border-cyan-400/40 bg-cyan-400/10 text-white' : 'border-white/5 bg-white/[0.03] text-slate-300 hover:bg-white/10')}>
              <span className="mt-1 font-mono text-xs text-cyan-300">{formatTime(sceneStartOffsets[activeSceneIndex] + time)}</span>
              <span className={'min-w-0 break-words leading-relaxed ' +
                ({ sm: 'text-xs', md: 'text-sm', lg: 'text-base', xl: 'text-lg' }[a11y.subtitleSize])}>{line}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
  useEffect(() => {
    const reveal = () => {
      const current = portalRootRef.current?.querySelectorAll<HTMLElement>('section[aria-label="Bölüm metni"] [aria-current]');
      current?.forEach(row => {
        const list = row.parentElement;
        if (!list?.clientHeight) return;
        const top = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
        if (top < 0 || top + row.offsetHeight > list.clientHeight) list.scrollTop += top - 8;
      });
    };
    reveal();
    window.addEventListener('resize', reveal);
    return () => window.removeEventListener('resize', reveal);
  }, [activeSceneIndex, activeSentence, drawerOpen, drawerTab]);

  const studioTree = (
    <div
      ref={portalRootRef}
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
      onClick={e => {
        if (!(e.target as HTMLElement).closest('[data-tools-toggle]')) setToolsOpen(false);
      }}
      className={`fixed inset-0 z-[200] flex flex-col bg-[#070d1d] text-slate-100 select-none [&_button:hover]:text-cyan-100 ${
        a11y.highContrast ? 'contrast-125' : ''
      }`}
    >
      {/* Üst Sinema Barı */}
      <header className="relative z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#070c19]/95 px-3 sm:px-5 backdrop-blur-xl">
        <div className="flex items-center gap-3 min-w-0">
          {onClose && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                stopSpeech();
                setIsPlaying(false);
                onClose();
              }}
              className="h-8 gap-1.5 border-white/15 bg-white/[0.04] text-xs text-slate-100 hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {reviewClip ? 'Provaya dön' : 'Geri'}
            </Button>
          )}
          <div className="hidden sm:block border-r border-white/15 pr-4 mr-1">
            <EconLogo onDark className="h-7 w-auto" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 whitespace-nowrap text-[11px] font-semibold tracking-wide text-[#99b5ff] max-[360px]:hidden">
              <span>Video ders</span>
              {material.course && <span className="hidden max-w-64 truncate text-slate-400 md:block">· {material.course}</span>}
            </div>
            <h1 className="truncate text-sm sm:text-base font-bold text-white tracking-tight">
              {studio.title}
            </h1>
          </div>
        </div>

        {/* Üst Hızlı Akademik Araçlar */}
        <div className="flex shrink-0 items-center gap-1">
          <Button type="button" size="sm" variant="ghost" aria-label="Çözümlü tahta" aria-pressed={layoutMode === 'worked'}
            title="Çözümlü tahta" onClick={() => setLayoutMode(mode => mode === 'worked' ? 'standard' : 'worked')}
            className="h-9 gap-1.5 rounded-lg border border-cyan-300/20 px-2 text-cyan-200 hover:bg-cyan-300/10 aria-pressed:bg-cyan-300/20">
            <Layout className="h-4 w-4" /><span className="hidden text-xs sm:inline">Çözümlü tahta</span>
          </Button>
          <Button type="button" size="icon" variant="ghost" aria-label="Anlatıcı sesi ve ayarlar"
            onClick={openVoiceSettings} className="h-9 w-auto gap-2 px-2 text-blue-200 hover:bg-white/10">
            <Headphones /><span className="hidden sm:inline text-xs">Anlatıcı</span>
          </Button>
          {!reviewClip && <>
          <Button type="button" size="icon" variant="ghost" aria-label="Ders araçları"
            data-tools-toggle aria-expanded={toolsOpen} onClick={() => setToolsOpen(prev => !prev)}
            className="h-9 w-9 text-slate-200 hover:bg-white/10">
            <MoreHorizontal />
          </Button>
          <div data-tools-toggle onClick={(event)=>{if((event.target as HTMLElement).closest('button'))setToolsOpen(false)}} className={(toolsOpen ? 'flex' : 'hidden') +
            ' absolute right-2 top-full max-w-[95vw] flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-[#0b1428] p-2 shadow-xl'}>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setIsPlaying(false);
              setActiveOverlay('wrapup');
            }}
            title="Sınav Modu"
            className="h-8 gap-1.5 border-amber-400/30 bg-amber-500/10 text-xs text-amber-200 hover:bg-amber-500/20"
          >
            <Trophy className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Sınav Modu</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setIsPlaying(false);
              setActiveOverlay('map');
            }}
            title="Kavram Bilgi Haritası"
            className="h-8 gap-1.5 text-xs text-slate-200 hover:bg-white/10"
          >
            <Network className="h-3.5 w-3.5 text-cyan-400" />
            <span className="hidden lg:inline">Harita</span>
          </Button>
          {isEconomicsStudio && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setIsPlaying(false);
                setActiveOverlay('lab');
              }}
              title="İnteraktif İktisat Laboratuvarı"
              className="h-8 gap-1.5 text-xs text-slate-200 hover:bg-white/10"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden xl:inline">İktisat Lab</span>
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setIsPlaying(false);
              setActiveOverlay('srs');
            }}
            title="Aralıklı Tekrar Kartları"
            className="h-8 gap-1.5 text-xs text-slate-200 hover:bg-white/10"
          >
            <Brain className="h-3.5 w-3.5 text-violet-400" />
            <span className="hidden xl:inline">Kartlar</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => { setIsPlaying(false); setActiveOverlay('search'); }}
            title="Transkript İçinde Ara"
            className="h-8 w-8 p-0 text-slate-300 hover:bg-white/10"
          >
            <Search className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant={isRecordingWebm ? 'destructive' : 'ghost'}
            onClick={handleToggleWebmRecording}
            title={isRecordingWebm ? 'Video Kaydını Durdur ve İndir (.webm)' : 'Videoyu Kaydet ve İndir (.webm)'}
            className={
              isRecordingWebm
                ? 'h-8 gap-1.5 px-2.5 text-xs animate-pulse'
                : 'hidden sm:inline-flex h-8 gap-1.5 px-2.5 text-xs text-slate-200 hover:bg-white/10'
            }
          >
            <Video className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">
              {isRecordingWebm ? 'Kaydı Bitir' : 'Video Kaydet'}
            </span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleDownloadNotes}
            title="Ders Notu HTML İndir"
            className="h-8 w-8 p-0 text-slate-300 hover:bg-white/10"
          >
            <FileDown className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handlePrintNotes}
            title="Yazdır / PDF"
            className="hidden sm:inline-flex h-8 w-8 p-0 text-slate-300 hover:bg-white/10"
          >
            <Printer className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setActiveOverlay('a11y')}
            title="Erişilebilirlik"
            className="h-8 w-8 p-0 text-slate-300 hover:bg-white/10"
          >
            <Eye className="h-3.5 w-3.5" />
          </Button>
          {onReport && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onReport}
              title="Hata Bildir"
              className="h-8 w-8 p-0 text-slate-300 hover:bg-white/10"
            >
              <Bug className="h-3.5 w-3.5" />
            </Button>
          )}
          </div>
          </>}
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="Bölümler, metin ve notlar"
            aria-expanded={drawerOpen}
            onClick={() => {
              if (drawerOpen) stopVoicePreview();
              else setDrawerTab('chapters');
              setDrawerOpen(prev => !prev);
            }}
            className="h-8 gap-1.5 border-white/15 bg-white/[0.04] text-xs text-slate-100 hover:bg-white/10"
          >
            {drawerOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
            <span className="hidden md:inline">Panel</span>
          </Button>
        </div>
      </header>

      {/* Ana Sahne + Yan Çekmece */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Orta Tuval Alanı */}
        <main className="relative flex min-w-0 flex-1 flex-col items-center justify-center landscape:max-lg:flex-row landscape:max-lg:gap-3 bg-[#070d1d] p-2 sm:p-4 overflow-hidden">
          <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center portrait:max-lg:flex-none landscape:max-lg:h-full landscape:max-lg:min-w-0">
          <div className="relative flex min-h-0 w-full flex-1 items-center justify-center portrait:max-lg:aspect-video portrait:max-lg:max-h-[41dvh] portrait:max-lg:flex-none" style={{containerType:'size'}}>
          <div className="relative aspect-video w-full" style={{width:'min(100cqw,177.77778cqh)',containerType:'inline-size'}}>
            <canvas
              ref={canvasRef}
              aria-label={activeScene.title}
              width={STAGE_W}
              height={STAGE_H}
              onClick={togglePlay}
              className="block h-full w-full cursor-pointer rounded-2xl ring-1 ring-white/10 shadow-2xl"
            />

            {explore===undefined && !isPlaying && !scrubbing && !resumed && !hasStartedOnce && !seekVersion && (
              <button
                type="button"
                onClick={togglePlay}
                aria-label="Video Dersi Başlat"
                className="absolute flex items-center justify-center gap-[1.05cqw] rounded-full font-semibold text-white shadow-xl transition hover:brightness-110 focus-visible:outline focus-visible:outline-offset-4"
                style={{top:layoutMode==='standard'?'73%':'45%',left:layoutMode==='standard'?'5.4%':'37%',height:'12%',paddingInline:'2.1cqw',fontSize:'max(11px,2.1cqw)',background:'#375ffc'}}
              >
                <Play className="size-[2.3cqw] fill-white" />
                Dersi başlat
                <span className="border-l border-white/30 pl-[1.2cqw] text-[max(9px,1.7cqw)] tabular-nums">{formatTime(totalDurationSec)}</span>
              </button>
            )}

            {isBufferingSpeech && isPlaying && (
              <div className="pointer-events-none absolute top-5 right-5 flex items-center gap-2 rounded-full border border-cyan-400/40 bg-[#071022]/90 px-3 py-1.5 text-xs text-cyan-200 backdrop-blur-md">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Ses hazırlanıyor…
              </div>
            )}
          </div>
          </div>
          {interactive && !isRecordingWebm && <div className="flex w-full shrink-0 items-center justify-between gap-3 px-1 pt-2.5 text-xs sm:px-3">
           {explore===undefined? <>
             <span className="truncate text-slate-400">{graphCaption[kind]} · {kind==='linear'?'Ders notundan':'Temsilî örnek'}</span>
             <button type="button" onClick={startExplore} className="inline-flex shrink-0 items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-2 text-blue-200 hover:bg-blue-500/25"><SlidersHorizontal className="size-3.5"/>Grafiği keşfet</button>
           </>:<>
             <label className="flex min-w-0 flex-1 items-center gap-2 text-blue-100">{controls[kind]}
              <input aria-label={controls[kind]} aria-valuetext={explore + ' / 100 · ' + exampleState(kind,explore,exampleLine)} className="min-w-12 flex-1 accent-blue-400" type="range" min={0} max={100} step={kind==='fit'?10:1} value={explore} onChange={e=>setExplore(e.currentTarget.valueAsNumber)} />
             </label>
             <span className="hidden max-w-[35%] text-blue-200 lg:block">{exampleState(kind,explore,exampleLine)}</span>
             <button type="button" className="shrink-0 rounded-lg bg-blue-500/20 px-3 py-2 text-white" onClick={()=>setExplore(undefined)}>Derse dön</button>
           </>}
          </div>}
          {interactive && explore!==undefined && <p className="mt-2 text-center text-sm font-medium text-cyan-200 lg:hidden">{exampleState(kind,explore,exampleLine)}</p>}
          {resumed && (
            <div className="flex w-full shrink-0 items-center justify-center gap-4 py-2 text-xs text-slate-200">
              <button onClick={togglePlay} className="font-semibold text-cyan-300">{formatTime(totalElapsedSec)} · Devam et</button>
              <button onClick={() => jumpToScene(0)} className="underline underline-offset-4">Baştan oynat</button>
            </div>
          )}
          {voiceFailed && !silent && (
            <div role="alert" className="mt-2 flex w-full shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl border border-amber-300/20 bg-amber-300/5 px-3 py-2 text-xs text-amber-100">
              <span>Ses başlatılamadı. Ders duraklatıldı.</span>
              <button type="button" onClick={togglePlay} className="rounded-lg bg-amber-200 px-3 py-2 font-semibold text-slate-950">Tekrar dene</button>
              <button type="button" onClick={openVoiceSettings} className="py-2 underline">Ses seç</button>
              <button type="button" onClick={() => { setIsMuted(true); setShowSubtitles(true); togglePlay(); }} className="py-2 underline">Altyazıyla devam et</button>
            </div>
          )}
          </div>
          <div className="hidden h-full min-h-0 w-full flex-1 max-lg:flex landscape:max-lg:max-w-[39%]">{(!drawerOpen || drawerTab !== 'text') && transcript}</div>
        </main>

        {/* Sağ Çekmece (Bölümler, Notlar, Ses Motoru) */}
        {drawerOpen && (
          <aside className="flex w-full max-md:absolute max-md:inset-0 max-md:z-10 md:w-[338px] xl:w-[368px] shrink-0 flex-col border-l border-white/[0.08] bg-[#0c1427] overflow-hidden">
            <div className="flex border-b border-white/[0.08] p-2 gap-1">
              {(
                [
                  { id: 'chapters', label: `Bölümler (${scenes.length})` },
                  { id: 'text', label: 'Metin' },
                  { id: 'notes', label: `Notlar (${notes.length})` },
                  { id: 'voices', label: 'Ses & Mod' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDrawerTab(t.id)}
                  className={`flex-1 rounded-lg px-1 py-1.5 text-xs font-semibold transition ${
                    drawerTab === t.id
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/30'
                      : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className={drawerTab === 'text' ? 'flex min-h-0 flex-1 px-3' : 'flex-1 overflow-y-auto p-3 space-y-2.5'}>
              {drawerTab === 'text' && transcript}
              {drawerTab === 'chapters' && (
                <>
                  {extractionNotices.length > 0 && (
                    <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-[11px] text-amber-200 space-y-1">
                      <p className="font-semibold text-amber-300">Kaynak İnceleme Notu</p>
                      {extractionNotices.slice(0, 3).map((notice, nIdx) => (
                        <p key={nIdx} className="leading-relaxed text-amber-100/90">
                          • {notice}
                        </p>
                      ))}
                    </div>
                  )}
                  <div className="px-1 pb-2 pt-1">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="text-sm font-bold text-white">Ders akışı</span>
                      <span>{completedScenes.size} / {scenes.length} tamamlandı</span>
                    </div>
                    <div className="mt-3 h-1 rounded-full bg-white/10"><div className="h-full rounded-full bg-blue-400 transition-all" style={{width:overallPercent+'%'}}/></div>
                  </div>
                  {scenes.map((sc, idx) => {
                    const isCurrent = idx === activeSceneIndex;
                    const done = completedScenes.has(idx);
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        aria-current={isCurrent?'step':undefined}
                        onClick={() => { if(window.innerWidth<1024)setDrawerOpen(false); jumpToScene(idx); }}
                        className={'flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition ' +
                          (isCurrent ? 'border-[#6289ff]/50 bg-[#254cb3]/25' : 'border-transparent hover:bg-white/5')}
                      >
                        <LessonPreview scene={sc}/>
                        <span className="min-w-0 flex-1">
                          <span className="mb-1 flex items-center gap-1.5 text-[11px] font-medium tabular-nums text-slate-400">
                            <span className={isCurrent?'text-[#91b1ff]':''}>{String(idx+1).padStart(2,'0')}</span>
                            <span>·</span>{formatTime(sc.durationSec)}
                            {done && <CheckCircle2 className="size-3 text-emerald-400" />}
                          </span>
                          <span className="line-clamp-2 break-words text-[13px] font-medium leading-snug text-slate-100">{sc.title}</span>
                        </span>
                        {isCurrent && <Play className="size-3.5 shrink-0 fill-blue-300 text-blue-300"/>}
                      </button>
                    );
                  })}
                </>
              )}

              {drawerTab === 'notes' && (
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <Input
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddNote()}
                      placeholder={`${formatTime(totalElapsedSec)} anına not ekle...`}
                      className="h-9 bg-white/5 border-white/10 text-xs text-white"
                    />
                    <Button type="button" size="sm" onClick={handleAddNote} className="h-9 px-3">
                      <BookmarkPlus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  {notes.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-400">
                      Henüz zaman damgalı not eklenmedi. Dersi dinlerken kritik noktaları işaretleyebilirsiniz.
                    </p>
                  ) : (
                    notes.map((n) => (
                      <div
                        key={n.id}
                        className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => { setDrawerOpen(false); jumpToScene(n.sceneIndex, n.timestampSec - sceneStartOffsets[n.sceneIndex]); }}
                            className="inline-flex items-center gap-1 font-semibold text-cyan-300 hover:underline"
                          >
                            <Star className="h-3 w-3" />
                            {formatTime(n.timestampSec)} · Bölüm {n.sceneIndex + 1}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteNote(n.id)}
                            className="text-slate-500 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="text-slate-200 leading-relaxed">{n.text}</p>
                      </div>
                    ))
                  )}
                </div>
              )}

              {drawerTab === 'voices' && (
                <div className="space-y-4 text-xs">
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
                    <p className="font-semibold text-white flex items-center gap-1.5">
                      <Headphones className="h-3.5 w-3.5 text-cyan-400" />
                      Anlatıcı sesi
                    </p>
                    <select
                      aria-label="Anlatıcı sesi"
                      value={preferredDenizVoice}
                      onChange={(e) => { stopVoicePreview(); setPreferredDenizVoice(e.target.value); }}
                      className="w-full rounded-lg border border-white/15 bg-[#0a1226] px-2.5 py-2 text-xs text-white"
                    >
                      <option value={WARM_NARRATOR}>Deniz · Sıcak ve canlı</option>
                      <option value="">Klasik anlatıcı</option>
                      {voices.filter(v => !deviceOnly || v.engine !== 'browser' || v.voice?.localService).map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.cleanName} ({v.quality})
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        stopSpeech();
                        setIsPlaying(false);
                        void previewSpeakerVoice(voiceAssignments.Deniz, 'Deniz', 1, !offline && !a11y.lowDataMode)
                          .catch(err => toast.info(err.message || 'Ses örneği açılamadı.'));
                      }}
                      className="w-full h-9 border-white/15 bg-white/5 text-xs text-cyan-200 hover:bg-white/10 hover:text-white"
                    >
                      Anlatıcıyı dinle
                    </Button>
                    {preferredDenizVoice === WARM_NARRATOR && (
                      <p className="leading-relaxed text-white/70">
                        {offline || a11y.lowDataMode
                          ? 'Bu modda cihazındaki Türkçe seslerden biri kullanılır.'
                          : 'Öncelikle Deniz’in sesi kullanılır. Bağlantı kesilirse varsa cihazındaki Türkçe sesle devam edilir.'}
                        {' '}Tarayıcı sesi WebM kaydına eklenemez.
                      </p>
                    )}
                  </div>

                  {scenes.some(sc => sc.sentenceSpeakers.includes('Barış')) && (
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
                    <p className="font-semibold text-white flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-purple-400" />
                      Barış Ses Seçimi
                    </p>
                    <select
                      value={preferredBarisVoice}
                      onChange={(e) => { stopVoicePreview(); setPreferredBarisVoice(e.target.value); }}
                      className="w-full rounded-lg border border-white/15 bg-[#0a1226] px-2.5 py-2 text-xs text-white"
                    >
                      <option value="">Otomatik En İyi Neural HD</option>
                      {voices.filter(v => !deviceOnly || v.engine !== 'browser' || v.voice?.localService).map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.cleanName} ({v.quality})
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        stopSpeech();
                        setIsPlaying(false);
                        void previewSpeakerVoice(voiceAssignments.Barış, 'Barış', 1, !offline && !a11y.lowDataMode)
                          .catch(err => toast.info(err.message || 'Ses örneği açılamadı.'));
                      }}
                      className="w-full h-9 border-white/15 bg-white/5 text-xs text-cyan-200 hover:bg-white/10 hover:text-white"
                    >
                      Barış Sesini Test Et
                    </Button>
                  </div>
                  )}

                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
                    <p className="font-semibold text-white flex items-center gap-1.5">
                      <Layout className="h-3.5 w-3.5 text-emerald-400" />
                      Sahne Düzeni
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {LAYOUT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setLayoutMode(opt.id)}
                          className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                            layoutMode === opt.id
                              ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                              : 'border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Alt Sinema Kontrol Dock'u */}
      <footer className="relative shrink-0 border-t border-white/[0.08] bg-[#070c19]/95 px-3 sm:px-5 py-2.5 backdrop-blur-xl">
        {/* Zaman Çizelgesi */}
        <div className="mb-2 flex items-center gap-3 text-[11px] font-mono text-slate-300">
          <span className="w-11 text-right">{formatTime(totalElapsedSec)}</span>
          <div className="relative flex flex-1 items-center">
          {sceneStartOffsets.slice(1).map((s,i)=><span key={i} aria-hidden style={{left:s/totalDurationSec*100+'%'}} className="pointer-events-none absolute z-[1] h-2 w-[2px] rounded bg-[#070c19]"/>)}
          <input
            type="range"
            min={0}
            max={Math.max(1, totalDurationSec)}
            step={0.5}
            value={totalElapsedSec}
            onPointerDown={event => {
              if (!event.currentTarget.setPointerCapture) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              setScrubbing(true);
            }}
            onLostPointerCapture={() => setScrubbing(false)}
            onChange={event => seekTo(event.currentTarget.valueAsNumber)}
            aria-valuetext={formatTime(totalElapsedSec) + ' / ' + formatTime(totalDurationSec)}
            aria-label="Video Zaman Çizelgesi"
            style={{background:'linear-gradient(to right,#648cff '+totalElapsedSec/totalDurationSec*100+'%,#33415b 0%)'}}
            className="h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full accent-blue-400"
          />
          </div>
          <span className="w-11">{formatTime(totalDurationSec)}</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Sol Kontroller */}
          <div className="flex items-center gap-1 max-sm:w-full max-sm:justify-between sm:gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={activeSceneIndex === 0}
              onClick={() => jumpToScene(activeSceneIndex - 1, 0, isPlaying)}
              title="Önceki Bölüm"
              className="h-8 w-8 p-0 text-slate-300 hover:bg-white/10"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => seekBy(-10)}
              title="10 saniye geri"
              className="h-8 w-8 p-0 text-slate-300 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={togglePlay}
              className="h-9 gap-1.5 rounded-xl bg-[#375ffc] px-2 sm:px-4 text-xs font-bold text-white hover:bg-blue-600"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isPlaying ? 'Duraklat' : finished.current ? 'Tekrar' : 'Oynat'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => seekBy(10)}
              title="10 saniye ileri"
              className="h-8 w-8 p-0 text-slate-300 hover:bg-white/10"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={activeSceneIndex + 1 >= scenes.length}
              onClick={() => jumpToScene(activeSceneIndex + 1, 0, isPlaying)}
              title="Sonraki Bölüm"
              className="h-8 w-8 p-0 text-slate-300 hover:bg-white/10"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>

            {/* Ses seviyesi */}
            <div className="flex items-center gap-1.5 lg:pl-2">
              <button
                type="button"
                onClick={toggleMute}
                aria-label="Sesi Kapat / Aç" aria-pressed={silent}
                className="flex h-8 w-8 items-center justify-center text-slate-300 hover:text-white"
              >
                {isMuted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setVolume(val);
                  if (val > 0 && isMuted) setIsMuted(false);
                }}
                aria-label="Ses Seviyesi"
                className="hidden lg:block h-1 w-20 cursor-pointer accent-cyan-400"
              />
            </div>

            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setShowSubtitles((s) => !s)}
              title="Altyazı Göster / Gizle" aria-pressed={showSubtitles}
              className={`h-8 w-8 p-0 ${showSubtitles ? 'text-cyan-300 bg-cyan-500/15' : 'text-slate-300 hover:bg-white/10'}`}
            >
              <Subtitles className="h-4 w-4" />
            </Button>
          </div>

          {/* Orta Bölüm Seçici Hapı */}
          <div className="relative min-w-0 flex-1 sm:max-w-sm">
            <button
              type="button"
              onClick={() => { setSpeedMenuOpen(false); setChapterPopoverOpen(p => !p); }}
              aria-expanded={chapterPopoverOpen}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs hover:bg-white/10"
            >
              <span className="hidden xl:inline font-semibold text-cyan-300">{liveSpeaker === 'Deniz' ? 'Dr. Deniz' : 'Barış'}</span>
              <span className="max-w-[200px] sm:max-w-[320px] truncate text-slate-200">
                {activeSceneIndex + 1}/{scenes.length} · {activeScene?.title}
              </span>
              <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
            </button>

            {chapterPopoverOpen && (
              <div className="absolute bottom-11 left-0 sm:left-1/2 z-50 w-80 max-w-[90vw] sm:-translate-x-1/2 rounded-2xl border border-white/15 bg-[#091124] p-2 shadow-2xl max-h-[min(45dvh,18rem)] overflow-y-auto space-y-1">
                {scenes.map((sc, idx) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => jumpToScene(idx, 0, true)}
                    className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs ${
                      idx === activeSceneIndex
                        ? 'bg-cyan-500/20 text-cyan-200'
                        : 'text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    <span className="truncate pr-2">
                      {idx + 1}. {sc.title}
                    </span>
                    <span className="shrink-0 text-[10px] text-slate-400">{formatTime(sc.durationSec)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sağ Kontroller: Hız + Düzen + Tam Ekran */}
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() =>
                setLayoutMode((m) =>
                  LAYOUT_OPTIONS[(LAYOUT_OPTIONS.findIndex(o => o.id === m) + 1) % LAYOUT_OPTIONS.length].id,
                )
              }
              title="Sahne Düzenini Değiştir"
              className="hidden xl:inline-flex h-8 gap-1 px-2 text-xs text-slate-300 hover:bg-white/10"
            >
              <Layout className="h-3.5 w-3.5" />
              {LAYOUT_OPTIONS.find((o) => o.id === layoutMode)?.label}
            </Button>

            <div className="relative">
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label="Oynatma hızı" aria-expanded={speedMenuOpen} onClick={() => { setChapterPopoverOpen(false); setSpeedMenuOpen(p => !p); }}
                className="h-8 gap-1 border-white/15 bg-white/[0.04] px-2.5 text-xs text-slate-100 hover:bg-white/10"
              >
                <Sliders className="h-3.5 w-3.5" />
                {playbackSpeed}x
              </Button>
              {speedMenuOpen && (
                <div className="absolute bottom-10 right-0 z-50 w-24 rounded-xl border border-white/15 bg-[#091124] p-1 shadow-xl">
                  {SPEED_OPTIONS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => {
                        setPlaybackSpeed(sp);
                        setSpeedMenuOpen(false);
                      }}
                      className={`w-full rounded-lg px-2.5 py-1 text-left text-xs ${
                        playbackSpeed === sp ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-200 hover:bg-white/5'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              )}
            </div>

            <Button type="button" size="sm" variant="outline" aria-label="AI Koç"
              onClick={()=>openCoach()}
              className="h-9 gap-1 border-blue-400/40 bg-blue-500/15 px-2 text-xs text-blue-100 hover:bg-blue-600/40">
              <Send className="size-4"/><span className="hidden sm:inline">AI Koç</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={toggleFullscreen}
              title="Tam Ekran"
              className="h-8 w-8 p-0 text-slate-300 hover:bg-white/10"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </footer>

      {coach && <CoachDrawer material={{...material, material_type:'video', content:{}}} focus={coach.focus} injectedPrompt={coach.prompt} onClose={()=>setCoach(null)}/>}
      {/* Modallar */}
      {activeOverlay === 'wrapup' && (
        <LessonWrapUp
          title={studio.title}
          courseLabel={material.course || undefined}
          scenes={scenes}
          matchingPairs={matchingPairs}
          examQuestions={examQuestions}
          onCoach={(q,answered,choice)=>openCoach( answered ? 'Çözümdeki adımları ve en olası hatayı açıkla.' : 'Bu soru için bir başlangıç ipucu ver.',
            questionFocus({...q,type:'multiple_choice',topic:scenes[q.sceneIndex]?.title},answered,choice))}
          keyFacts={keyFacts}
          onClose={() => setActiveOverlay(null)}
          onReplayLesson={() => {
            setActiveOverlay(null);
            jumpToScene(0, 0, true);
          }}
          onJumpToScene={(idx) => {
            setActiveOverlay(null);
            jumpToScene(idx, 0, true);
          }}
          onDownloadNotes={handleDownloadNotes}
          onPrintNotes={handlePrintNotes}
        />
      )}

      {activeOverlay === 'map' && (
        <ConceptKnowledgeMap
          scenes={scenes}
          allTerms={allTerms}
          courseTitle={material.course || studio.title}
          onClose={() => setActiveOverlay(null)}
          onJumpToScene={(idx, timeSec) => {
            setActiveOverlay(null);
            jumpToScene(idx, timeSec || 0, true);
          }}
        />
      )}

      {activeOverlay === 'lab' && isEconomicsStudio && (
        <InteractiveEconomicsLab
          courseTitle={material.course || studio.title}
          onClose={() => setActiveOverlay(null)}
          onAskCoach={text=>{setActiveOverlay(null);openCoach(text);}}
        />
      )}

      {activeOverlay === 'srs' && (
        <SpacedRepetitionFlashcards
          materialId={material.id}
          scenes={scenes}
          keyFacts={keyFacts}
          onClose={() => setActiveOverlay(null)}
          onJumpToScene={(idx) => {
            setActiveOverlay(null);
            jumpToScene(idx, 0, true);
          }}
        />
      )}

      {activeOverlay === 'search' && (
        <SearchTranscriptModal
          scenes={scenes}
          onClose={() => setActiveOverlay(null)}
          onJumpTo={(idx, timeSec) => {
            setActiveOverlay(null);
            jumpToScene(idx, timeSec, true);
          }}
        />
      )}

      {activeOverlay === 'a11y' && (
        <AccessibilityDialog
          settings={a11y}
          onChange={setA11y}
          onClose={() => setActiveOverlay(null)}
        />
      )}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(studioTree, document.body) : studioTree;
};

export default NeuralVideoStudio;
