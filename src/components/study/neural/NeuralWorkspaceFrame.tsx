import { useEffect, useState } from 'react';
import { damagedStudyMaterial } from '@/lib/studySavedText';
import { ArrowLeft, Bot, Expand, Flag, Maximize2, Minimize2, PanelRightClose, PanelRightOpen, Shrink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Focus, Prompt } from '@/lib/studyCoachFocus';
import { cn } from '@/lib/utils';
import type { CoachMode, MaterialType, StudyMaterial } from '@/types/study';
import { CoachDrawer, NeuralCoachPanel } from './NeuralCoachPanel';
import { NeuralFlashcardWorkspace } from './NeuralFlashcardWorkspace';
import { NeuralQuizWorkspace } from './NeuralQuizWorkspace';
import { NeuralSummaryWorkspace } from './NeuralSummaryWorkspace';
import {
  STUDIO_BADGE_COURSE,
  STUDIO_BTN_GHOST,
  STUDIO_BTN_SECONDARY,
} from './studioDesign';

interface NeuralWorkspaceFrameProps {
  viewer?:string;
  onReplaceNote?: () => void;
  material: StudyMaterial;
  onBack: () => void;
  onConvertTo: (targetType: MaterialType) => void;
  convertingTo: MaterialType | null;
  onExpandSection: (sectionIdx: number) => Promise<void>;
  expandingSectionIdx: number | null;
  onRegenerateDeep: () => Promise<void>;
  isRegenerating: boolean;
  onSaveToAccount?: (material: StudyMaterial) => Promise<void>;
  isSavingToAccount?: boolean;
  focusMode?: boolean;
  onToggleFocusMode?: () => void;
  isBrowserFullscreen?: boolean;
  onToggleBrowserFullscreen?: () => void;
  onRecordProgress: (score: number, total: number) => Promise<void> | void;
  onReportIssue: () => void;
}

export function NeuralWorkspaceFrame({
  viewer,
  material,
  onReplaceNote,
  onBack,
  onConvertTo,
  convertingTo,
  onExpandSection,
  expandingSectionIdx,
  onRegenerateDeep,
  isRegenerating,
  onSaveToAccount,
  isSavingToAccount,
  focusMode = false,
  onToggleFocusMode,
  isBrowserFullscreen = false,
  onToggleBrowserFullscreen,
  onRecordProgress,
  onReportIssue,
}: NeuralWorkspaceFrameProps) {
  const [coachOpen, setCoachOpen] = useState(false);
  const [injectedPrompt, setInjectedPrompt] = useState<Prompt | null>(null);
  const [focus,setFocus]=useState<Focus>();
  const activeStem = focus?.text.split('\n')[0];
  useEffect(() => { setInjectedPrompt(null); }, [activeStem, material.id]);
  useEffect(() => {
    if (material.material_type !== 'quiz') setFocus(undefined);
    setCoachOpen(false);
  }, [material.id,material.material_type]);
  const [wide,setWide]=useState(()=>window.matchMedia('(min-width: 1024px)').matches);
  useEffect(()=>{
    const media=window.matchMedia('(min-width: 1024px)');
    const update=()=>setWide(media.matches);
    media.addEventListener?.('change',update);
    return ()=>media.removeEventListener?.('change',update);
  },[]);
  const closeCoach=()=>{setCoachOpen(false);setInjectedPrompt(null);};

  // Older records may contain a corrupted PDF text layer. Preserve the record but
  // give the reader a recovery path instead of presenting it as a valid summary.
  if (damagedStudyMaterial(material)) {
    const c = material.content;
    const text = [c.overview, ...(c.sections || []).flatMap(s => [s.heading, s.content]),
      c.videoScript, ...(c.keyPoints || []), ...(c.cards || []).flatMap(card => [card.front, card.back]),
      ...(c.questions || []).flatMap(q => [q.question, ...(q.options || []), q.sampleAnswer, q.explanation])].filter(Boolean).join('\n\n');
    return <section role="alert" className="mx-auto mt-10 max-w-lg space-y-4 rounded-2xl border bg-card p-6">
      <h1 className="text-lg font-bold">Bu kayıtta okuma hataları var</h1>
      <p className="text-sm text-muted-foreground">Bu kayıt yeni çalışmalarda kullanılmayacak. Notu yeniden yükle ve işaretli satırları dosyayla karşılaştır. Eski kaydın korunur.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={onReplaceNote || onBack}>Not seçimine dön</Button>
        <Button variant="outline" onClick={onBack}>Geri dön</Button>
      </div>
      {text && <details><summary className="cursor-pointer text-sm">Eski metni göster</summary>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed">{text}</p>
      </details>}
    </section>;
  }

  const handleAskCoach = (prompt: string, mode?: CoachMode, context?: Focus) => {
    setCoachOpen(true);
    setInjectedPrompt({ id: Date.now(), text: prompt, mode, focus:context });
  };

  return (
    <div className="neural-shell min-w-0 space-y-5 p-3 sm:p-5 lg:p-6">
      {/* Unified Minimalist Workspace Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card px-4 py-3 shadow-sm">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onBack}
            className={cn(STUDIO_BTN_SECONDARY, 'shrink-0 gap-1.5')}
          >
            <ArrowLeft className="h-4 w-4" />
            Stüdyoya Dön
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-foreground sm:text-base">
              {material.title}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span className={STUDIO_BADGE_COURSE}>
                {material.course || (material.material_type === 'quiz' ? 'Deneme sınavı' : 'Ders Notu')}
              </span>
              {Number.isFinite(Date.parse(material.created_at)) && <span>{new Date(material.created_at).toLocaleDateString('tr-TR')}</span>}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onToggleFocusMode && (
            <Button
              type="button"
              variant={focusMode ? 'default' : 'outline'}
              size="sm"
              onClick={onToggleFocusMode}
              className={cn(
                'h-9 gap-1.5 rounded-full px-3 text-xs font-semibold',
                focusMode
                  ? 'bg-gradient-to-r from-[#0b2a6e] to-[#1d63ed] text-white'
                  : STUDIO_BTN_SECONDARY,
              )}
            >
              {focusMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{focusMode ? 'Odaktan Çık' : 'Odak Modu'}</span>
            </Button>
          )}
          {onToggleBrowserFullscreen && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onToggleBrowserFullscreen}
              className={cn(STUDIO_BTN_GHOST, 'hidden gap-1 sm:inline-flex')}
            >
              {isBrowserFullscreen ? <Shrink className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" className="gap-1 lg:hidden"
            onClick={()=>{setInjectedPrompt(null);setCoachOpen(true);}}><Bot className="size-4"/>AI Koç</Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => coachOpen ? closeCoach() : setCoachOpen(true)}
            className={cn(STUDIO_BTN_SECONDARY, 'hidden gap-1.5 lg:inline-flex')}
          >
            {coachOpen ? (
              <PanelRightClose className="h-4 w-4 text-primary" />
            ) : (
              <PanelRightOpen className="h-4 w-4 text-primary" />
            )}
            {coachOpen ? 'Koçu kapat' : 'AI Koç'}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onReportIssue}
            className={cn(STUDIO_BTN_GHOST, 'gap-1.5')}
          >
            <Flag className="h-4 w-4" />
            <span className="hidden sm:inline">Bildir</span>
          </Button>
        </div>
      </header>

      {/* Main 12-Col Content + Coach */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={coachOpen ? 'min-w-0 lg:col-span-8' : 'min-w-0 lg:col-span-12'}>
          {material.material_type === 'summary' && (
            <NeuralSummaryWorkspace
              material={material}
              onConvertTo={onConvertTo}
              convertingTo={convertingTo}
              onExpandSection={onExpandSection}
              expandingSectionIdx={expandingSectionIdx}
              onRegenerateDeep={onRegenerateDeep}
              isRegenerating={isRegenerating}
              onSaveToAccount={onSaveToAccount}
              isSavingToAccount={isSavingToAccount}
              onAskCoach={handleAskCoach}
            />
          )}
          {material.material_type === 'quiz' && (
            <NeuralQuizWorkspace viewer={viewer} onFocusChange={setFocus}
              material={material}
              onRecordProgress={onRecordProgress}
              onAskCoach={handleAskCoach}
            />
          )}
          {material.material_type === 'flashcards' && (
            <NeuralFlashcardWorkspace
              material={material}
              onRecordProgress={onRecordProgress}
              onAskCoach={handleAskCoach}
            />
          )}
        </div>

        {coachOpen && !wide && <CoachDrawer material={material} injectedPrompt={injectedPrompt} focus={focus} onClose={closeCoach}/>}
        {coachOpen && wide && (
          <aside className="hidden min-w-0 lg:col-span-4 lg:block">
            <div className="sticky top-20">
              <NeuralCoachPanel material={material} injectedPrompt={injectedPrompt} focus={focus} key={activeStem || injectedPrompt?.focus?.text || material.id} />
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
