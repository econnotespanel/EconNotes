import type { CSSProperties } from 'react';
import {
  ArrowUpRight, BookOpen, Calculator, ChartNoAxesCombined, ChartScatter, Coins,
  FileText, FolderClosed, Globe2, GraduationCap, Landmark, Languages, LineChart,
  Monitor, Presentation, Scale, ScrollText, Sigma, Users, type LucideIcon,
} from 'lucide-react';
import './courseFolder.css';

const subjects: [RegExp, LucideIcon, number][] = [
  [/hukuk|anayasa|yargı|ceza|borçlar|mevzuat/, Scale, 256],
  [/tarih|düşünce|inkılap|uygarlık/, ScrollText, 231],
  [/ekonometri|regresyon|veri anal/, ChartScatter, 194],
  [/istatistik|olasılık/, ChartNoAxesCombined, 214],
  [/matematik|cebir|geometri|analiz/, Sigma, 267],
  [/muhasebe|hesaplama/, Calculator, 182],
  [/uluslararası|dış ticaret|küresel|turizm/, Globe2, 202],
  [/para|banka|finans|maliye|vergi|bütçe/, Coins, 190],
  [/makro|kamu|siyaset|yönetim/, Landmark, 227],
  [/mikro|iktisat|ekonomi|büyüme|kalkınma/, LineChart, 218],
  [/sosyoloji|psikoloji|işletme|iletişim|davranış/, Users, 249],
  [/bilişim|bilgisayar|yazılım|teknoloji|programlama/, Monitor, 208],
  [/edebiyat|türk dili/, BookOpen, 239],
  [/dil|ingilizce|almanca|fransızca/, Languages, 260],
];

function appearance(course: string) {
  const name = course.trim().toLocaleLowerCase('tr-TR').normalize('NFC');
  let hash = 17;
  for (const letter of name) hash = (Math.imul(hash, 31) + letter.charCodeAt(0)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0;
  const [, Icon, hue] = subjects.find(([rule]) => rule.test(name)) ||
    [null, GraduationCap, 190 + (hash % 70)] as const;
  // Vary the cover within the subject's palette without recolouring it after a search.
  return { Icon, style: { '--cover-hue': hue + hash % 19 - 9, '--cover-shift': 4 + hash % 19 } as CSSProperties };
}

export function CourseFolder({ course, count, terms, onOpen }: {
  course: string; count: number; terms: string[]; onOpen: () => void;
}) {
  const { Icon, style } = appearance(course);
  const semesters = [...new Set(terms.filter(Boolean))];
  return (
    <button type="button" className="course-cover" style={style} onClick={onOpen}>
      <span className="course-art" aria-hidden="true">
        <svg viewBox="0 0 240 146" fill="none" preserveAspectRatio="xMaxYMin slice">
          <g transform="rotate(-37 193 30)" stroke="currentColor">
            {[0, 1, 2, 3, 4].map(i => <ellipse key={i} cx="193" cy="30" rx={53 + i * 24} ry={28 + i * 14} />)}
          </g>
        </svg>
        <span className="course-symbol"><Icon strokeWidth={1.75}/></span>
        <ArrowUpRight className="course-arrow" strokeWidth={1.8}/>
      </span>
      <span className="course-name">{course}</span>
      <span className="course-meta">
        <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold">
          <FolderClosed className="size-4" aria-hidden="true"/>{count} not
        </span>
        {semesters.length > 0 && <span className="min-w-0 text-right" title={semesters.join(' · ')}>
          {semesters.length > 1 ? semesters.length + ' dönem' : semesters[0]}
        </span>}
      </span>
    </button>
  );
}

export function DocumentCover({ course, title, file, slides, onOpen, children }: {
  course: string; title: string; file: string; slides: boolean; onOpen: () => void; children?: React.ReactNode;
}) {
  const { style } = appearance(course || '');
  const Icon = slides ? Presentation : FileText;
  return (
    <button type="button" className="course-document" style={style} onClick={onOpen} aria-label={title}>
      {children}
      <span className="relative flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/90 shadow-sm"><Icon className="size-6" /></span>
        <span className="min-w-0 truncate text-xs font-semibold" title={file}>{file || (slides ? 'Sunum' : 'Ders notu')}</span>
      </span>
      <span className="relative block text-lg font-bold leading-snug tracking-tight text-foreground">{title}</span>
    </button>
  );
}
