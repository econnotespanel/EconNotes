import { studyBody } from '@/lib/studyText';
import { useDeferredValue, useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { foldTurkishToAscii } from '@/lib/courseDetector';
import { readPages } from '@/lib/studyReading';
import type { ExtractedSourceItem } from '@/types/study';

export function NotePreview({ source, topics, choose }: {
  source: ExtractedSourceItem;
  topics: string[];
  choose: (prompt: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const query = useDeferredValue(foldTurkishToAscii(filter.trim()));
  const allPages = useMemo(() => readPages(source), [source]);
  const pages = useMemo(() => allPages.flatMap(page => {
    const { text } = studyBody(page.text);
    return text ? [{ ...page, text }] : [];
  }), [allPages]);
  const total = source.totalPagesInFile || allPages.length;
  const label = pages[0]?.kind === 'Slayt' ? 'slayt' : 'sayfa';
  const recovered = useMemo(() => {
    const numbers = new Set(source.recoveredPages);
    return pages.filter(p => numbers.has(p.number)).length;
  }, [source, pages]);
  const info = [allPages.length ? allPages.length + '/' + total + ' ' + label : '',
    source.wordCount.toLocaleString('tr-TR') + ' kelime',
    recovered ? recovered + ' ' + label + ' görselden okundu' : source.isScannedOcr ? 'Görselden okundu' : '']
    .filter(Boolean).join(' · ');

  const choices = useMemo(() => {
    if (!open) return [];
    if (!pages.length) return topics.filter(t => t.length >= 4 && t.length <= 70 && !/["“”]/.test(t)).map(t => ({
      label: 'Konu', excerpt: t, prompt: '“' + t + '” hakkında ayrıntılı ders notu ve 3 klasik soru hazırla.',
    }));
    return pages.flatMap(page => {
      const title = page.kind + ' ' + page.number;
      if (/^\d+$/.test(query) && page.number !== Number(query)) return [];
      const position = !query || query === String(page.number) || query === foldTurkishToAscii(title)
        ? 0 : foldTurkishToAscii(page.text).indexOf(query);
      if (position < 0) return [];
      const start = Math.max(0, position - 16);
      const excerpt = start ? '…' + page.text.slice(start, start + 90)
        : page.text.replace(/^#+\s*/, '').slice(0, 90).split('\n')[0];
      return [{ label: title, excerpt, prompt: title + ' için ayrıntılı ders notu ve 3 klasik soru hazırla.' }];
    });
  }, [open, pages, topics, query]);

  return <details className="mt-3 rounded-2xl border border-primary/15 bg-primary/[0.035] text-sm"
    onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer rounded-2xl px-3.5 py-3 font-semibold text-primary">
      Notuna göz at <span className="ml-1 text-xs font-normal text-muted-foreground">{info}</span>
    </summary>
    {open && <>
      {pages.length > 4 && <div className="px-3 pb-2">
        <input type="search" value={filter} onChange={e => setFilter(e.target.value)}
          placeholder={'Kavram veya ' + label + ' numarası ara'} aria-label="Not içinde ara"
          className="h-10 w-full rounded-xl border bg-background px-3 text-base focus-visible:ring-2 focus-visible:ring-primary sm:text-sm"/>
      </div>}
      {choices.length ? <>
        <p className="px-3.5 pb-1.5 text-xs leading-relaxed text-muted-foreground">
          Bir bölüm seçerek isteğini düzenleyebilirsin.
          {pages.length >= 4 && (' Örneğin “' + pages[0].number + '. ' + (label === 'sayfa' ? 'sayfayı' : 'slaytı') + ' özetle”.')}
        </p>
        <div className="max-h-44 overflow-auto overscroll-contain px-1.5 pb-1.5">
          {choices.map(({ label, excerpt, prompt }, i) => (
            <button key={i} type="button" onClick={() => choose(prompt)}
              className="flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left hover:bg-primary/10">
              <span className="shrink-0 text-xs font-semibold text-primary">{label}</span>
              <span className="min-w-0 flex-1 truncate text-[13px]">{excerpt}</span>
              <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </div>
      </> : <p role="status" className="px-3.5 pb-3 text-xs text-muted-foreground">
        {query ? 'Eşleşme bulunamadı. Başka bir kelime dene.' : 'Tam metni “Notu oku” sekmesinden inceleyebilirsin.'}
      </p>}
    </>}
  </details>;
}
