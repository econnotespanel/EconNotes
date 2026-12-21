import { stripTechnicalMarkup } from './academicTextSanitizer';
import { assertReadableNote } from './sourceReadability';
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
