import { ExternalStudy } from './ExternalStudy';
import { PageReview } from './PageReview';
import { originalFile } from '@/lib/studyReview';
import { CoursePlan, type AssignCourse } from './CoursePlan';
import { NumberReview } from './NumberReview';
import { ArrowRight, BarChart3, ClipboardPaste, FileUp, FolderOpen, Loader2, Sparkles, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { readStudyFiles } from '@/lib/studySourceProcessor';
import { cn } from '@/lib/utils';
import type { ExtractedSourceItem } from '@/types/study';
import { unreadableNote } from '@/lib/sourceReadability';
import { Button } from '@/components/ui/button';

export type Entry = 'choose' | 'chat' | 'advanced';
function StudyIllustration() {
  return <svg aria-hidden="true" viewBox="0 0 240 120" className="mx-auto h-24 w-48 sm:h-28 sm:w-56" fill="none">
    <ellipse cx="121" cy="107" rx="79" ry="7" fill="#4f80fd" opacity=".12"/>
    <g transform="rotate(-13 97 66)">
      <rect x="66" y="22" width="66" height="80" rx="10" fill="#719aff"/>
      <rect x="70" y="27" width="59" height="70" rx="7" fill="#dce9ff"/>
    </g>
    <g transform="rotate(9 139 61)">
      <rect x="99" y="12" width="68" height="89" rx="10" fill="#1947b6"/>
      <rect x="95" y="10" width="68" height="89" rx="10" fill="#2863f3"/>
      <rect x="101" y="15" width="56" height="78" rx="7" fill="white"/>
      <g strokeLinecap="round" strokeWidth="4">
        <path d="M111 28h24" stroke="#2863f3"/>
        <path d="M111 38h34m-34 8h29m-29 8h36m-36 28h36" stroke="#d4e2ff"/>
        <path d="m111 74 10-9 9 6 15-12" stroke="#14b8a6" strokeLinejoin="round"/>
      </g>
    </g>
    <path d="M153 57h27a12 12 0 0 1 12 12v9a12 12 0 0 1-12 12h-12l-11 9v-9h-4a12 12 0 0 1-12-12v-9a12 12 0 0 1 12-12" fill="#0e9c91" stroke="#ecfdfb" strokeWidth="3"/>
    {[157,167,177].map(cx => <circle key={cx} cx={cx} cy="74" r="2.6" fill="white"/>)}
    <path d="M51 27q1 11 12 12-11 1-12 12-1-11-12-12 11-1 12-12" fill="#f59e0b"/>
    <path d="M188 14q1 9 10 10-9 1-10 10-1-9-10-10 9-1 10-10" fill="#6792ff"/>
    <circle cx="40" cy="78" r="3.5" fill="#65cabb"/><circle cx="205" cy="50" r="3" fill="#fbbf24"/>
  </svg>;
}

export function StudyStart({ onPersonal, entry, onEntryChange, sources, openSource, children, busy, onImport, onRevise, assignCourse }: {
  onPersonal?:()=>void;
  assignCourse?: AssignCourse;
  onRevise?: (old: ExtractedSourceItem, revised: ExtractedSourceItem) => void;
  onImport?: (items: ExtractedSourceItem[]) => Promise<void> | void;
  entry: Entry;
  onEntryChange?: (next: Entry) => void;
  sources: ExtractedSourceItem[];
  openSource: (tab: 'notes' | 'upload' | 'paste') => void;
  children: ReactNode;
  busy: boolean;
}) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [reading, setReading] = useState<{ status: string; pct: number } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const version = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const [reviewFiles, setReviewFiles] = useState<File[]>([]);
  const [partial, setPartial] = useState<ExtractedSourceItem[]>([]);
  const cancelImport = useCallback(() => {
    version.current++;
    controller.current?.abort();
    controller.current = null;
  }, []);
  useEffect(() => {
    setReading(null);
    setError('');
    setPartial([]);
    setReviewFiles([]);
    return cancelImport;
  }, [entry, cancelImport]);
  const locked = busy || (entry === 'choose' && !!reading);

  async function importFiles(files: File[]) {
    if (!onImport || !files.length || locked) return;
    setError('');
    setPartial([]);
    setReviewFiles([]);
    const request = ++version.current;
    const reader = new AbortController();
    controller.current = reader;
    setReading({ status: 'Dosya hazırlanıyor…', pct: 0 });
    try {
      const { items, failed, reviewFiles: rejected } = await readStudyFiles(files, true, reader.signal, progress => {
        if (request === version.current) setReading(progress);
      });
      if (request !== version.current) return;
      if (failed.length) {
        setPartial(items);
        setReviewFiles(rejected || []);
        setError(failed.join('\n'));
        return;
      }
      await onImport(items);
    } catch (err) {
      if (request === version.current) setError(err instanceof Error ? err.message : 'Dosya okunamadı.');
    } finally {
      if (request === version.current) {
        setReading(null);
        controller.current = null;
      }
    }
  }

  const choosing = entry === 'choose' || !sources.length;
  const names = sources.map(s => s.name).join(' · ');
  const canResume = choosing && sources.length > 0 && sources.every(s =>
    !!s.text?.trim() && !unreadableNote(s.text) && !/\[(?:Taranmış PDF|Görsel Ders Notu:|Ses Kaydı:)/iu.test(s.text));
  return (
    <div className="mx-auto w-full max-w-3xl space-y-3 px-1 py-2 sm:px-4">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold tracking-tight">
          <Sparkles className="size-5 text-primary" /> AI Çalışma Stüdyosu
        </span>
        <Button disabled={locked} variant="ghost" size="sm" className="gap-1 text-xs" onClick={() => onEntryChange?.('advanced')}>
          Tüm araçlar <ArrowRight className="size-3.5"/>
        </Button>
      </div>
      {!choosing && onPersonal && <button type="button" disabled={locked} onClick={onPersonal} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-primary/20 bg-primary/[.04] px-3 text-sm font-semibold text-primary">
        Kişisel çalışma <ArrowRight className="size-4"/>
      </button>}
      {choosing ? (
        <section className="mx-auto max-w-xl py-[3dvh] text-center sm:py-[5dvh]">
          <StudyIllustration />
          <h1 className="mt-4 text-[26px] font-bold tracking-tight sm:text-[34px]">Hangi notla çalışalım?</h1>
          <p className="mx-auto mb-6 mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">Notunu ekle. Sonra kendi cümlelerinle ne çalışmak istediğini yaz.</p>
          {onImport && <input type="file" multiple hidden ref={picker} aria-label="Ders dosyaları"
            accept=".pdf,.pptx,.docx,.txt,.md,.jpg,.jpeg,.png,.webp"
            onChange={event => {
              const files = Array.from(event.currentTarget.files || []);
              event.currentTarget.value = '';
              void importFiles(files);
            }}/>}
          <div className="space-y-3">
            <div className={cn('relative overflow-hidden rounded-[22px] border-2 border-dashed transition-colors',
              dragging ? 'border-primary bg-primary/15' : 'border-primary/30 bg-primary/[0.035] hover:border-primary/70 hover:bg-primary/[0.06]')}
              onDragOver={event => { event.preventDefault(); if (!locked && onImport) setDragging(true); }}
              onDragLeave={event => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
              onDrop={event => {
                event.preventDefault();
                setDragging(false);
                void importFiles(Array.from(event.dataTransfer.files));
              }}>
              {reading && <div role="status" className="space-y-3 px-5 py-6 text-left">
                <div className="flex items-center gap-2">
                  <Loader2 className="size-5 shrink-0 animate-spin text-primary"/>
                  <span className="flex-1 text-sm font-semibold">{reading.status}</span>
                  <button type="button" className="flex items-center gap-1 rounded-lg border bg-card px-2 py-1.5 text-xs" onClick={() => { cancelImport(); setReading(null); }}>
                    <X className="size-3.5"/>Vazgeç
                  </button>
                </div>
                <progress aria-label="Notu okuma" className="h-2 w-full overflow-hidden rounded-full accent-primary" value={reading.pct} max={100}/>
              </div>}
              <button type="button" hidden={!!reading} disabled={locked} onClick={() => onImport ? picker.current?.click() : openSource('upload')}
                className="flex w-full flex-col items-center gap-2.5 rounded-[20px] [&[hidden]]:hidden px-4 py-6 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
                <span className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-sm">
                  <FileUp className="size-5"/>{dragging ? 'Buraya bırak' : 'Dosya yükle'}
                </span>
                <span className="text-xs leading-5 text-muted-foreground">
                  {onImport && <span className="hidden sm:inline">Dosyanı sürükleyip bırakabilirsin · </span>}PDF, Word, PowerPoint, metin veya görsel
                </span>
              </button>
            </div>
            {error && <p role="alert" className="whitespace-pre-line break-words rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-left text-sm text-destructive">{error}</p>}
            {reviewFiles.map((file,i) => <PageReview key={i} file={file} disabled={locked} onApply={async item => {
              const next = [...partial, item];
              if (reviewFiles.length === 1) await onImport?.(next);
              else {
                setPartial(next);
                setReviewFiles(reviewFiles.filter(f => f !== file));
                setError(error.split('\n').filter(line => !line.startsWith(file.name + ' · ')).join('\n'));
              }
            }}/>)}
            {!!partial.length && <Button disabled={locked} onClick={async () => {
              try { await onImport?.(partial); }
              catch (err) { setError(err instanceof Error ? err.message : 'Not eklenemedi.'); }
            }}>Okunan {partial.length} dosyayla devam et</Button>}
            <div className="grid grid-cols-2 gap-3">
              {([['notes', FolderOpen, 'EconNotes’tan seç'], ['paste', ClipboardPaste, 'Metin yapıştır']] as const).map(([id, Icon, label]) => (
                <button type="button" key={id} disabled={locked} onClick={() => openSource(id)}
                  className="flex min-h-16 flex-col items-center justify-center gap-2 rounded-2xl border bg-card p-3 text-[13px] font-semibold shadow-sm transition-colors hover:border-primary/60 hover:text-primary disabled:opacity-50 sm:flex-row sm:text-sm">
                  <Icon className="size-5 text-primary"/>{label}
                </button>
              ))}
            </div>
          </div>
          {onImport && <div className="mt-3"><ExternalStudy onImport={onImport} busy={locked} /></div>}
          {onPersonal && <button type="button" disabled={locked} onClick={onPersonal} className="mt-3 flex w-full items-center gap-3 rounded-2xl border bg-card p-4 text-left text-sm font-semibold transition-colors hover:border-primary/60">
            <BarChart3 className="size-5 shrink-0 text-primary"/><span className="flex-1">Kişisel çalışma<span className="block text-xs font-normal text-muted-foreground">Profil, geçmiş sınavlar, sözlü ve akıllı tahta</span></span>
            <ArrowRight className="size-4 text-primary"/>
          </button>}
          {canResume && <Button disabled={locked} className="mt-5 max-w-full" variant="ghost" onClick={() => onEntryChange?.('chat')}>
            <span className="truncate">Seçili notla devam et · {names}</span>
          </Button>}
        </section>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" disabled={locked} onClick={() => onEntryChange?.('choose')}>Not değiştir</Button>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{names}</span>
            <Button size="sm" variant="outline" disabled={locked} onClick={() => openSource('upload')}>+ Not ekle</Button>
          </div>
          {assignCourse && sources.map(src => <CoursePlan key={src.id} source={src} disabled={locked}
            assign={assignCourse} multiple={sources.length > 1} />)}
          {sources.filter(src => src.kind === 'file').map(src => {
            const file = originalFile(src);
            return <div key={src.id} className="space-y-2">
              <NumberReview source={src} disabled={locked} onRevise={onRevise} />
              {file && onRevise && (src.isScannedOcr || !!src.unreadablePages?.length) && <PageReview file={file}
                source={src} disabled={locked} onApply={item => onRevise(src, item)}/>}
            </div>;
          })}
          {sources.map(src => {
            const warnings = (src.extractionWarnings || []).filter(w => !src.unreadablePages?.length ||
              !/^(PDF içinde okunabilir|Sunumda yalnızca)/.test(w));
            if (!warnings.length && !src.unreadablePages?.length) return null;
            return <div key={src.id} role="status" className="space-y-1 break-words rounded-xl bg-amber-500/10 p-3 text-xs leading-5 text-amber-900 dark:text-amber-200">
              {sources.length > 1 && <strong>{src.name}</strong>}
              {!!src.unreadablePages?.length && <details open={src.unreadablePages.length <= 8}>
                <summary className="cursor-pointer font-semibold">{src.unreadablePages.length} sayfa veya slayt okunamadı</summary>
                <p>Çalışmaya dahil edilmeyen bölümleri ayrıca yükleyebilirsin.</p>
                <p className="max-h-16 overflow-auto">{src.unreadablePages.join(', ')}</p>
              </details>}
              {warnings.map(w => <p key={w}>{w}</p>)}
            </div>;
          })}
          <div className="h-[clamp(410px,calc(100dvh-285px),800px)] lg:h-[clamp(440px,calc(100dvh-255px),800px)]">{children}</div>
        </>
      )}
    </div>
  );
}
