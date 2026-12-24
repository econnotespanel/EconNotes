import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, BookOpen, ChevronDown, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { personalReading, searchReadings, type Catalog, type Goal, type Reading } from '@/lib/studyDiscovery';
import type { ExtractedSourceItem } from '@/types/study';

const field = 'min-h-11 min-w-0 rounded-xl border bg-background px-3 text-base sm:text-sm';
type Props = { busy: boolean; onImport: (items: ExtractedSourceItem[]) => void | Promise<void> };

export function ExternalStudy({ busy, onImport }: Props) {
  const [initial] = useState(() => new URLSearchParams(window.location.search).get('konu'));
  const [query, setQuery] = useState(initial?.slice(0, 96) || '');
  const [catalog, setCatalog] = useState<Catalog>('books');
  const [goal, setGoal] = useState<Goal>('İleri analiz');
  const [results, setResults] = useState<Reading[]>([]);
  const [selected, select] = useState<Reading>();
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const current = useRef<AbortController>();
  useEffect(() => () => current.current?.abort(), []);
  const reset = () => {
    current.current?.abort();
    current.current = undefined;
    setLoading(false);
    setNotice('');
    setResults([]);
    select(undefined);
  };
  const run = async () => {
    if (query.trim().length < 3 || busy || saving) return;
    reset();
    const controller = new AbortController();
    current.current = controller;
    setLoading(true);
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    try {
      const found = await searchReadings(query, catalog, controller.signal);
      if (current.current !== controller || controller.signal.aborted) return;
      setResults(found);
      if (!found.length)
        setNotice(
          catalog === 'books'
            ? 'Bu konu hazır seçkide yok. Vikipedi’yi seçip yeniden arayabilirsin.'
            : 'Yeterli açıklaması olan bir kaynak bulunamadı. Konu adını kısaltmayı dene.',
        );
    } catch {
      if (current.current === controller)
        setNotice('Arama tamamlanamadı. Tekrar dene veya çevrimdışı OpenStax seçkisini kullan.');
    } finally {
      window.clearTimeout(timeout);
      if (current.current === controller) setLoading(false);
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
          <div className="flex gap-2">
            <select
              className={field + ' flex-1'}
              aria-label="Kaynak seç"
              value={catalog}
              disabled={saving || busy}
              onChange={(e) => {
                reset();
                setCatalog(e.target.value as Catalog);
              }}
            >
              <option value="books">OpenStax seçkisi</option>
              <option value="tr">Vikipedi · TR</option>
              <option value="en">Wikipedia · EN</option>
            </select>
            <Button
              type="submit"
              className="min-h-11"
              disabled={busy || saving || loading || query.trim().length < 3}
            >
              <Search className="size-4" />
              {loading ? 'Aranıyor' : 'Ara'}
            </Button>
          </div>
          <p className="text-xs leading-5 text-muted-foreground">
            {catalog === 'books'
              ? 'Beş iktisat ve istatistik başlığı. Seçkide arama cihazında yapılır.'
              : 'Ara’ya bastığında yalnızca yazdığın konu Wikipedia’ya gönderilir. Kişisel bilgi yazma. Giriş metni kaynak dilinde alınır.'}
          </p>
        </form>
        <div aria-live="polite" className="text-xs">
          {notice ||
            (results.length ? results.length + ' sonuç · Notuna eklemeden önce kaynağı incele.' : '')}
        </div>
        {results.map((r) => (
          <div key={r.url} className="rounded-xl border p-3">
            <button
              className="w-full text-left font-semibold aria-pressed:text-primary"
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a
                href={r.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary"
              >
                {r.publisher}
                <ArrowUpRight className="size-4" />
              </a>
              {selected !== r && (
                <Button size="sm" variant="outline" onClick={() => select(r)} disabled={saving}>
                  İncele ve seç
                </Button>
              )}
            </div>
            {r.publisher !== 'OpenStax' && (
              <a
                href="https://creativecommons.org/licenses/by-sa/4.0/"
                target="_blank"
                rel="noreferrer"
                className="text-xs underline"
              >
                {r.publisher} katkıda bulunanlar · CC BY-SA 4.0
              </a>
            )}
          </div>
        ))}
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
