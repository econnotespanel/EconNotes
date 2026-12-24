import type { DifficultyLevel } from '@/types/study';
import { enrichPractice } from './appliedPractice';
import { isMathLine as isMath, reviewHint, studyBody, restoreTurkish } from './studyText';
import { lessonScore, teachingLines } from './studyNarration';
import { scopeStudySources } from './studyReading';
import { assertReadableNote, uncertainLine } from './sourceReadability';
import { matchesStudyFocus } from './studyRequest';
import type { StudyRequest } from '@/types/study';
import { splitTableRow, stripTechnicalMarkup } from './academicTextSanitizer';
import type {
  ExtractedSourceItem, GuideQuestion, GuideFormat, SummaryDepth, SummarySection,
  VideoScenarioChapter,
} from '@/types/study';

export const formats: Record<GuideFormat, string> = {
  test: 'Test', written: 'Klasik', boolean: 'Doğru / yanlış', gap: 'Boşluk doldurma',
};

export interface Topic {
  id: string;
  title: string;
  ref: string;
  evidence: string[];
  evidenceRefs?: string[];
  spansUnits?: boolean;
  lesson?: boolean;
  focus?: string;
  visual?: VideoScenarioChapter['diagramType'];
}

// Keep the multimodal path for scans where OCR produced no usable note.
export function needsVisualAnalysis(sources: ExtractedSourceItem[]) {
  return sources.some(s => Boolean(s.images?.length || (s.isScannedOcr && s.recoveredPages?.length)) && (
    /\[(?:Taranmış PDF|Görsel Ders Notu:)/iu.test(s.text || '') || readUnits(s).length === 0
  ));
}

const lower = (s: string) => s.toLocaleLowerCase('tr-TR');
const words = (s: string): string[] => lower(s).match(/[\p{L}\p{N}]+/gu) || [];
const signature = (s: string) => s.normalize('NFC').replace(/\s+/gu, ' ').trim().replace(/[.!?]+$/, '');
const hasDigits = (s: string) => /\d/.test(s);
const distinct = (values: string[]) => Array.from(new Set(values));
const isHeading = (s: string) => s.length <= 92 && !isMath(s) && !/[.!?]$/.test(s)
  && /\p{L}/u.test(s) && (/^(?:#{1,6} |\d+(?:\.\d+)*[.)-]?\s+\p{Lu}|(?:Ünite|Bölüm|Hafta) \d+)/u.test(s)
  || (s === s.toLocaleUpperCase('tr-TR') && s.length > 4) || /:$/.test(s));
const cleanTitle = (s: string) => s.replace(/^(?:#+\s*|\d+(?:\.\d+)*[.)-]?\s+(?=\p{Lu}))/u, '').replace(/:$/, '').trim();
const shortTitle = (s: string) => s.split(/\s+/).slice(0, 7).join(' ').replace(/[.,:;]+$/, '');

// Decimal points, initials and minus signs must survive both narration and extraction.
export function guideSentences(raw: string): string[] {
  const s = restoreTurkish(raw).replace(/(?<![\p{L}\d)])\*\*([^*\n]+)\*\*/gu, '$1')
    .replace(/^[•▪]\s+/gm, '').replace(/^-\s+(?=\p{Lu}\p{Ll}{2,})/gmu, '').trim();
  return s.split(/\n+|(?<=[!?])\s+|(?<!\b(?:Dr|Prof|örn|vb|vs|bkz))(?<=\.)\s+(?=[\p{Lu}\d(“])/u)
    .map(v => v.replace(/\s+/g, ' ').trim())
    .filter(v => (isMath(v) && v.length >= 3) || (v.length >= 9 && /\p{L}/u.test(v)));
}

// A scanned slide can contain a running course title, axes, author, formula
// labels and several columns. Keep one unit per physical page and rank only
// complete passages. Never bridge a gap left by a rejected line.
function scannedUnit(rows: string[], ref: string) {
  const titles: string[] = [];
  const sentences: string[] = [];
  for (let i=0; i<rows.length; i++) {
    const row = rows[i].trim().replace(/^[>›»•▪]\s+/, '').replace(/^(?:El|Bl|Bİ|[mMH])\s+(?=İki |Bir |[xy] ile )/u, '');
    if (/^(?:B[aıioO]|[Hh][goO])\s*[:=]|\bH[goO]\s+(?:aleyhine|lehine|redd)/u.test(row)) continue;
    if (!row || uncertainLine(row) || /^\d+\s*\/\s*\d+$|^\p{Lu}\p{Ll}{1,14} \p{Lu}{4,}$/u.test(row)) continue;
    if (/^\p{Lu}[\p{L} ]+ Giriş\s*[-–]|\b\d{4};|^[|&]|^[(]\d+\.\d+[)]$|^https?:|@/u.test(row)) continue;
    if (/^(?:\p{L}+ye Giriş|Giriş|Ders Notları)$/u.test(row)) continue;
    const heading = row.replace(/^(?:#+|\d+[.)])\s+/, '').replace(/:$/, '');
    const capitalized = heading.match(/(?:^| )\p{Lu}\p{Ll}{2,}/gu)?.length || 0;
    if (!sentences.length && heading.length < 86 && /^\p{Lu}/u.test(heading) &&
        !/[.!?,="'<>]|[|$]|[-+]\s*$/.test(heading) && (capitalized >= 2 || /^[\p{Lu} ]{8,}$/u.test(heading)) &&
        !/^\p{L}+ye Giriş$/iu.test(heading)) {
      titles.push(heading);
      continue;
    }
    let paragraph = row;
    while (!/[.!?:]$/.test(paragraph) && i+1 < rows.length && /^\p{Ll}/u.test(rows[i+1].trim()) &&
        !isMath(rows[i+1]) && paragraph.length < 470) {
      const next = rows[++i].trim();
      paragraph = (paragraph.endsWith('-') ? paragraph.slice(0,-1) : paragraph + ' ') + next;
    }
    for (const s of guideSentences(paragraph)) {
      if (uncertainLine(s) || reviewHint(s) || /[£©]|[<>]-|,\s*$|^["(]\p{Ll}|[a-zıüö]\s+in\s+(?:ortalaması|değeri)|\bH[op]\b|^\p{Lu}{2,5}, \p{Ll}['’]|\s\?$/u.test(s)) continue;
      const relation = /[=≥≤≠≈]/.test(s) && /[\d\p{L})]$/u.test(s.replace(/[.]$/, ''));
      const prose = /^[“"(\p{Lu}\d]/u.test(s) && (s.match(/\p{L}{3,}/gu)?.length || 0) >= 3 &&
        (/[.!?]$/.test(s) || /(?:[dt][iıuü]r|[ıiuü]r|[ae]bilir|[ae]kt[ae]d[ıi]r|[ae]z|[ıi]yor)$/u.test(s)) &&
        !/^\d{1,2}\.\s+\p{Ll}|\b(?:[Bb][ıoO]|[A-Z][0-9])\s*[,;]|\s(?:[^\s]*[|<>&]\s*){2}/u.test(s);
      if (relation || prose) sentences.push(prose && !relation && !/[.!?]$/.test(s) ? s + '.' : s);
    }
  }
  if (!sentences.length) return [];
  const title = titles.find(t => !/^(?:Öğrenme Çıktıları|Ders Notları|Giriş|Örnekler)$/iu.test(t)) || titles[0] || ref || 'Ders notu';
  return [{ title, ref, sentences }];
}

// A page may start midway through a word or an equation. Don't turn a
// continuation or a figure reference into a standalone study fact.
function pageFragment(s: string) {
  return /^[=≤≥≈≠]|[,;:]$|(?:^|\s)(?:ve|ile|veya|ancak|için|gibi)$/u.test(s)
    || /^\p{Ll}{3,}[^()]*\)/u.test(s) || /^\([^()]+\)[.]?$/.test(s)
    || (/^\p{Ll}{3,}/u.test(s) && !isMath(s) && !s.includes(':') && /[.]$/.test(s));
}

export function overviewLine(lines: string[], preferred?: string) {
  const candidates = lines.filter(s => !pageFragment(s) && !uncertainLine(s) && !reviewHint(s) &&
    !/^(?:Şekil|Tablo|Denklem|Aşağıda|Yukarıda|Burada,|Bu durumda|Bir önceki)|\b(?:RAW|PDF)\b|[|]\s*$/u.test(s));
  const prose = candidates.filter(s => /^[“"‘(]?\p{Lu}/u.test(s) && /[.!]$/.test(s) &&
    s.length <= 360 && (s.match(/\p{L}{3,}/gu)?.length || 0) >= 3);
  if (preferred && prose.includes(preferred)) return preferred;
  if (prose.length) {
    const score = (s: string) => Number(/denir|anlamına gelir|ifade eder|gösterir|[dt][ıiuü]r\.|neden olur|art[ıa]r|azal/u.test(s)) * 3
      + Number(s.length >= 40 && s.length < 190) - Number(/Şekil|Tablo|Bölüm|Denklem/u.test(s)) * 3;
    return prose.reduce((a, b) => score(b) > score(a) ? b : a);
  }
  return candidates.find(s => isMath(s) && /[=≤≥≈≠]/.test(s) && s.length < 135)
    || candidates.find(s => /^\p{Lu}/u.test(s) && /[?]$/.test(s));
}

function readUnits(src: ExtractedSourceItem) {
  const units: { title: string; ref: string; sentences: string[] }[] = [];
  const text = studyBody(stripTechnicalMarkup(src.text || '')).text.replace(/\r/g, '')
    .replace(/\[(?:UYARI:|Taranmış PDF|Görsel Ders Notu:|Ses Kaydı:|Slayt Tablosu|Tablo\b)[^\]]*\]/giu, '');
  let ref = '', title = '', pending: string[] = [], size = 0;
  function flush() {
    if (pending.length) units.push({ title: title || shortTitle(pending[0]), ref, sentences: pending });
    pending = [];
    size = 0;
  }
  const rows = text.split('\n');
  if (src.isScannedOcr && !/^--- (Sayfa|Slayt) /m.test(text) && !/^\|.*\|$/m.test(text)) {
    return scannedUnit(rows, '');
  }
  const scans = new Set(src.recoveredPages);
  // Distinguish chapter running headers from numbered subsection headings.
  const repeated = new Map<string, number>();
  rows.forEach((line, i) => {
    if (/^--- Sayfa /.test(rows[i - 1] || '') && isHeading(line)) repeated.set(line, (repeated.get(line) || 0) + 1);
  });
  let subsection = '', chapter = '';
  let columns: string[] = [];
  for (let row = 0; row < rows.length; row++) {
    const raw = rows[row];
    const line = raw.trim();
    if (!line) { columns = []; continue; }
    const page = line.match(/^---\s*(Sayfa|Slayt)\s+(\d+)\s*---$/i);
    if (page) {
      flush();
      columns = [];
      ref = page[1] + ' ' + page[2];
      title = '';
      if (scans.has(Number(page[2]))) {
        let after = row + 1;
        while (after < rows.length && !/^--- (Sayfa|Slayt) \d+ ---/.test(rows[after])) after++;
        units.push(...scannedUnit(rows.slice(row+1, after), ref));
        row = after - 1;
      }
      continue;
    }
    if (/^\|.*\|$/.test(line) && /^\|(?:\s*:?-{2,}:?\s*\|){2,}$/.test(rows[row + 1]?.trim() || '')) {
      columns = splitTableRow(line);
      if (!title && !pending.length) title = 'Tablo · ' + columns.join(' / ').slice(0, 72);
      row++;
      continue;
    }
    if (columns.length && /^\|.*\|$/.test(line)) {
      const cells = splitTableRow(line);
      // Bind each value to the column before sampling, including zero and missing cells.
      const fact = cells.length === columns.length
        ? cells.map((v, i) => columns[i] + ': ' + (v || '—')).join(' · ') : line;
      if (size > 1800 && pending.length > 1) flush();
      pending.push(fact);
      size += fact.length;
      continue;
    }
    columns = [];
    if (!pending.length && !title && (repeated.get(line) || 0) > 1) {
      title = chapter === line && subsection ? subsection : cleanTitle(line);
      if (chapter !== line) subsection = '';
      chapter = line;
      continue;
    }
    const wrapped = ref.startsWith('Sayfa') && /^\p{Ll}/u.test(rows[row + 1]?.trim() || '');
    if ((isHeading(line) && (/\p{L}{3}/u.test(line) || /^#/.test(line))) || (!wrapped && /\p{L}{3}/u.test(line) && ref && !pending.length && !title && line.length < 66 &&
        !/[.!?]$/.test(line) && !isMath(line) && /^[\p{Lu}]/u.test(line))) {
      flush();
      title = cleanTitle(line);
      if (/^\d+\.\d+/.test(line)) subsection = title;
      continue;
    }
    // PDF text layers break sentences at the right margin, even after one word.
    let paragraph = line;
    while (ref.startsWith('Sayfa') && (!isMath(paragraph) || /\p{Ll}{4,}-?$/u.test(paragraph)) && !/[.!?:]$/.test(paragraph) && row + 1 < rows.length) {
      const next = rows[row + 1].trim();
      if (!next || /^(---|[•▪|#]|-\s)/.test(next) || isHeading(next) || isMath(next.split(/[.!?]\s/, 1)[0]) || !/^\p{Ll}/u.test(next)) break;
      paragraph = (paragraph.endsWith('-') ? paragraph.slice(0, -1) : paragraph + ' ') + next;
      row++;
    }
    for (const fact of guideSentences(paragraph)) {
      if (ref.startsWith('Sayfa') && pageFragment(fact) &&
          (!/^\p{Ll}{3,}\s/u.test(fact) || /[),;:]$/.test(fact))) continue;
      if (size > 1800 && pending.length > 1) flush();
      pending.push(fact);
      size += fact.length;
    }
  }
  flush();
  return units;
}

// Equal contiguous windows, not a leading slice. Each window keeps its own evidence.
function ranked(lines: string[], count: number): string[] {
  if (lines.length <= count) return lines;
  const score = (s: string) => (isMath(s) ? 4 : 0) + (hasDigits(s) ? 1 : 0)
    + (/tanımlan|denir|nedeni|sonucu|aksine|ancak|bağlı|hariç|gösterir|ifade eder|\p{L}(dir|dır|tir|tır)\./iu.test(s) ? 3 : 0)
    + (s.length >= 35 && s.length <= 200 ? 2 : 0);
  return Array.from({ length: count }, (_, i) => {
    const part = lines.slice(Math.floor(i * lines.length / count), Math.floor((i + 1) * lines.length / count));
    return part.reduce((a, b) => score(b) > score(a) ? b : a);
  });
}

export function buildGuideTopics(sources: ExtractedSourceItem[], depth: SummaryDepth, video = false, request?: StudyRequest) {
  if (request) sources = scopeStudySources(sources, request.instruction);
  for (const src of sources) assertReadableNote(src.text || '');
  const topics: Topic[] = [];
  const warnings: string[] = [];
  const target = video ? (depth === 'short' ? 6 : depth === 'standard' ? 10 : 18)
    : depth === 'short' ? 8 : depth === 'standard' ? 20 : 64;
  const focus = request?.focus;
  const items = sources.map(source => {
    let all = readUnits(source);
    if (source.recoveredPages?.length) {
      const covered = new Set(all.map(u => u.ref));
      const missing = source.recoveredPages.filter(n => !covered.has('Sayfa ' + n) && !covered.has('Slayt ' + n) &&
        !source.indexPages?.includes(n) && source.text.includes('--- Sayfa ' + n + ' ---'));
      if (missing.length) warnings.push(source.name + ' · Tam bir ifade okunamayan sayfalar özete alınmadı (' +
        missing.slice(0, 12).join(', ') + (missing.length > 12 ? '…' : '') + '). Sayfa kontrolünden düzeltebilirsin.');
    }
    if (video) {
      const merged: typeof all = [];
      for (const unit of all) {
        const last = merged.at(-1);
        if (last && last.ref === unit.ref && last.title === unit.title) last.sentences.push(...unit.sentences);
        else merged.push(unit);
      }
      all = merged;
    }
    if (!focus || !request?.exclusive) return { source, units: all };
    // Scope before sampling so a focused request can find even the last page.
    const units = all.flatMap(unit => {
      if (matchesStudyFocus(unit.title, focus)) return [unit];
      const sentences = unit.sentences.filter(s => matchesStudyFocus(s, focus));
      return sentences.length ? [{ ...unit, title: shortTitle(sentences[0]), sentences }] : [];
    });
    return { source, units };
  });
  if (focus && request?.exclusive && !items.some(item => item.units.length)) {
    throw new Error('“' + focus + '” seçili notlarda bulunamadı. Konu adını veya kaynak seçimini kontrol et.');
  }
  const unitCount = items.reduce((n, x) => n + x.units.length, 0);
  items.forEach(({ source, units }, fileIndex) => {
    if (!units.length) {
      warnings.push(source.name + (request?.exclusive ? ' içinde istenen konu bulunamadı.' : ' için okunabilir metin bulunamadı.'));
      return;
    }
    const seen = new Set<string>();
    const n = Math.min(units.length, Math.max(1, Math.round(target * units.length / unitCount)));
    const usedTitles = new Map<string, number>();
    for (let i = 0; i < n; i++) {
      const windowUnits = units.slice(Math.floor(i * units.length / n), Math.floor((i + 1) * units.length / n));
      // Build each video chapter around a coherent passage. Don't splice a
      // definition from one page into an unrelated equation from another.
      const score = (u: typeof units[number]) => lessonScore(u.sentences) + (/\p{L}{3}/u.test(u.title) ? 5 : 0) +
        (focus && matchesStudyFocus(u.title + ' ' + u.sentences.join(' '), focus) ? 100 : 0);
      const group = video ? [windowUnits.map(unit => ({ unit, score: score(unit) }))
        .reduce((a, b) => b.score > a.score ? b : a).unit] : windowUnits;
      const locations = new Map<string, string>();
      const lines = group.flatMap(u => u.sentences.filter(s => {
        const key = signature(s);
        if (seen.has(key)) return false;
        seen.add(key);
        locations.set(s, [source.name, u.ref].filter(Boolean).join(' · '));
        return true;
      }));
      if (!lines.length) continue;
      const refs = distinct(group.map(g => g.ref).filter(Boolean));
      const range = refs.length > 1 ? refs[0] + ' – ' + refs[refs.length - 1] : refs[0];
      const headings = group.filter(u => u.title !== shortTitle(u.sentences[0]) && /\p{L}{3}/u.test(u.title));
      const titles = distinct((headings.length ? headings : group).map(g => g.title)).filter(Boolean)
        .filter(t => !range?.startsWith('Sayfa') || (!/^(?:Devam|Kaynakça|Örnek|Özet|Motivasyon)$|\bRAW\b|Üniversitesi$|^(?:Figure|Table|EXAMPLE) \d|^[^\p{Lu}\d]/u.test(t)
          && !/[,:;]$|\b(?:ve|bir|için|ile|veya|göre|ancak)$/.test(t) && !isMath(t)));
      const heading = titles.length > 1 && titles[0].length + titles[titles.length - 1].length < 74
        ? titles[0] + ' · ' + titles[titles.length - 1] : titles[0] || range || source.name;
      const occurrence = (usedTitles.get(heading) || 0) + 1;
      usedTitles.set(heading, occurrence);
      const evidence = video ? teachingLines(lines, 24) : lines.length > 28 ? [lines[0], ...ranked(lines.slice(1, -1), 26), lines[lines.length - 1]] : lines;
      topics.push({
        id: 'source-' + fileIndex + '-' + i,
        lesson: video, spansUnits: group.length > 1, focus,
        title: occurrence === 1 ? heading : heading + ' (' + occurrence + ')',
        ref: [source.name, range].filter(Boolean).join(' · '),
        evidence, evidenceRefs: evidence.map(line => locations.get(line) || source.name),
      });
    }
  });
  if (focus && !request?.exclusive) {
    const relevant = (t: Topic) => matchesStudyFocus(t.title + ' ' + t.evidence.join(' '), focus);
    const hits = topics.filter(relevant);
    if (!hits.length) warnings.push('“' + focus + '” kaynakta bulunamadı. Dışarıdan bilgi eklenmedi.');
    else return { topics: [...hits, ...topics.filter(t => !relevant(t))], warnings };
  }
  return { topics, warnings };
}

export function orderChapters(topics: Topic[], chapters?: VideoScenarioChapter[]): Topic[] {
  if (!chapters?.length) return topics;
  return chapters.map(ch => {
    const exact = topics.find(topic => topic.id === ch.id);
    const query = new Set(words(ch.title + ' ' + ch.focusNotes).filter(w => w.length >= 4));
    const matches = exact ? [] : topics.map(topic => ({
      topic, score: distinct(words(topic.title + ' ' + topic.evidence.join(' '))).filter(w => query.has(w)).length,
    })).sort((a,b) => b.score - a.score);
    const topic = exact || (matches[0]?.score ? matches[0].topic : undefined);
    if (!topic) throw new Error('“' + ch.title + '” için notta bir eşleşme yok. Bölüm adını veya odağını düzenle.');
    return { ...topic, title: ch.title, focus: ch.focusNotes, visual: ch.diagramType };
  });
}

// Ground an AI sentence in a single source passage. Never rewrite numerical claims,
// equations or their signs: use the original sentence instead.
export function supportedSentence(candidate: string, topic: Topic) {
  if (!candidate || candidate.length > 420 || /https?:|\[Ek Açıklama\]|sınavda (kesin|çıka)|yapay zekâ/i.test(candidate)) return false;
  // Word overlap alone cannot prove direction, negation or attribution.
  const exact = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim();
  return topic.evidence.some(s => exact(s) === exact(candidate));
}

export function factRole(line: string) {
  if (isMath(line)) return 'Bağıntı';
  if (/örneğin|örnek|mesela|söz gelimi/iu.test(line)) return 'Örnek';
  if (/ancak|oysa|aksine|farklı|karşılık|buna karşın/iu.test(line)) return 'Ayrım';
  if (/hariç|istisna|yalnızca|koşul|şart|olmadıkça/iu.test(line)) return 'Koşul';
  if (/neden|çünkü|sonuc|sonuç|yol aç|dolayı|bu yüzden|bağlı/iu.test(line)) return 'İlişki';
  if (/denir|tanımlan|ifade eder|anlamına gelir/iu.test(line)) return 'Tanım';
  return 'Ana fikir';
}

export function composeSection(topic: Topic, depth: SummaryDepth, aiText = '') {
  const budget = depth === 'short' ? 2 : depth === 'standard' ? 4 : depth === 'textbook' ? 18 : 12;
  const limit = topic.lesson ? Math.min(budget, topic.evidence.length) : Math.min(budget, Math.max(topic.spansUnits ? 2 : 1, Math.ceil(topic.evidence.length *
    (depth === 'short' ? 0.32 : depth === 'standard' ? 0.65 : 1))));
  const accepted = guideSentences(stripTechnicalMarkup(aiText).replace(/^#+ .*$/gm, ''))
    .filter(line => supportedSentence(line, topic));
  const quantitative = topic.evidence.filter(s => isMath(s) || /[−-]\d|%\s*\d/.test(s));
  const facts = ranked(topic.evidence, limit);
  // Reserve room for a core definition and a source equation before any expansion.
  const focusWords = new Set(words(topic.focus || '').filter(w => w.length > 3));
  const focused = topic.evidence.find(s => words(s).some(w => focusWords.has(w)));
  const details = ['Tanım', 'İlişki', 'Koşul', 'Ayrım', 'Örnek'].flatMap(role =>
    topic.evidence.filter(s => factRole(s) === role).slice(0, 1));
  const end = topic.evidence[topic.evidence.length - 1];
  const tail = topic.spansUnits || topic.evidence.length > 8 ? [end] : [];
  // Reserve one representative fact per page in a grouped chapter before
  // spending the remaining space on secondary details from a single page.
  const pages = new Map<string, string[]>();
  topic.evidenceRefs?.forEach((ref, i) => {
    if (!pages.has(ref)) pages.set(ref, []);
    pages.get(ref)!.push(topic.evidence[i]);
  });
  const coverage = pages.size > 1 ? ranked([...pages.values()].map(lines => ranked(lines, 1)[0]), limit) : [];
  const script = topic.lesson ? teachingLines(topic.evidence, budget) : [];
  const pool = [...(focused ? [focused] : []), ...script, focused || accepted[0] || topic.evidence[0], ...(topic.spansUnits ? tail : []),
    ...quantitative.slice(0, 1), ...(topic.spansUnits ? [] : tail),
    ...coverage, ...accepted, ...details, ...quantitative.slice(1), ...facts, ...topic.evidence];
  const selected: string[] = [];
  for (const sentence of pool) {
    if (selected.length >= limit) break;
    // A single changed word can reverse a claim. Only merge exact repeats.
    if (selected.some(prev => signature(prev) === signature(sentence))) continue;
    selected.push(sentence);
  }
  // Restore the source's causal order after ranking.
  selected.sort((a, b) => {
    const pos = (line: string) => {
      const index = topic.evidence.indexOf(line);
      return index < 0 ? topic.evidence.length : index;
    };
    return pos(a) - pos(b);
  });
  const section: SummarySection = {
    heading: topic.title, pageRange: topic.ref,
    takeaways: (depth === 'comprehensive' || depth === 'textbook') && selected.length > 3
      ? details.filter(s => selected.includes(s)).slice(0, 3).map(s => factRole(s) + ' · ' + s) : [],
    content: selected.map((s, i) => (i && (isMath(s) || isMath(selected[i - 1]) || s.includes(' · ') || i % 3 === 0 || !/[.!?]$/.test(selected[i-1])) ? '\n\n' : i ? ' ' : '') + s).join(''),
  };
  const preferred = accepted.find(line => selected.includes(line));
  return { section, highlight: preferred || selected[0], usedModel: !!preferred };
}

// Keep column bindings from an actual table instead of inventing a comparison.
export function firstSourceTable(sources: ExtractedSourceItem[]) {
  for (const source of sources) {
    const rows = studyBody(source.text).text.split('\n').map(s => s.trim());
    const cells = splitTableRow;
    for (let i = 1; i < rows.length; i++) {
      if (!/^\|[\s|:-]+\|$/.test(rows[i]) || !/^\|.*\|$/.test(rows[i - 1])) continue;
      const columns = cells(rows[i - 1]);
      if (columns.length < 2 || columns.length > 8 || columns.some(c => !c)) continue;
      const data: string[][] = [];
      for (let j = i + 1; j < rows.length && /^\|.*\|$/.test(rows[j]); j++) {
        const row = cells(rows[j]);
        if (row.length === columns.length) data.push(row);
      }
      if (data.length) return {
        title: source.name + (data.length > 12 ? ' · İlk 12 satır' : ' · Kaynak tablosu'),
        columns, rows: data.slice(0, 12),
      };
    }
  }
}

export function practiceQuestions(topics: Topic[], selected: GuideFormat[], requested?: number, level?: DifficultyLevel): GuideQuestion[] {
  const basic = basicPractice(topics, selected, requested);
  if (!level) return basic;
  return enrichPractice(topics, selected, basic, requested ?? Math.max(4, basic.length), level);
}

function basicPractice(topics: Topic[], selected: GuideFormat[], requested?: number): GuideQuestion[] {
  if (!selected.length) return [];
  const bank = topics.flatMap(topic => topic.evidence.flatMap((text, index) => {
    // A suspect transcription can be reviewed, but must not become an answer key.
    if (reviewHint(text) || uncertainLine(text)) return [];
    const ref = topic.evidenceRefs?.[index] || topic.ref;
    const equation = text.match(/^([\p{L}][\p{L}\d_()'₀-₉²³]{0,16}|P\([^()=]{1,25}\))\s*=\s*([^=!?;]{1,82}?)\.?$/u);
    const fields = text.split(' · ').map(cell => cell.split(': '));
    const data = fields.length > 1 && fields.length <= 10 && fields.every(pair => pair.length === 2 && pair[0] && pair[1]);
    const targets = !data || fields[0][1] === '—' ? [] : fields.slice(1).flatMap(([column, value], i) =>
      /^[%−+-]?\s*\d+(?:[.,]\d+)*%?$/.test(value) ? [{
        key: fields[0].join(': '), column, value,
        group: JSON.stringify([topic.id, ref, fields.map(f => f[0]), i]),
      }] : []);
    if (targets.length) return targets.map(cell => ({ text, topic, ref, equation: null, cell }));
    if (isMath(text) ? !equation : text.length < 24 || text.length > 245) return [];
    return [{ text, topic, ref, equation, cell: undefined }];
  }));
  if (!bank.length) return [];
  const questions: GuideQuestion[] = [];
  const byColumn = new Map<string, NonNullable<typeof bank[number]['cell']>[]>();
  for (const { cell } of bank) {
    if (!cell) continue;
    if (!byColumn.has(cell.group)) byColumn.set(cell.group, []);
    byColumn.get(cell.group)!.push(cell);
  }
  // Prefer a course term over a connector or an introductory adverb.
  const termsOf = (text: string) => (text.match(/\p{L}{5,}/gu) || []).filter(w =>
    !/^(?:olarak|ancak|bunun|olduğu|sonucu|sadece|örneğin|örnek|dolayı|nedeniyle|böylece|çünkü|büyük|önemli|özellikle|üzerinde|sonra|önce|arasında|fakat|diğer|genellikle|durumda|bulunur|kabul|denir|mesela|olursa|edilir|kadar|zaman|ifade|göre|ortaya|çıkar|yapılan|şekilde|tarafından)$/iu.test(w));
  const terms = distinct(bank.filter(b => !b.equation && !b.cell).flatMap(b => termsOf(b.text).map(lower)));
  const formulas = bank.flatMap(b => b.equation ? [b.equation] : []);
  const choices = distinct(selected) as GuideFormat[];
  const count = requested ?? Math.min(8, Math.max(choices.length, Math.min(topics.length, choices.length * 2)));
  const asked = new Set<string>();
  const pool = bank.length <= count ? bank : Array.from({ length: count }, (_, i) => bank[Math.floor(i * bank.length / count)]);
  const candidates = [...pool, ...bank.filter(b => !pool.includes(b))];
  for (let i = 0; i < candidates.length * choices.length && questions.length < count; i++) {
    const format = choices[(i % candidates.length + Math.floor(i / candidates.length)) % choices.length];
    const { text, topic, ref, equation, cell } = candidates[i % candidates.length];
    const topicTerms = words(topic.title);
    const tokens = termsOf(text);
    const word = tokens.find(w => topicTerms.includes(lower(w))) || tokens[0];
    const base = { format, ref, sectionRef: topic.ref, evidence: text };
    const heading = isMath(topic.title) || text.startsWith(topic.title) ? ref || 'Ders notu' : topic.title;
    const add = (q: GuideQuestion) => {
      if (asked.has(signature(q.prompt))) return;
      asked.add(signature(q.prompt));
      questions.push(q);
    };
    if (cell) {
      // A value can only be compared with the same column on the same source page.
      const peers = byColumn.get(cell.group)!;
      if (format === 'boolean' || peers.some(p => p.key === cell.key && p.value !== cell.value)) continue;
      const options = distinct(peers.map(p => p.value).filter(v => v !== cell.value)).slice(0, 3);
      if (format === 'test' && options.length < 2) continue;
      const prompt = 'Tabloda “' + cell.key + '” satırında “' + cell.column + '” ' +
        (format === 'gap' ? 'değeri _____' : 'değeri kaçtır?');
      add({ ...base, prompt, answer: cell.value, options: format === 'test'
        ? [cell.value, ...options].sort((a, b) => a.localeCompare(b, 'tr')) : undefined });
    } else if (equation) {
      const [, variable, expression] = equation;
      if (format === 'written') {
        add({ ...base, prompt: '“' + heading + '” bölümünde ' + variable + ' hangi bağıntıyla hesaplanır? Formülü yaz.', answer: text });
      } else if (format === 'gap' || format === 'test') {
        // Use only other expressions from the note. Do not invent a coefficient or sign.
        const alternatives = distinct(formulas.filter(f => f[1] !== variable && lower(f[2]) !== lower(expression))
          .map(f => f[2])).slice(0, 3);
        if (format === 'test' && alternatives.length < 2) continue;
        add({ ...base, prompt: '“' + heading + '” bölümüne göre tamamla. ' + variable + ' = _____', answer: expression,
          options: format === 'test' ? [expression, ...alternatives].sort((a, b) => a.localeCompare(b, 'tr')) : undefined });
      }
    } else if (format === 'written') {
      if (!word) continue;
      const definition = text.match(/^([^,]{2,50}),\s+.{8,}(?:ifade eder|denir|anlamına gelir|[td][ıiuü]r)\.?$/iu);
      const relationship = text.match(/^(.{6,80}?(?:arttığında|azaldığında|düştüğünde|yükseldiğinde|artarsa|azalırsa))\s*,?\s+/iu);
      const prompt = relationship ? relationship[1] + ' ne olur? Nottaki ilişkiyi açıkla.'
        : definition ? 'Notta “' + definition[1] + '” nasıl tanımlanıyor?'
        : '“' + heading + '” bölümünde “' + word + '” ile ilgili temel bilgiyi kendi cümlelerinle açıkla.';
      add({ ...base, prompt, answer: text });
    } else if (format === 'boolean') {
      const opposite: Record<string, string> = {
        artar: 'azalır', azalır: 'artar', bağımsızdır: 'bağımlıdır', düşer: 'yükselir', yükselir: 'düşer',
        pozitiftir: 'negatiftir', negatiftir: 'pozitiftir', zorunludur: 'isteğe bağlıdır',
      };
      const altered = questions.length % 2 === 0 ? text : text.replace(/(artar|azalır|bağımsızdır|düşer|yükselir|pozitiftir|negatiftir|zorunludur)(?=[.!?]?$)/u,
        token => opposite[token]);
      add({ ...base, prompt: altered, answer: altered === text ? 'Doğru. ' + text : 'Yanlış. ' + text });
    } else if (word) {
      const prompt = text.replace(word, '_____');
      const options = format === 'test'
        ? [lower(word), ...terms.filter(t => !lower(text).includes(t))
          .sort((a, b) => Number(b.endsWith(lower(word).slice(-2))) - Number(a.endsWith(lower(word).slice(-2)))).slice(0, 3)].sort((a, b) => a.localeCompare(b, 'tr'))
        : undefined;
      if (options && options.length < 2) continue;
      add({ ...base, prompt, answer: word, options });
    }
  }
  return questions;
}
