// PDF font maps and bad OCR can yield hundreds of characters without a sentence.
// Use several independent signals so a table, initials or a formula aren't enough.
export function garbledText(raw: string): boolean {
  const text = raw.normalize('NFC').replace(/^--- (?:Sayfa|Slayt) \d+ ---$/gm, '').trim();
  const compact = text.replace(/\s/g, '');
  let brokenGlyphs = 0;
  for (let i = 0; i < compact.length; i++) {
    const code = compact.charCodeAt(i);
    if (code === 0xfffd || code <= 8 || (code >= 0xe000 && code <= 0xf8ff)) {
      if (++brokenGlyphs >= 3) return true;
    }
  }
  if (compact.length < 30) return false;
  const words = text.match(/\p{L}+/gu) || [];
  const count = words.length;
  if (count < 6) return false;
  const unusual = (compact.match(/[~{}^<>\\@#_":;•]/g) || []).length;
  const fragments = words.filter(w => w.length < 3).length;
  const mixed = words.filter(w => /\p{Ll}\p{Lu}/u.test(w)).length;
  const coherent = words.filter(w => w.length >= 4 && !/\p{Ll}\p{Lu}/u.test(w) && /[aeıioöuü]/iu.test(w)).length;
  if (coherent > count * 0.24) return false;
  if ((compact.match(/[=∫∑≥≤]/g) || []).length >= count / 6 && mixed < count * 0.12) return false;
  return (unusual >= compact.length * 0.06 && fragments + mixed >= count * 0.42)
    || mixed >= count * 0.32
    || (fragments >= count * 0.78 && count >= 22 && unusual > 2)
    || (count >= 12 && words.every(w => w.length === 1));
}

export function unreadableNote(text: string) {
  const content = text.replace(/^--- (?:Sayfa|Slayt) \d+ ---$|^\[UYARI:.*\]$/gm, '').trim();
  if (!content) return false;
  if (garbledText(content) && !content.includes(CHECK_READING) && !/^--- (Sayfa|Slayt) /m.test(text)) return true;
  const usable = reliableLines(content);
  return !usable || garbledText(usable);
}

export const RETRY_NOTE = 'Notun yazıları güvenilir biçimde okunamadı. Dosyayı yeniden yükle veya metni kopyalayıp yapıştır.';

export function assertReadableNote(text: string) {
  if (unreadableNote(text)) throw new Error(RETRY_NOTE);
}

export function checkReadingCancelled(signal?: AbortSignal) {
  if (signal?.aborted) throw signal.reason || new DOMException('Dosya okuma durduruldu.', 'AbortError');
}

// Kept on the editable transcription, never part of the study text or evidence.
// A text marker survives saving/reopening and cannot drift to another page after edits.
export const CHECK_READING = '⟦Okumayı kontrol et⟧ ';
export const CHECK_HINT = 'Bu satır güvenilir okunamadı. Kaynağıyla karşılaştırıp düzeltene kadar çalışmaya alınmaz.';

// Download watermarks can be the only readable text on a handwritten note.
export function isDownloadStamp(s: string) {
  return /(?:bu not\b.{0,85}tara\p{L}{3,12}|tara[fFtT][ıiİI]n?dan)\s+[ıiİI]nd[ıiİI]r\p{L}{2,16}/iu.test(s);
}

export function uncertainLine(raw: string): boolean {
  const s = raw.trim();
  if (!s || /^--- (?:Sayfa|Slayt) \d+ ---$|^\[UYARI:/.test(s)) return false;
  if (isDownloadStamp(s) || s.startsWith(CHECK_READING.trim()) || /[\uFFFD\uE000-\uF8FF]|[^\P{Cc}\r\n\t]/u.test(s)) return true;
  // A broken exponent, garbled statistic or a stray operator in the margin can
  // change the meaning of a whole equation. Never reconstruct a coefficient here.
  if (/\p{L}\?['’]\p{L}|[£€©]\s*(?:[+=−-]|istatistik)|[«»]\s*\||\|\s*[<>]\s*\||^[|>]\s*>|^\p{L}\s*:\s*>\s/u.test(s)) return true;
  if (/^\|.*\|$/.test(s) && s.split('|').length >= 4) return false;
  if (/^\|\s+\p{Lu}.*\s\p{Ll}\s*[-|]$|^\p{Lu}{2,5}\s+\p{Lu}\p{Ll}{2,}\s+\p{Lu}\p{Ll}{2,}\s+\p{Ll}$/u.test(s)) return true;
  if (/(?:^|\s)-\s*-\s+(?=\p{L}|\d|[-$])|[|«»]\s*\)|\d\s*-\s*-\s*-/u.test(s)) return true;
  if (/[<>]\s*\p{Lu}{2,5}\s+\p{Lu}\p{Ll}?\s+[.]\s*\p{L}(?!\p{L})/u.test(s)) return true;
  const tokens = s.match(/\p{L}+/gu) || [];
  if (tokens.length >= 4 && /[<>|«»]/.test(s) && !/[=≤≥\d]/.test(s) &&
      tokens.every(t => t.length <= 3) && tokens.filter(t => /^\p{Lu}{2,}$/u.test(t)).length >= 2) return true;
  const noisy = s.match(/[«»©£]|[):][\p{Lu}\d]+[):]|[")]\s*[;*]|[|]\s*[|]|\b\d\p{L}{3,}/gu) || [];
  if (noisy.length >= 3 || (noisy.length >= 2 && /[<>|]/.test(s) && /[&";*]/.test(s))) return true;
  return garbledText(s);
}

export function reliableLines(text: string) {
  return text.split('\n').map(line => uncertainLine(line) ? '' : line).join('\n').trim();
}
