import type { CSSProperties } from 'react';
import { ArrowUpRight, FileText, Presentation } from 'lucide-react';
import './courseFolder.css';

type Motif = 'bars' | 'curve' | 'pages' | 'blocks' | 'scatter';
const subjects: [RegExp, string, number, Motif][] = [
  [/hukuk|anayasa|yargı|ceza|borçlar|mevzuat/, '⚖️', 208, 'pages'],
  [/düşünce|felsefe/, '💡', 254, 'blocks'],
  [/osmanlı/, '🏛️', 224, 'pages'],
  [/tarih|inkılap|uygarlık/, '📜', 249, 'blocks'],
  [/araştırma|yöntem/, '🔎', 215, 'bars'],
  [/ekonometri|regresyon|veri anal/, '📊', 234, 'scatter'],
  [/istatistik|olasılık/, '📊', 226, 'curve'],
  [/matematik|cebir|geometri|analiz/, '📐', 192, 'curve'],
  [/muhasebe|hesaplama/, '🧮', 194, 'bars'],
  [/para|banka|finans|maliye|vergi|bütçe/, '🪙', 195, 'curve'],
  [/makro/, '🌍', 213, 'bars'],
  [/mikro/, '📈', 236, 'curve'],
  [/uluslararası|dış ticaret|küresel|turizm/, '🌐', 203, 'blocks'],
  [/kamu|siyaset|yönetim/, '🏛️', 227, 'pages'],
  [/iktisat|ekonomi|büyüme|kalkınma/, '📈', 218, 'curve'],
  [/sosyoloji|psikoloji|işletme|iletişim|davranış/, '🧠', 249, 'blocks'],
  [/bilişim|bilgisayar|yazılım|teknoloji|programlama/, '💻', 208, 'blocks'],
  [/edebiyat|türk dili/, '📖', 239, 'pages'],
  [/dil|ingilizce|almanca|fransızca/, '💬', 260, 'pages'],
];

function appearance(course: string) {
  const name = course.trim().toLocaleLowerCase('tr-TR').normalize('NFC');
  let hash = 17;
  for (const letter of name) hash = (Math.imul(hash, 31) + letter.charCodeAt(0)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0;
  const [, emoji, hue, motif] = subjects.find(([rule]) => rule.test(name)) ||
    [null, '📚', 194 + (hash % 60), 'pages'] as const;
  const style = {
    '--cover-hue': hue + hash % 9 - 4,
    '--cover-light': (hue < 206 ? 32 : hue >= 224 && hue < 226 ? 25 : 41) + hash % 4 + '%',
  } as CSSProperties;
  return { emoji, style, motif };
}

function CourseIllustration({ motif }: { motif: Motif }) {
  return (
    <svg viewBox="0 0 160 80" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      {motif === 'pages' ? (
        <>
          <rect x="6" y="16" width="112" height="58" rx="12" opacity=".32" />
          <rect x="36" y="6" width="116" height="62" rx="12" fill="#fff" fillOpacity=".07" opacity=".56" />
          <path d="M52 23h60m-60 10h83m-83 10h74" opacity=".52" />
          <rect x="51" y="52" width="39" height="6" rx="3" stroke="none" fill="currentColor" opacity=".55" />
        </>
      ) : motif === 'blocks' ? (
        <g fill="currentColor" fillOpacity=".09" strokeOpacity=".45">
          <rect x="6" y="8" width="63" height="34" rx="9" />
          <rect x="77" y="8" width="77" height="34" rx="9" fillOpacity=".21" />
          <rect x="6" y="50" width="98" height="23" rx="9" />
          <rect x="112" y="50" width="42" height="23" rx="9" fillOpacity=".17" />
          <path d="M18 20h35m-35 9h23" strokeOpacity=".75" />
        </g>
      ) : (
        <>
          <rect x="4" y="5" width="152" height="70" rx="12" strokeOpacity=".29" fill="currentColor" fillOpacity=".055" />
          {motif === 'bars' ? (
            <>
              <path d="M20 20h42" opacity=".35" />
              {[14, 22, 29, 36, 44, 51].map((h, i) =>
                <rect key={h} x={20 + i * 21} y={64 - h} width="13" height={h} rx="3" fill="currentColor" opacity={.2 + i * .126} stroke="none" />)}
            </>
          ) : motif === 'scatter' ? (
            <>
              <path d="M19 62L141 18" strokeDasharray="4 4" opacity=".8"/>
              {[[23,49],[35,62],[51,42],[60,54],[71,36],[88,45],[94,24],[109,33],[127,19],[138,28]].map(([x,y]) =>
                <circle key={x} cx={x} cy={y} r="3.3" stroke="none" fill="currentColor" opacity=".74" />)}
            </>
          ) : (
            <>
              <path d="M18 60h122M18 40h122M18 20h122" opacity=".19" strokeDasharray="2 4"/>
              <path d="M18 60C43 55 51 35 76 38S112 23 140 18" strokeWidth="2.3" />
              <g fill="white"><circle cx="76" cy="38" r="3"/><circle cx="140" cy="18" r="3.5"/></g>
            </>
          )}
        </>
      )}
    </svg>
  );
}

export function CourseFolder({ course, count, terms, grades = [], ordinal = 1, onOpen }: {
  course: string; count: number; terms: string[]; grades?: (number | null)[]; ordinal?: number; onOpen: () => void;
}) {
  const { emoji, motif, style } = appearance(course);
  const semesters = [...new Set(terms.filter(Boolean))];
  const years = [...new Set(grades.filter(Boolean))].sort();
  const details = [
    years.length > 0 && years.join(', ') + '. Sınıf',
    semesters.length > 1 ? semesters.length + ' dönem' : semesters[0],
  ].filter(Boolean).join(' · ');
  return (
    <button type="button" className="course-cover" style={style} onClick={onOpen}
      aria-label={[course, count + ' not', details, 'Aç'].filter(Boolean).join(' ')}>
      <span className="course-head" aria-hidden="true">
        <span className="course-symbol">{emoji}</span>
        <span className="course-index">{String(ordinal).padStart(2, '0')}</span>
      </span>
      <span className="course-art" aria-hidden="true"><CourseIllustration motif={motif}/></span>
      <span className="course-name">{course}</span>
      {details && <span className="course-details">{details}</span>}
      <span className="course-meta">
        <span className="inline-flex items-center gap-1.5"><FileText aria-hidden="true"/>{count} ders notu</span>
        <span className="inline-flex items-center gap-1">Aç <ArrowUpRight className="course-arrow" aria-hidden="true"/></span>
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
