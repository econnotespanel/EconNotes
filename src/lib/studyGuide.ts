import { assertReadableNote } from './sourceReadability';
import { matchesStudyFocus } from './studyRequest';
import type { StudyRequest } from '@/types/study';
import { stripTechnicalMarkup } from './academicTextSanitizer';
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
  spansUnits?: boolean;
  focus?: string;
  visual?: VideoScenarioChapter['diagramType'];
}

// Keep the multimodal path for scans where OCR produced no usable note.
export function needsVisualAnalysis(sources: ExtractedSourceItem[]) {
  return sources.some(s => Boolean(s.images?.length) && (
    /\[(?:Taranmış PDF|Görsel Ders Notu:)/iu.test(s.text || '') || readUnits(s).length === 0
  ));
}

const lower = (s: string) => s.toLocaleLowerCase('tr-TR');
const words = (s: string): string[] => lower(s).match(/[\p{L}\p{N}]+/gu) || [];
const signature = (s: string) => s.normalize('NFC').replace(/\s+/gu, ' ').trim().replace(/[.!?]+$/, '');
const isMath = (s: string) => /[=≤≥≈<>±∑∫√]|\\(?:frac|sum|sqrt)|[−-]\d+[,.]\d+/.test(s);
const hasDigits = (s: string) => /\d/.test(s);
const distinct = (values: string[]) => Array.from(new Set(values));
const isHeading = (s: string) => s.length <= 92 && !isMath(s) && !/[.!?]$/.test(s)
  && /\p{L}/u.test(s) && (/^(?:#{1,6} |\d+(?:\.\d+)*[.)-]?\s+\p{Lu}|(?:Ünite|Bölüm|Hafta) \d+)/u.test(s)
  || (s === s.toLocaleUpperCase('tr-TR') && s.length > 4) || /:$/.test(s));
const cleanTitle = (s: string) => s.replace(/^(?:#+\s*|\d+(?:\.\d+)*[.)-]\s+)/, '').replace(/:$/, '').trim();
const shortTitle = (s: string) => s.split(/\s+/).slice(0, 7).join(' ').replace(/[.,:;]+$/, '');

// Decimal points, initials and minus signs must survive both narration and extraction.
export function guideSentences(raw: string): string[] {
  const s = raw.replace(/\*\*|`/g, '').replace(/^[-•▪]\s+/gm, '').trim();
  return s.split(/\n+|(?<=[!?])\s+|(?<!\b(?:Dr|Prof|örn|vb|vs|bkz))(?<=\.)\s+(?=[\p{Lu}\d(“])/u)
    .map(v => v.replace(/\s+/g, ' ').trim())
    .filter(v => (isMath(v) && v.length >= 3) || (v.length >= 9 && /\p{L}/u.test(v)));
}

function readUnits(src: ExtractedSourceItem) {
  const units: { title: string; ref: string; sentences: string[] }[] = [];
  const text = stripTechnicalMarkup(src.text || '').replace(/\r/g, '')
    .replace(/\[(?:UYARI:|Taranmış PDF|Görsel Ders Notu:|Ses Kaydı:|Slayt Tablosu|Tablo\b)[^\]]*\]/giu, '');
  let ref = '', title = '', pending: string[] = [], size = 0;
  function flush() {
    if (pending.length) units.push({ title: title || shortTitle(pending[0]), ref, sentences: pending });
    pending = [];
    size = 0;
  }
  const rows = text.split('\n');
  for (let row = 0; row < rows.length; row++) {
    const raw = rows[row];
    const line = raw.trim();
    if (!line || /^\|[\s|:-]+\|$/.test(line)) continue;
    const page = line.match(/^---\s*(Sayfa|Slayt)\s+(\d+)\s*---$/i);
    if (page) {
      flush();
      ref = page[1] + ' ' + page[2];
      title = '';
      continue;
    }
    const wrapped = ref.startsWith('Sayfa') && /^\p{Ll}/u.test(rows[row + 1]?.trim() || '');
    if (isHeading(line) || (!wrapped && ref && !pending.length && !title && line.length < 66 &&
        !/[.!?]$/.test(line) && !isMath(line) && /^[\p{Lu}]/u.test(line))) {
      flush();
      title = cleanTitle(line);
      continue;
    }
    // PDF text layers break sentences at the right margin, even after one word.
    let paragraph = line;
    while (ref.startsWith('Sayfa') && !/[.!?:]$/.test(paragraph) && row + 1 < rows.length) {
      const next = rows[row + 1].trim();
      if (!next || /^(---|[•▪|#]|-\s)/.test(next) || isHeading(next) || !/^\p{Ll}/u.test(next)) break;
      paragraph = (paragraph.endsWith('-') ? paragraph.slice(0, -1) : paragraph + ' ') + next;
      row++;
    }
    for (const fact of guideSentences(paragraph.replace(/^\||\|$/g, '').replace(/\s*\|\s*/g, ' · '))) {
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
  for (const src of sources) assertReadableNote(src.text || '');
  const topics: Topic[] = [];
  const warnings: string[] = [];
  const target = video ? (depth === 'short' ? 6 : depth === 'standard' ? 10 : 18)
    : depth === 'short' ? 8 : depth === 'standard' ? 20 : 64;
  const focus = request?.focus;
  const items = sources.map(source => {
    const all = readUnits(source);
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
      const group = units.slice(Math.floor(i * units.length / n), Math.floor((i + 1) * units.length / n));
      const lines = group.flatMap(u => u.sentences).filter(s => {
        const key = signature(s);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      if (!lines.length) continue;
      const refs = distinct(group.map(g => g.ref).filter(Boolean));
      const range = refs.length > 1 ? refs[0] + ' – ' + refs[refs.length - 1] : refs[0];
      const titles = distinct(group.map(g => g.title)).filter(Boolean);
      const heading = titles.length > 1 && titles[0].length + titles[titles.length - 1].length < 74
        ? titles[0] + ' · ' + titles[titles.length - 1] : titles[0] || source.name;
      const occurrence = (usedTitles.get(heading) || 0) + 1;
      usedTitles.set(heading, occurrence);
      topics.push({
        id: 'source-' + fileIndex + '-' + i,
        spansUnits: group.length > 1, focus,
        title: occurrence === 1 ? heading : heading + ' (' + occurrence + ')',
        ref: [source.name, range].filter(Boolean).join(' · '),
        evidence: lines.length > 28 ? [lines[0], ...ranked(lines.slice(1, -1), 26), lines[lines.length - 1]] : lines,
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
  const limit = Math.min(budget, Math.max(topic.spansUnits ? 2 : 1, Math.ceil(topic.evidence.length *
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
  const pool = [focused || accepted[0] || topic.evidence[0], ...(topic.spansUnits ? tail : []),
    ...quantitative.slice(0, 1), ...(topic.spansUnits ? [] : tail),
    ...accepted, ...details, ...quantitative.slice(1), ...facts, ...topic.evidence];
  const selected: string[] = [];
  for (const sentence of pool) {
    if (selected.length >= limit) break;
    const sentenceWords = new Set(words(sentence));
    if (selected.some(prev => {
      if (signature(prev) === signature(sentence)) return true;
      if (depth === 'comprehensive' || depth === 'textbook') return false;
      if (isMath(prev) || isMath(sentence) || hasDigits(prev) || hasDigits(sentence)) return false;
      const existing = new Set(words(prev));
      return [...sentenceWords].filter(w => existing.has(w)).length / Math.max(existing.size, sentenceWords.size, 1) >= 0.83;
    })) continue;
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
    content: selected.map((s, i) => (i && (isMath(s) || i % 3 === 0) ? '\n\n' : i ? ' ' : '') + s).join(''),
  };
  const preferred = accepted.find(line => selected.includes(line));
  return { section, highlight: preferred || selected[0], usedModel: !!preferred };
}

// Keep column bindings from an actual table instead of inventing a comparison.
export function firstSourceTable(sources: ExtractedSourceItem[]) {
  for (const source of sources) {
    const rows = source.text.split('\n').map(s => s.trim());
    const cells = (line: string) => line.slice(1, -1).split('|').map(c => c.trim());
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

export function practiceQuestions(topics: Topic[], selected: GuideFormat[], requested?: number): GuideQuestion[] {
  if (!selected.length) return [];
  const bank = topics.flatMap(t => t.evidence.filter(s => !isMath(s) && s.length >= 30 && s.length <= 245)
    .map(s => ({ text: s, topic: t })));
  if (!bank.length) return [];
  const questions: GuideQuestion[] = [];
  // Prefer a course term over a connector or an introductory adverb.
  const termsOf = (text: string) => (text.match(/\p{L}{5,}/gu) || []).filter(w =>
    !/^(?:olarak|ancak|bunun|olduğu|sonucu|sadece|örneğin|örnek|dolayı|nedeniyle|böylece|çünkü|büyük|önemli|özellikle|üzerinde|sonra|önce|arasında|fakat|diğer|genellikle|durumda|bulunur|kabul|denir|mesela|olursa|edilir|kadar|zaman|ifade|göre|ortaya|çıkar|yapılan|şekilde|tarafından)$/iu.test(w));
  const terms = distinct(bank.flatMap(b => termsOf(b.text).map(lower)));
  const choices = distinct(selected) as GuideFormat[];
  const count = requested ?? Math.min(8, Math.max(choices.length, Math.min(topics.length, choices.length * 2)));
  const asked = new Set<string>();
  const pool = bank.length <= count ? bank : Array.from({ length: count }, (_, i) => bank[Math.floor(i * bank.length / count)]);
  const candidates = [...pool, ...bank.filter(b => !pool.includes(b))];
  for (let i = 0; i < candidates.length * choices.length && questions.length < count; i++) {
    const format = choices[(i % candidates.length + Math.floor(i / candidates.length)) % choices.length];
    const { text, topic } = candidates[i % candidates.length];
    const topicTerms = words(topic.title);
    const tokens = termsOf(text);
    const word = tokens.find(w => topicTerms.includes(lower(w))) || tokens[0];
    const base = { format, ref: topic.ref, evidence: text };
    const add = (q: GuideQuestion) => {
      if (asked.has(signature(q.prompt))) return;
      asked.add(signature(q.prompt));
      questions.push(q);
    };
    if (format === 'written') {
      if (!word) continue;
      add({ ...base, prompt: '“' + topic.title + '” bölümünde “' + word + '” ifadesi hangi bağlamda kullanılıyor? Kendi cümlelerinle açıkla.', answer: text });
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
