import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, BookOpen, ChevronDown, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  personalReading,
  searchReadings,
  contributorsLink,
  licenseLink,
  findBooks,
  type Goal,
  type Reading,
} from '@/lib/studyDiscovery';
import type { ExtractedSourceItem } from '@/types/study';

const field = 'min-h-11 min-w-0 rounded-xl border bg-background px-3 text-base sm:text-sm';
type Props = { busy: boolean; onImport: (items: ExtractedSourceItem[]) => void | Promise<void> };

export function ExternalStudy({ busy, onImport }: Props) {
  const [initial] = useState(() => new URLSearchParams(window.location.search).get('konu'));
  const [query, setQuery] = useState(initial?.slice(0, 96) || '');
  const local = query.trim().length >= 3 ? findBooks(query) : [];
  const [goal, setGoal] = useState<Goal>('İleri analiz');
  const [online, setOnline] = useState<Reading[]>([]);
  const results = [...local, ...online];
  const [selected, select] = useState<Reading>();
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const current = useRef<AbortController>();
  useEffect(
    () => () => {
      current.current?.abort();
      current.current = undefined;
    },
    [],
  );
  const reset = () => {
    current.current?.abort();
    current.current = undefined;
    setLoading(false);
    setNotice('');
    setOnline([]);
    select(undefined);
  };
  const run = async (englishOnly = false) => {
    if (query.trim().length < 3 || busy || saving || loading) return;
    if (!englishOnly) reset();
    const controller = new AbortController();
    current.current = controller;
    setLoading(true);
    setNotice('');
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    try {
      let found = await searchReadings(query, englishOnly ? 'en' : 'tr', controller.signal);
      if (!englishOnly && !found.length && !controller.signal.aborted) {
        found = await searchReadings(query, 'en', controller.signal);
      }
      if (current.current !== controller || controller.signal.aborted) return;
      setOnline((previous) =>
        englishOnly ? [...previous.filter((r) => r.origin === 'tr'), ...found] : found,
      );
      if (!found.length)
        setNotice(
          englishOnly
            ? 'İngilizce sonuç bulunamadı.'
            : 'İnternette uygun sonuç bulunamadı. Daha kısa bir konu adı dene.',
        );
    } catch {
      if (current.current === controller) setNotice('İnternet araması tamamlanamadı. Tekrar deneyebilirsin.');
    } finally {
      window.clearTimeout(timeout);
      if (current.current === controller) {
        if (controller.signal.aborted) setNotice('Arama zaman aşımına uğradı. Tekrar deneyebilirsin.');
        current.current = undefined;
        setLoading(false);
      }
    }
  };
  const save = async () => {
    if (!selected || saving || busy) return;
    setSaving(true);
    try {
      await onImport([personalReading(selected, goal)]);
    } catch {
      setNotice('Not eklenemedi. Başka bir kaynak seçebilir veya yeniden deneyebilirsin.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <details
      open={initial !== null}
      onToggle={(e) => {
        if (!e.currentTarget.open) reset();
      }}
      className="group rounded-2xl border bg-card text-left"
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4 text-sm font-semibold">
        <BookOpen className="size-5 shrink-0 text-primary" />
        <span className="flex-1">
          Notunu bulamadın mı?
          <span className="block text-xs font-normal text-muted-foreground">
            Dış kaynaktan kişisel not oluştur
          </span>
        </span>
        <ChevronDown className="size-4 group-open:rotate-180" />
      </summary>
      <div className="space-y-3 px-4 pb-4 text-sm">
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run();
          }}
        >
          <input
            type="search"
            className={field + ' w-full'}
            value={query}
            maxLength={96}
            placeholder="Örn. Enflasyon, regresyon"
            aria-label="Ders konusu"
            disabled={saving || busy}
            onChange={(e) => {
              reset();
              setQuery(e.target.value);
            }}
          />
          <Button
            type="submit"
            className="min-h-11 w-full"
            disabled={busy || saving || loading || query.trim().length < 3}
          >
            <Search className="size-4" />
            {loading ? 'Aranıyor…' : 'İnternette ara'}
          </Button>
          <p className="text-xs leading-5 text-muted-foreground">
            Hazır notlar yazarken cihazında aranır. İnternet aramasında yalnızca konu gönderilir. Türkçe sonuç
            yoksa İngilizce aranır.
          </p>
        </form>
        <div aria-live="polite" className="text-xs">
          {loading
            ? 'Konu araştırılıyor…'
            : notice ||
              (!selected && results.length
                ? results.length + ' sonuç · Notuna eklemeden önce kaynağı incele.'
                : '')}
        </div>
        {selected && (
          <button
            type="button"
            className="min-h-9 text-xs font-semibold text-primary"
            disabled={saving}
            onClick={() => {
              select(undefined);
              setNotice('');
            }}
          >
            ← Sonuçlara dön
          </button>
        )}
        {(selected ? [selected] : results).map((r) => (
          <div key={r.url} className="rounded-xl border p-3">
            <div className="mb-1 text-xs font-medium text-muted-foreground">
              {r.origin === 'local' ? 'Hazır not' : r.origin === 'tr' ? 'Türkçe' : 'İngilizce'}
            </div>
            <button
              className="w-full break-words text-left font-semibold aria-pressed:text-primary"
              type="button"
              disabled={saving}
              aria-pressed={selected === r}
              onClick={() => select(r)}
            >
              {r.title}
            </button>
            <p
              className={
                'my-2 whitespace-pre-line break-words text-sm leading-6 ' +
                (selected === r ? '' : 'line-clamp-2')
              }
            >
              {r.body}
            </p>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <details className="min-w-0 text-xs">
                <summary className="cursor-pointer py-2 font-semibold text-primary">Kaynak bilgisi</summary>
                <div className="flex flex-col items-start gap-2 pb-2">
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium underline"
                  >
                    {r.origin === 'local' ? 'İleri okuma' : 'Özgün metni aç'}
                    <ArrowUpRight className="size-3.5" />
                  </a>
                  {r.origin !== 'local' && (
                    <>
                      <a href={contributorsLink(r)} target="_blank" rel="noreferrer" className="underline">
                        Katkıda bulunanlar
                      </a>
                      <a href={licenseLink} target="_blank" rel="noreferrer" className="underline">
                        CC BY-SA 4.0
                      </a>
                    </>
                  )}
                </div>
              </details>
              {selected !== r && (
                <Button type="button" size="sm" variant="outline" onClick={() => select(r)} disabled={saving}>
                  İncele ve seç
                </Button>
              )}
            </div>
          </div>
        ))}
        {!selected && online.length > 0 && online.every((r) => r.origin === 'tr') && (
          <Button
            variant="outline"
            type="button"
            disabled={loading || saving || busy}
            className="w-full"
            onClick={() => void run(true)}
          >
            İngilizce sonuçları da ara
          </Button>
        )}
        {selected && (
          <div className="space-y-3 border-t pt-3">
            <label className="block font-semibold">
              Çalışma hedefin
              <select
                className={field + ' mt-2 w-full font-normal'}
                disabled={saving}
                value={goal}
                onChange={(e) => setGoal(e.target.value as Goal)}
              >
                <option>Kavrama</option>
                <option>Sınav</option>
                <option>İleri analiz</option>
              </select>
            </label>
            <p className="text-xs leading-5 text-muted-foreground">
              “{selected.title}” için kaynak bağlantısı ve çalışma görevi defterine eklenir. Not, EconNotes
              kataloğunda paylaşılmaz.
            </p>
            <Button className="min-h-11 w-full" disabled={saving || busy} onClick={() => void save()}>
              {saving ? 'Ekleniyor' : 'Kişisel notumu oluştur'}
            </Button>
          </div>
        )}
      </div>
    </details>
  );
}
