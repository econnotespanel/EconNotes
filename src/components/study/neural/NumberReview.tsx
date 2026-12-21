import { uncertainLine } from '@/lib/sourceReadability';
import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, ScanLine, Search, Sigma, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { originalFile, reviseNumbers } from '@/lib/studyReview';
import { numericLines, reviewHint, studyBody } from '@/lib/studyText';
import { previewStudyPage } from '@/lib/extractFile';
import type { ExtractedSourceItem } from '@/types/study';

type Props = {
  source: ExtractedSourceItem;
  disabled: boolean;
  onRevise?: (old: ExtractedSourceItem, revised: ExtractedSourceItem) => void;
};

function PageImage({ file, page }: { file: File; page: number }) {
  const [url, setUrl] = useState<string>();
  const [zoom, setZoom] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    if (/\.pdf$/i.test(file.name)) {
      void previewStudyPage(file, page, controller.signal).catch(() => undefined).then(result => {
        if (!controller.signal.aborted) setUrl(result || '');
      });
      return () => controller.abort();
    }
    const local = URL.createObjectURL(file);
    setUrl(local);
    return () => URL.revokeObjectURL(local);
  }, [file, page]);
  if (!url) return <p role="status" className="p-3 text-sm">{url === undefined
    ? 'Sayfa açılıyor…' : 'Önizleme açılamadı. Değeri kendi dosyandan kontrol edebilirsin.'}</p>;
  return <div className="relative min-w-0">
    <div className="max-h-[34dvh] overflow-auto rounded-xl border bg-white sm:max-h-[60dvh]">
      <img alt={'Kaynak dosya · Sayfa ' + page} src={url} className={zoom ? 'w-[220%] max-w-none' : 'w-full'} />
    </div>
    <button type="button" className="absolute right-2 top-2 rounded-lg border bg-background p-2 shadow"
      onClick={() => setZoom(!zoom)} aria-label={zoom ? 'Sayfayı küçült' : 'Sayfayı büyüt'}>
      {zoom ? <ZoomOut className="size-4"/> : <ZoomIn className="size-4"/>}
    </button>
  </div>;
}

export function NumberReview({ source, disabled, onRevise }: Props) {
  const [open, setOpen] = useState(false);
  const { omitted, rows } = useMemo(() => {
    const body = studyBody(source.text);
    const skipped = new Set(body.indexPages);
    return { omitted: body.omitted, rows: numericLines(source.text).filter(r => !r.page || !skipped.has(r.page)) };
  }, [source.text]);
  const [edits, setEdits] = useState(new Map<number, string>());
  const [index, setIndex] = useState(0);
  const flagged = useMemo(() => rows.filter(row => row.hint), [rows]);
  const excluded = rows.filter(row => row.excluded).length;
  const [alertsOnly, setAlertsOnly] = useState(excluded > 0);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const file = originalFile(source);
  const matches = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase('tr-TR');
    const filtered = alertsOnly ? flagged : rows;
    return keyword ? filtered.filter(row => (row.label + ' ' + row.line).toLocaleLowerCase('tr-TR').includes(keyword)) : filtered;
  }, [query, rows, flagged, alertsOnly]);
  const row = matches[index];
  const hint = row && (edits.has(row.index) ? reviewHint(edits.get(row.index)!) : row.hint);
  const scan = row && (row.page ? source.recoveredPages?.includes(row.page) : source.isScannedOcr);
  const change = (value: string) => {
    const next = new Map(edits);
    if (value === row.line && !row.excluded) next.delete(row.index);
    else next.set(row.index, value);
    setEdits(next);
    setError('');
  };
  const save = () => {
    try {
      onRevise?.(source, reviseNumbers(source, edits));
      setOpen(false);
      setEdits(new Map());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Düzeltme kaydedilemedi.');
    }
  };
  if (!omitted.length && !rows.length) return null;
  return <div className="min-w-0 rounded-2xl border border-primary/15 bg-primary/[.035]">
    {!!omitted.length && <p className="break-words px-3.5 py-2 text-xs leading-5 text-muted-foreground">
      Kapak ve liste satırları atlandı · {omitted.slice(0, 4).join(', ')}{omitted.length > 4 && '…'}
    </p>}
    {excluded > 0 && <p role="status" className="px-3.5 pt-3 text-xs font-medium leading-5 text-amber-900 dark:text-amber-200">
      {excluded} satır net okunamadığı için çalışmaya alınmadı. Satırları dosyanla karşılaştırıp düzeltebilirsin.
    </p>}
    {!!rows.length && <Dialog open={open} onOpenChange={setOpen}>
      <button type="button" disabled={disabled} onClick={() => setOpen(true)}
        className="flex w-full min-w-0 items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-primary">
        <span className="shrink-0 rounded-xl bg-primary/10 p-2 text-primary"><Sigma className="size-5"/></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{excluded ? 'Okuma kontrolü' : 'Sayısal kontrol'} · {rows.length} satır</span>
          <span className="block truncate text-xs text-muted-foreground">{source.name} · {flagged.length ? flagged.length + " satırı gözden geçir" : source.isScannedOcr
            ? 'Görselden okunan değerleri kontrol et' : 'Formülleri ve değerleri incele'}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground"/>
      </button>
      <DialogContent className={file ? 'sm:max-w-4xl' : 'sm:max-w-xl'} onOpenAutoFocus={e => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{excluded ? 'Okuma kontrolü' : 'Sayısal kontrol'}</DialogTitle>
          <DialogDescription className="break-words">{source.name} · Düzeltmeler defterdeki metne uygulanır. Asıl dosya ve önceki çalışmalar korunur.</DialogDescription>
        </DialogHeader>
        <div className={file ? 'grid min-w-0 gap-4 sm:grid-cols-2' : 'min-w-0'}>
          {file && row && <PageImage key={row.page || 1} file={file} page={row.page || 1}/>}
          <div className="min-w-0 space-y-3">
            <label className="flex min-w-0 items-center gap-2 rounded-xl border bg-background px-3 focus-within:ring-2 focus-within:ring-primary">
              <Search className="size-4 shrink-0 text-muted-foreground"/>
              <input type="search" aria-label="Sayısal satır ara" value={query} onChange={e => {
                setQuery(e.target.value);
                setIndex(0);
              }} placeholder="Örn. 0,75 veya Sayfa 3" className="h-10 min-w-0 flex-1 bg-transparent outline-none sm:text-sm"/>
            </label>
            {!!flagged.length && <button type="button" aria-pressed={alertsOnly}
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-900 dark:text-amber-200"
              onClick={() => { setIndex(0); setQuery(''); setAlertsOnly(!alertsOnly); }}>
              {alertsOnly ? 'Tüm satırları göster' : 'Kontrol önerilenler (' + flagged.length + ')'}
            </button>}
            {row ? <>
              <div className="flex items-center justify-between gap-2 text-xs font-medium">
                <span className="flex items-center gap-1 text-primary"><ScanLine className="size-4"/>{row.label}{scan && ' · Görselden okundu'}</span>
                <span aria-live="polite" className="tabular-nums">{index + 1} / {matches.length}</span>
              </div>
              <label className="block text-xs font-semibold">Okunan satır
                <textarea key={row.index} rows={4} spellCheck={false} readOnly={!onRevise}
                  value={edits.get(row.index) ?? row.line} onChange={e => change(e.target.value)}
                  className="mt-1.5 w-full resize-y rounded-xl border bg-background p-3 font-mono text-base font-normal leading-relaxed focus-visible:ring-2 focus-visible:ring-primary"/>
              </label>
              {hint && <p role="status" className="text-xs leading-5 text-amber-900 dark:text-amber-200">{hint}</p>}
              {row.excluded && !uncertainLine(row.line) && !edits.has(row.index) && onRevise && <button type="button" className="text-xs font-semibold text-primary"
                onClick={() => change(row.line)}>Kaynakla aynı olduğunu doğruladım</button>}
              {edits.has(row.index) && <button type="button" className="flex items-center gap-1 text-xs text-primary" onClick={() => {
                const next = new Map(edits);
                next.delete(row.index);
                setEdits(next);
                setError('');
              }}>
                <Undo2 className="size-4"/> Bu satırı geri al
              </button>}
              <div className="flex items-center justify-between gap-2">
                <Button type="button" variant="outline" disabled={index === 0} onClick={() => setIndex(index - 1)}>Önceki</Button>
                <Button type="button" variant="outline" disabled={index + 1 >= matches.length} onClick={() => setIndex(index + 1)}>Sonraki</Button>
              </div>
            </> : <p className="text-sm text-muted-foreground" role="status">Eşleşme bulunamadı.</p>}
          </div>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3">
          <Button type="button" variant="ghost" onClick={() => { setEdits(new Map()); setError(''); setOpen(false); }}>
            {edits.size ? 'Vazgeç' : 'Bitti'}
          </Button>
          {!!edits.size && <Button type="button" disabled={disabled} onClick={save}>Kaydet ({edits.size})</Button>}
        </div>
      </DialogContent>
    </Dialog>}
  </div>;
}
