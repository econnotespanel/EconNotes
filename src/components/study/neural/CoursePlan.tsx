import { useMemo, useState } from 'react';
import { BookOpenCheck, ChevronDown, ExternalLink } from 'lucide-react';
import type { ExtractedSourceItem } from '@/types/study';
import { curriculum, plans, type Plan } from '@/lib/duzceCourses';
import { courseKey, planCandidates, termLabel } from '@/lib/duzceMatch';

export type AssignCourse = (sourceId: string, name: string, planCourseId?: string) => void;

export function CoursePlan({ source, disabled, assign, multiple }: {
  source: ExtractedSourceItem; disabled: boolean; assign: AssignCourse; multiple: boolean;
}) {
  const matches = useMemo(() => planCandidates(source), [source]);
  const first = matches[0];
  const [plan, setPlan] = useState<Plan>(first?.plan || 'current');
  const [term, setTerm] = useState(first?.terms[0] || 0);
  const [query, setQuery] = useState('');
  const filter = courseKey(query);
  const visible = useMemo(() => curriculum.filter(c => c.plan === plan && (!term || c.terms.includes(term)) &&
    courseKey(c.code + ' ' + c.name).includes(filter)), [plan, term, filter]);
  const field = 'min-w-0 rounded-lg border bg-background p-2 text-sm text-foreground';
  return <details className="group min-w-0 rounded-2xl border bg-card text-left text-sm">
    <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl p-3 focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
      <BookOpenCheck className="size-5 shrink-0 text-primary" aria-hidden/>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs text-muted-foreground">Düzce Üniversitesi · İktisat {multiple && ' · ' + source.name}</span>
        <span className="block break-words font-semibold">{first ? (source.courseConfirmedByUser && source.planCourseId ? '' : 'Öneri · ') + first.name : 'Ders planından seç'}</span>
        {first && <span className="mt-0.5 block text-xs text-muted-foreground">
          {matches.length === 1 ? first.code + ' · ' + termLabel(first.terms) : matches.every(c => String(c.terms) === String(first.terms))
            ? [...new Set(matches.map(c => c.code))].join(' / ') + ' · ' + termLabel(first.terms) : 'Ders kodu ve dönem için müfredatı seç'}
        </span>}
      </span>
      <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden/>
    </summary>
    <div className="space-y-3 border-t p-3">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="İktisat müfredatı" disabled={disabled} value={plan} className={field + ' flex-1'}
          onChange={e => { setPlan(e.target.value as Plan); setTerm(0); setQuery(''); }}>
          {Object.entries(plans).map(([id, p]) => <option key={id} value={id}>{p.label}</option>)}
        </select>
        <a className="flex items-center gap-1 text-xs font-medium text-primary underline" href={plans[plan].url} target="_blank" rel="noreferrer">
          Resmî plan <ExternalLink className="size-3"/>
        </a>
      </div>
      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8" aria-label="Yarıyıllar">
        {Array.from({ length: 8 }, (_, i) => i + 1).map(n =>
          <button type="button" key={n} disabled={disabled} aria-pressed={term === n}
            onClick={() => setTerm(term === n ? 0 : n)} className="rounded-lg border p-2 text-xs aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary">
            <span className="block font-semibold">{Math.ceil(n / 2)}. sınıf</span>{n % 2 ? 'Güz' : 'Bahar'}
          </button>)}
      </div>
      <input type="search" aria-label="Ders adı veya kodu" placeholder="Ders adı veya kodu" disabled={disabled} value={query}
        className={field + ' w-full'} onChange={e => { setQuery(e.target.value); setTerm(0); }}/>
      <div className="max-h-56 divide-y overflow-auto overscroll-contain">
        {visible.map(c => <button type="button" key={c.id} disabled={disabled} aria-pressed={source.planCourseId === c.id}
          onClick={e => {
            assign(source.id, c.name, c.id);
            e.currentTarget.closest('details')?.removeAttribute('open');
          }} className="block w-full rounded-lg p-2 text-left hover:bg-muted focus-visible:ring-inset aria-pressed:bg-primary/10">
          <span className="block font-medium">{c.name}</span>
          <span className="text-xs text-muted-foreground">{c.code} · {termLabel(c.terms)}{c.group !== 'Ders' ? ' · ' + c.group : ''}</span>
        </button>)}
        {!visible.length && <p className="py-3 text-muted-foreground">Bu planda eşleşme bulunamadı.</p>}
      </div>
      <p className="text-xs leading-5 text-muted-foreground">Derse dokunduğunda yalnızca bu notun dersini belirlersin. Listede her dönem açılmayan seçmeliler de yer alır.</p>
    </div>
  </details>;
}
