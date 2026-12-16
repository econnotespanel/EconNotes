import { formats } from '@/lib/studyGuide';
import type { GuideFormat, GuideQuestion, StudioGenerationSettings } from '@/types/study';

const depths = [
  ['short', 'Kısa', 'Ana fikirler ve temel bağıntılar'],
  ['standard', 'Orta', 'Kavramlar, ilişkiler ve önemli örnekler'],
  ['comprehensive', 'Ayrıntılı', 'Konu anlatımı, formüller ve istisnalar'],
] as const;

export function GuideControls({ settings, onChange }: {
  settings: StudioGenerationSettings;
  onChange: (next: StudioGenerationSettings) => void;
}) {
  const depth = settings.summaryDepth === 'textbook' ? 'comprehensive' : settings.summaryDepth;
  const picked = settings.guide?.formats || [];
  return (
    <div className="min-w-0 space-y-3 rounded-2xl border border-border/70 bg-background/70 p-3 text-xs">
      <fieldset className="min-w-0 space-y-2">
        <legend className="font-semibold">Özet ve video uzunluğu</legend>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
          {depths.map(([key, title]) => (
            <button type="button" key={key} aria-pressed={depth === key}
              onClick={() => onChange({ ...settings, summaryDepth: key })}
              className="min-h-9 rounded-lg px-1 font-medium text-muted-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground">
              {title}
            </button>
          ))}
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">{depths.find(d => d[0] === depth)?.[2]}</p>
      </fieldset>
      <fieldset className="min-w-0">
        <legend className="font-semibold">Özet sonu tekrar soruları</legend>
        <p className="mt-1 text-[11px] text-muted-foreground">İstersen birkaç tür seçebilirsin.</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {(Object.keys(formats) as GuideFormat[]).map(key => (
            <label className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-border/70 px-2 py-1 text-[11px] has-[:checked]:border-primary has-[:checked]:bg-primary/5" key={key}>
              <input type="checkbox" className="shrink-0 accent-blue-600" checked={picked.includes(key)}
                onChange={event => onChange({ ...settings, guide: {
                  localOnly: settings.guide?.localOnly ?? false,
                  formats: event.target.checked ? [...picked, key] : picked.filter(v => v !== key),
                } })} />
              {formats[key]}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

export function PracticeList({ questions }: { questions: GuideQuestion[] }) {
  if (!questions.length) return null;
  return (
    <section className="neural-card min-w-0 space-y-3 p-5" aria-label="Tekrar soruları">
      <h3 className="font-semibold">Kendini sına</h3>
      {questions.map((q, i) => (
        <article key={i} className="space-y-2 break-words border-t border-border/60 pt-3 text-sm">
          <p className="text-xs font-semibold text-primary">{i + 1} · {formats[q.format]}</p>
          <p>{q.prompt}</p>
          {q.options?.length ? <ol className="list-[upper-alpha] pl-6">{q.options.map(option =>
            <li key={option}>{option}</li>)}</ol> : null}
          <details className="rounded-lg bg-muted/60 px-3 py-2">
            <summary className="cursor-pointer font-medium">Yanıtı göster</summary>
            <p className="mt-2">{q.answer}</p>
            <p className="mt-1 text-xs text-muted-foreground">{q.ref}</p>
          </details>
        </article>
      ))}
    </section>
  );
}
