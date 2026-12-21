import { stripTechnicalMarkup } from './academicTextSanitizer';
import { assertReadableNote, uncertainLine } from './sourceReadability';
import { numericLines } from './studyText';
import type { ExtractedSourceItem } from '@/types/study';

// A symbol survives local object spreads but is omitted from JSON, storage and worker messages.
const original = Symbol('study-original');
export type ReviewSource = ExtractedSourceItem & { [original]?: File };

export function attachOriginal(source: ReviewSource, file: File) {
  if (/\.(?:pdf|jpe?g|png|webp)$/i.test(file.name)) source[original] = file;
}

export function originalFile(source: ReviewSource) {
  return source[original];
}

// Apply edits to specific occurrences. Repeated formulas on other pages must stay unchanged.
export function reviseNumbers(source: ReviewSource, edits: Map<number, string>): ExtractedSourceItem {
  if (source.kind !== 'file' || !edits.size) throw new Error('Düzenlenecek bir dosya satırı seç.');
  const lines = source.text.split('\n');
  const allowed = new Set(numericLines(source.text).map(row => row.index));
  for (const [index, value] of edits) {
    const replacement = stripTechnicalMarkup(value, { singleLine: true });
    if (!allowed.has(index) || !replacement || /[\r\n]/.test(value) || /^---\s*(Sayfa|Slayt)\b/i.test(replacement)) {
      throw new Error('Her alan için tek satır yaz. Sayfa başlıklarını değiştiremezsin.');
    }
    if (uncertainLine(replacement)) throw new Error('Satır hâlâ okunamıyor. Kaynaktaki ifadeyi kontrol et.');
    if (/^\|.*\|$/.test(lines[index]) &&
        (!/^\|.*\|$/.test(replacement) || replacement.split('|').length !== lines[index].split('|').length)) {
      throw new Error('Tabloyu düzenlerken sütun ayraçlarını (|) koru.');
    }
    lines[index] = replacement;
  }
  const text = lines.join('\n');
  assertReadableNote(text);
  // A new identity prevents stale cached embeddings or completed jobs from overriding edits.
  return { ...source, id: 'file-edit-' + crypto.randomUUID(), text, charCount: text.length, images: undefined,
    wordCount: text.replace(/^--- (?:Sayfa|Slayt) \d+ ---$|^\[UYARI:.*\]$/gm, '').split(/\s+/).filter(Boolean).length };
}

export function pageTranscripts(source?: ExtractedSourceItem) {
  const pages = new Map<number, string>();
  if (!source?.text) return pages;
  const parts = source.text.split(/^--- Sayfa (\d+) ---[ \t]*$/gm);
  if (parts.length === 1) pages.set(1, source.text);
  else for (let i = 1; i < parts.length; i += 2) pages.set(Number(parts[i]), parts[i+1].trim());
  return pages;
}

// Only explicitly reviewed pages replace the local transcription. Keep missing
// page numbers even when the first selected page isn't page one.
export function saveReviewedPages(file: File, count: number, edits: Map<number, string>, source?: ReviewSource) {
  if (!edits.size || !Number.isInteger(count) || count < 1) throw new Error('Önce bir sayfa seç.');
  const pages = pageTranscripts(source);
  for (const [n, draft] of edits) {
    const clean = stripTechnicalMarkup(draft).trim();
    if (!Number.isInteger(n) || n < 1 || n > count || !clean || clean.length > 24000 ||
        /^---\s*(Sayfa|Slayt)\b|\[UYARI:|⟦Okumayı kontrol et⟧|⟦\?⟧/im.test(clean) ||
        clean.split('\n').some(uncertainLine)) {
      throw new Error(n + '. sayfadaki işaretli satırları düzelt veya çıkar. Sayfa numarası ekleme.');
    }
    pages.set(n, clean);
  }
  const text = [...pages].sort(([a],[b]) => a-b).map(([n, row]) => '--- Sayfa ' + n + ' ---\n' + row).join('\n\n');
  assertReadableNote(text);
  const item: ReviewSource = {
    ...source, id: 'file-edit-' + crypto.randomUUID(), name: source?.name || file.name.replace(/\.[^.]+$/, ''),
    kind: 'file', text, images: undefined, pagesOrSlides: count, totalPagesInFile: count,
    unreadablePages: Array.from({ length: count }, (_, i) => i+1).filter(n => !pages.has(n)),
    recoveredPages: source?.recoveredPages?.filter(n => !edits.has(n)), indexPages: undefined,
    extractionWarnings: source?.extractionWarnings?.filter(w => !w.startsWith('PDF içinde okunabilir')),
    wordCount: [...pages.values()].join(' ').trim().split(/\s+/).filter(Boolean).length, charCount: text.length,
  };
  attachOriginal(item, file);
  return item;
}

export function parsePageDraft(answer: string) {
  try {
    const json = JSON.parse(answer.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi,''));
    if (typeof json?.text === 'string' && json.text.trim() && json.text.length <= 24000 &&
        !/^---\s*(Sayfa|Slayt)\b/im.test(json.text)) return stripTechnicalMarkup(json.text).trim();
  } catch { /* A chat reply cannot be used as a transcription. */ }
  throw new Error('Görselden net bir metin alınamadı. Sayfayı doğrudan yazabilir veya daha net bir kopya seçebilirsin.');
}
