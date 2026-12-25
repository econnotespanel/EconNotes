import { useEffect, useMemo, useRef, useState } from 'react';
import { FileUp, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ExtractedSourceItem } from '@/types/study';
import { readStudyFiles } from '@/lib/studySourceProcessor';
import { analysePapers, subjects, type ExamStyle } from '@/lib/studyInsights';
import { field, panel } from './styles';

export default function PaperStudy({
  sources,
  draft,
  onDraft,
  onClose,
  localOnly,
  onExam,
}: {
  sources: ExtractedSourceItem[];
  draft?: ExamStyle;
  onDraft?: (style?: ExamStyle) => void;
  onClose: () => void;
  localOnly: boolean;
  onExam: (a: ExamStyle) => void;
}) {
  const [raw, change] = useState('');
  const [style, setStyle] = useState<ExamStyle | undefined>(draft);
  function show(next?: ExamStyle) {
    if (draft) onDraft?.(undefined);
    setStyle(next);
  }
  const [notice, note] = useState('');
  const [status, setStatus] = useState('');
  const pending = useRef<AbortController>();
  const picker = useRef<HTMLInputElement>(null);
  useEffect(
    () => () => {
      pending.current?.abort();
      pending.current = undefined;
    },
    [],
  );
  const load = async (files: File[]) => {
    if (!files.length) return;
    if (
      files.length > 5 ||
      files.some((f) => f.size > 20 * 1024 * 1024 || !/\.(pdf|docx|txt|md)$/i.test(f.name))
    ) {
      note('En fazla beş PDF, DOCX, TXT veya MD seç. Dosya başına sınır 20 MB.');
      return;
    }
    const task = new AbortController();
    pending.current = task;
    setStatus('Sınav okunuyor…');
    note('');
    show(undefined);
    try {
      const result = await readStudyFiles(files, true, task.signal, (p) => {
        if (pending.current === task) setStatus(p.status);
      });
      if (pending.current !== task) return;
      const input = [raw, ...result.items.map((s) => s.text)].filter(Boolean).join('\n===\n');
      change(input.slice(0, 250000));
      note(
        [
          ...result.failed,
          input.length > 250000 ? 'Yalnızca ilk 250.000 karakter alındı.' : '',
          result.items.some((i) => i.isScannedOcr) ? 'Taramadan okunan soru numaralarını kontrol et.' : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
    } catch {
      if (pending.current === task) note('Sınav okunamadı. Metni yapıştırarak tekrar dene.');
    } finally {
      if (pending.current === task) {
        setStatus('');
        pending.current = undefined;
      }
    }
  };
  const rows = useMemo(
    () =>
      style
        ? ([
            ['Çoktan seçmeli', style.mc],
            ['Açık uçlu', style.count - style.mc],
            ['Hesaplama', style.calculation],
            ['Yorum ve gerekçe', style.reasoning],
          ] as const)
        : [],
    [style],
  );
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold tracking-tight">Hocam nasıl sorar?</h2>
      <p className="text-sm leading-6 text-muted-foreground">
        Geçmiş sınavdaki soru türlerini ve konuları incele. Yeni deneme için ders notunu stüdyoda ayrıca seç.
        Geçmiş sınav bu ekranda kalır.
      </p>
      {draft && !raw && (
        <p className="text-sm font-semibold text-primary">
          Önceki analiz hazır. Aşağıdaki dağılımla devam edebilirsin.
        </p>
      )}
      <div className={panel}>
        <input
          type="file"
          hidden
          ref={picker}
          multiple
          aria-label="Geçmiş sınav dosyaları"
          accept=".pdf,.docx,.txt,.md"
          onChange={(e) => {
            void load(Array.from(e.target.files || []));
            e.target.value = '';
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => picker.current?.click()} disabled={!!status}>
            <FileUp />
            Sınav yükle
          </Button>
          {status ? (
            <Button
              variant="ghost"
              onClick={() => {
                pending.current?.abort();
                pending.current = undefined;
                setStatus('');
              }}
            >
              İptal
            </Button>
          ) : (
            <span className="text-xs text-muted-foreground">PDF · DOCX · TXT · MD</span>
          )}
        </div>
        {status && <p role="status">{status}</p>}
        <textarea
          className={field}
          aria-label="Geçmiş sınav metni"
          disabled={!!status}
          rows={5}
          maxLength={250000}
          value={raw}
          onChange={(e) => {
            change(e.target.value);
            show(undefined);
            note('');
          }}
          placeholder={
            'Soruları numaralarıyla yapıştırabilirsin.\n1. Talebin fiyat esnekliğini hesaplayınız.\n2. Denge fiyatı neden değişir?'
          }
        />
        {notice && (
          <p role="alert" className="break-words">
            {notice}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button disabled={!raw.trim() || !!status} onClick={() => show(analysePapers(raw))}>
            Soru dağılımını incele
          </Button>
          {(raw || draft) && (
            <Button
              variant="ghost"
              disabled={!!status}
              onClick={() => {
                change('');
                show(undefined);
                note('');
              }}
            >
              Temizle
            </Button>
          )}
        </div>
      </div>
      {style &&
        (style.count === 0 ? (
          <p role="alert">Ayırt edilebilir soru bulunamadı. Her soruyu yeni satırda numarayla başlat.</p>
        ) : (
          <section className={panel} aria-label="Sınavın yapısı">
            <h3 className="font-bold">
              {style.count} farklı soru · {style.confidence}
            </h3>
            {style.duplicates > 0 && <p>{style.duplicates} tekrar sayılmadı.</p>}
            {rows.map(([label, n]) => (
              <div key={label}>
                <div className="flex justify-between text-sm">
                  <span>{label}</span>
                  <b>
                    {n} / {style.count}
                  </b>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: (n / style.count) * 100 + '%' }}
                  />
                </div>
              </div>
            ))}
            {!!style.labels.length && (
              <div className="flex flex-wrap gap-1">
                {style.labels.map((l) => (
                  <span
                    key={l.name}
                    className="rounded-lg bg-primary/10 px-2 py-1 text-xs font-medium text-primary"
                  >
                    {l.name} · {l.count}
                  </span>
                ))}
              </div>
            )}
            <p className="text-xs leading-5 text-muted-foreground">
              İlk 150 farklı sorudaki metin ipuçlarından hesaplanır. Hesaplama ve yorum aynı soruda
              görülebilir. Gelecek sınavın içeriği değişebilir.
            </p>
            {!sources.length ? (
              <>
                <p>
                  Stüdyoda bir ders notu seçip Kişisel çalışma’yı yeniden aç. Bu sayfada kaldığın sürece
                  dağılım hazır olacak.
                </p>
                {onDraft && (
                  <Button
                    className="h-auto min-h-11 w-full whitespace-normal"
                    onClick={() => {
                      onDraft({
                        ...style,
                        labels: style.labels.filter((label) =>
                          subjects.some(([name]) => name === label.name),
                        ),
                      });
                      onClose();
                    }}
                  >
                    Dağılımı koru ve not seç <ArrowRight />
                  </Button>
                )}
              </>
            ) : (
              <>
                <p>
                  {sources.length} ders notundan benzer dağılımda {Math.min(16, Math.max(4, style.count))}{' '}
                  soruluk deneme hedeflenir.{' '}
                  {localOnly
                    ? 'Yerel modda uygulanabilen soru türleri sınırlıdır.'
                    : 'Üretime seçili ders notları ve sınavın dağılımı aktarılır.'}
                </p>
                <Button className="h-auto min-h-11 w-full whitespace-normal" onClick={() => onExam(style)}>
                  Bu tarzda deneme oluştur <ArrowRight />
                </Button>
              </>
            )}
          </section>
        ))}
    </div>
  );
}
