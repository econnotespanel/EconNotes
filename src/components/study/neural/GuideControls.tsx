import { StepHints } from '@/components/study/StepHints';
import { useState } from 'react';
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

export type GuideHelp = (q:GuideQuestion, revealed:boolean, choice?:string)=>void;

function PracticeCard({ question: q, number, onHelp }: { question: GuideQuestion; number: number; onHelp?:GuideHelp }) {
  const [revealed,setRevealed]=useState(false);
  const [picked, setPicked] = useState('');
  const options = q.format === 'boolean' ? ['Doğru', 'Yanlış'] : q.options || [];
  const correct = q.format === 'boolean' ? q.answer.split('.')[0] : q.answer;
  const matches = (value: string) => value.toLocaleLowerCase('tr-TR') === correct.toLocaleLowerCase('tr-TR');
  return (
    <article className="space-y-2 break-words border-t border-border/60 pt-3 text-sm">
      <p className="text-xs font-semibold text-primary">{number} · {formats[q.format]}</p>
      <p className="whitespace-pre-line">{q.prompt}</p>
      {!picked && <StepHints hints={q.hints} />}
      {!!options.length && (
        <div className="grid gap-2 sm:grid-cols-2">
          {options.map((option, i) => (
            <button type="button" key={option} aria-pressed={option === picked}
              className={'min-h-10 rounded-xl border px-3 py-2 text-left ' + (picked && matches(option)
                ? 'border-emerald-500 bg-emerald-500/10' : picked === option ? 'border-destructive bg-destructive/10' : 'hover:bg-muted')}
              onClick={() => setPicked(option)}>
              {String.fromCharCode(65 + i)} · {option}
            </button>
          ))}
        </div>
      )}
      {picked ? (
        <div role="status" className="rounded-lg bg-muted/60 px-3 py-2">
          <p className="font-semibold">{matches(picked) ? 'Doğru cevap!' : 'Doğru yanıt “' + correct + '”.'}</p>
          {q.solution && <p className="my-2">{q.solution}</p>}
          <p className="mt-1">{q.evidence || (q.format === 'boolean' ? q.answer : q.prompt.replace('_____', q.answer))}</p>
          <p className="mt-1 text-xs text-muted-foreground">{q.ref}</p>
        </div>
      ) : (
        <details onToggle={e=>setRevealed(e.currentTarget.open)} className="rounded-lg bg-muted/60 px-3 py-2">
          <summary className="cursor-pointer font-medium">Yanıtı göster</summary>
          <p className="mt-2">{q.answer}</p>
          {q.solution && <p className="mt-2">{q.solution}</p>}
          <p className="mt-1 text-xs text-muted-foreground">{q.ref}</p>
        </details>
      )}
      {onHelp && <button type="button" className="min-h-10 text-sm font-semibold text-primary"
        onClick={()=>onHelp(q,!!picked||revealed,picked)}>{picked||revealed?'AI Koç ile çözümü incele':'AI Koç’tan ipucu al'}</button>}
    </article>
  );
}

export function PracticeList({ questions, onHelp }: { questions: GuideQuestion[]; onHelp?:GuideHelp }) {
  if (!questions.length) return null;
  return (
    <section className="neural-card min-w-0 space-y-3 p-5" aria-label="Tekrar soruları">
      <h3 className="font-semibold">Kendini sına</h3>
      {questions.map((q, i) => <PracticeCard onHelp={onHelp} key={i + q.prompt} question={q} number={i + 1} />)}
    </section>
  );
}
