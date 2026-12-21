import { INDEX_ONLY, studyBody } from './studyText';
import type { ExtractedSourceItem } from '@/types/study';
import type { SearchHit } from './neural/vectorIndex';

type Page = { kind: 'Sayfa' | 'Slayt'; number: number; text: string };

const fold = (s: string) => s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i');
const clean = (s: string) => s.replace(/^\s*\[UYARI:[^\n]*\]\s*$/gm, '').trim();

export function readPages(source: ExtractedSourceItem): Page[] {
  const parts = source.text.split(/^--- (Sayfa|Slayt) (\d+) ---[ \t]*\r?$/gm);
  const missing = new Set(source.unreadablePages);
  const pages: Page[] = [];
  for (let i = 1; i < parts.length; i += 3) {
    const text = clean(parts[i + 2]);
    const number = Number(parts[i + 1]);
    if (text && !missing.has(number)) pages.push({ kind: parts[i] as Page['kind'], number, text });
  }
  return pages;
}

function pageSelection(instruction: string) {
  // Remove quantities first so “sayfa 2, 10 test sorusu” selects only page 2.
  const input = fold(instruction).replace(/[–—]/g, '-')
    .replace(/\b\d+\s+(?:(?:adet|tane|karisik|zor|kolay|test|klasik)\s+)*(?:soru\w*|test|quiz|dakika\w*)\b/g, ' ')
    .replace(/\b(\d+)\.(?=\s*(?:ve|ile|,|-))/g, '$1');
  const selection = new Set<number>();
  let slidesOnly = false;
  const pattern = /\b(?:(sayfa|slayt)\s*[:#]?\s*(\d+(?:\s*(?:-|ile|ve|,)\s*\d+)*)|(\d+(?:\s*(?:-|ile|ve|,)\s*\d+)*)\s*\.?\s*(sayfa|slayt)(?:lar)?(?:da|de|ta|te|dan|den|tan|ten|yi|i|lari|inda|indan|daki|taki|lardaki|sinda|sindan|sini)?)\b/g;
  for (const m of input.matchAll(pattern)) {
    slidesOnly ||= (m[1] || m[4]) === 'slayt';
    for (const part of (m[2] || m[3]).split(/\s*(?:ve|,)\s*/)) {
      const [start, end = start] = part.split(/\s*(?:-|ile)\s*/).map(Number);
      if (start < 1 || end < start || end > 10000) throw new Error('Geçerli bir sayfa aralığı yaz. Örneğin 3–6. sayfalar.');
      for (let i = start; i <= end; i++) selection.add(i);
    }
  }
  return { selection, slidesOnly };
}

// Keep the source identity and original page numbers. Never index this temporary subset.
export function scopeStudySources(sources: ExtractedSourceItem[], instruction: string) {
  const { selection, slidesOnly } = pageSelection(instruction);
  if (!selection.size) return sources;
  const found = new Set<number>();
  const navigation = new Set<number>();
  const selected = sources.flatMap(src => {
    const body = studyBody(src.text);
    const pages = readPages({ ...src, text: body.text }).filter(p => selection.has(p.number) && (!slidesOnly || p.kind === 'Slayt'));
    const navigationPages = src.indexPages || body.indexPages;
    const excluded = new Set(navigationPages.filter(n => selection.has(n)));
    const usable = pages.filter(p => {
      if (!excluded.has(p.number) && !studyBody(p.text).onlyIndex) return true;
      excluded.add(p.number);
      return false;
    });
    for (const number of excluded) navigation.add(number);
    if (!usable.length) return [];
    const flagged = body.excludedPages.filter(n => selection.has(n));
    const text = usable.map(p => {
      found.add(p.number);
      return '--- ' + p.kind + ' ' + p.number + ' ---\n' + p.text;
    }).join('\n\n');
    return [{ ...src, text, indexPages: [...excluded], images: undefined, audio: undefined, charCount: text.length,
      wordCount: usable.reduce((n,p) => n + p.text.split(/\s+/).length, 0), pagesOrSlides: usable.length,
      totalPagesInFile: undefined, unreadablePages: undefined,
      extractionWarnings: flagged.length ? ['Seçilen sayfalardaki belirsiz satırlar atlandı (' + flagged.join(', ') + ').'] : undefined }];
  });
  if (!found.size && navigation.size) throw new Error(INDEX_ONLY);
  const missing = [...selection].filter(n => !found.has(n) && !navigation.has(n));
  if (missing.length) {
    throw new Error('Seçili notlarda okunabilen ' + (slidesOnly ? 'slayt' : 'sayfa') + ' bulunamadı (' +
      missing.slice(0, 10).join(', ') + (missing.length > 10 ? '…' : '') +
      '). Numaraları kontrol et veya eksik bölümü ayrıca yükle.');
  }
  return selected;
}

const stop = new Set('nedir nasil neden icin hangi bunu anlat acikla ornek soru sadece benim bana gore notum notta notlar ders notu sayfa slayt olarak arasinda misin ver daha konuyu hakkinda kisaca'.split(' '));
function tokens(s: string) {
  // Numeric terms are indivisible: -0,75, 0,75 and 0,750 are distinct source values.
  return fold(s).replace(/−/g, '-').match(/-?\d+(?:[.,]\d+)+|[a-z0-9]+/g) || [];
}

function passages(text: string) {
  const result: string[] = [];
  for (let start = 0; start < text.length;) {
    let end = Math.min(start + 1150, text.length);
    if (end < text.length) {
      const tail = text.slice(start + 650, end);
      const breakAt = Math.max(tail.lastIndexOf('. '), tail.lastIndexOf('\n'));
      const split = breakAt < 0 ? tail.lastIndexOf(' ') : breakAt;
      if (split >= 0) end = start + 651 + split;
    }
    const part = text.slice(start, end).trim();
    if (part) result.push(part);
    start = end;
  }
  return result;
}

// Search every readable page, including when the semantic index is still being built.
export function searchStudySources(sources: ExtractedSourceItem[], question: string, limit = 12): SearchHit[] {
  const keys = [...new Set(tokens(question).filter(k => k.length >= 3 && !stop.has(k)))].slice(0, 24);
  const rows = sources.flatMap(src => {
    const { text: body } = studyBody(src.text);
    if (!body) return [];
    const pages = readPages({ ...src, text: body });
    const sections = pages.length ? pages.map(p => ({ title: p.kind + ' ' + p.number, text: p.text }))
      : [{ title: '', text: clean(body) }];
    let index = 0;
    return sections.flatMap(section => passages(section.text).map(text => {
      const words = tokens(text);
      const terms = new Set(words);
      const matched = keys.map(k => terms.has(k) ? (/\d[.,]\d/.test(k) ? 2 : 1) : k.length >= 5 && !/\d/.test(k) &&
        words.some(t => t.startsWith(k) || (t.length >= 5 && k.startsWith(t))) ? 0.65 : 0);
      return { src, text, index: index++, title: section.title, matched, score: 0 };
    }));
  });
  const weights = keys.map((_, i) => 1 + Math.log((rows.length + 1) / (1 + rows.filter(r => r.matched[i]).length)));
  for (const row of rows) row.score = row.matched.reduce<number>((n, m, i) => n + m * weights[i], 0);
  const ranked = rows.filter(r => r.score > 0).sort((a, b) => b.score - a.score);
  const selected = new Set<typeof rows[number]>();
  // Give each matching file a turn before taking additional passages from one file.
  const represented = new Set<string>();
  for (const r of ranked) {
    if (selected.size >= limit) break;
    if (!represented.has(r.src.id)) selected.add(r);
    represented.add(r.src.id);
  }
  for (const r of ranked) {
    if (selected.size >= limit) break;
    selected.add(r);
  }
  if (!ranked.length) {
    const count = Math.min(rows.length, limit);
    for (let i = 0; i < count; i++) selected.add(rows[Math.round(i * (rows.length - 1) / Math.max(1, count - 1))]);
  }
  return Array.from(selected, ({ src, text, title, index, score }) => ({
    chunk: { id: 'passage-' + src.id + '-' + index, docId: 'direct-' + src.id, docTitle: src.name,
      course: src.course || src.detectedCourse || null, sectionHeading: title || 'Bölüm ' + (index + 1),
      chunkIndex: index, text, tokens: [], updatedAt: 0 },
    score, lexicalScore: score, semanticScore: 0,
  }));
}
