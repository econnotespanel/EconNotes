import { ArrowRight, BookOpen, ClipboardPaste, FileUp, FolderOpen, MessageSquareText, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ExtractedSourceItem } from '@/types/study';
import { unreadableNote } from '@/lib/sourceReadability';
import { Button } from '@/components/ui/button';

export type Entry = 'choose' | 'chat' | 'advanced';
const actions = [
  ['upload', FileUp, 'Dosya yükle', 'PDF, Word, PowerPoint, metin veya fotoğraf'],
  ['notes', FolderOpen, 'EconNotes’tan seç', 'Ders arşivi ve kendi notların'],
  ['paste', ClipboardPaste, 'Metin yapıştır', 'Kopyaladığın ders notuyla başla'],
] as const;

export function StudyStart({ entry, onEntryChange, sources, openSource, children, busy }: {
  entry: Entry;
  onEntryChange?: (next: Entry) => void;
  sources: ExtractedSourceItem[];
  openSource: (tab: 'notes' | 'upload' | 'paste') => void;
  children: ReactNode;
  busy: boolean;
}) {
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
        <Button disabled={busy} variant="ghost" size="sm" className="gap-1 text-xs" onClick={() => onEntryChange?.('advanced')}>
          Tüm araçlar <ArrowRight className="size-3.5"/>
        </Button>
      </div>
      {choosing ? (
        <section className="mx-auto max-w-lg py-[5dvh] text-center sm:py-[8dvh]">
          <div className="relative mx-auto mb-5 grid size-16 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
            <BookOpen className="size-8" strokeWidth={1.7} />
            <span className="absolute -bottom-1.5 -right-2 grid size-8 place-items-center rounded-xl border-2 border-background bg-emerald-100 text-emerald-800"><MessageSquareText className="size-4" /></span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Hangi notla çalışalım?</h1>
          <p className="mb-6 mt-2 text-sm text-muted-foreground">Önce notunu seç, sonra ne hazırlamamı istediğini yaz.</p>
          <div className="grid gap-3">
            {actions.map(([id, Icon, label, hint]) => (
              <button type="button" key={id} onClick={() => openSource(id)}
                className="group flex items-center gap-3 rounded-2xl border bg-card p-3.5 text-left shadow-sm transition-colors first:border-primary/30 first:bg-primary/5 hover:border-primary focus-visible:ring-2 sm:gap-4 sm:p-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" /></span>
                <span className="grow space-y-0.5"><strong className="block text-sm">{label}</strong><span className="block text-xs text-muted-foreground">{hint}</span></span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
              </button>
            ))}
          </div>
          {canResume && <Button className="mt-5 max-w-full" variant="ghost" onClick={() => onEntryChange?.('chat')}>
            <span className="truncate">Seçili notla devam et · {names}</span>
          </Button>}
        </section>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onEntryChange?.('choose')}>Not değiştir</Button>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{names}</span>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => openSource('upload')}>+ Not ekle</Button>
          </div>
          {sources.map(src => src.unreadablePages?.length ? <p key={src.id} role="status" className="rounded-xl bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            {src.name} · Eksik veya az metin içeren sayfalar {src.unreadablePages.join(', ')}. Bu sayfaları ayrıca yükleyebilirsin.
          </p> : null)}
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">Okunan metni kontrol et</summary>
            <div className="mt-2 max-h-44 space-y-3 overflow-auto rounded-xl border p-3">
              {sources.map(src => <div key={src.id}><strong>{src.name}</strong>
                <p className="whitespace-pre-wrap break-words">{src.text.slice(0, 2000)}{src.text.length > 2000 && '…'}</p></div>)}
            </div>
          </details>
          <div className="h-[clamp(410px,calc(100dvh-255px),800px)]">{children}</div>
        </>
      )}
    </div>
  );
}
