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
  return text.split(/^--- (?:Sayfa|Slayt) \d+ ---$/gm).some(garbledText);
}

export const RETRY_NOTE = 'Notun yazıları güvenilir biçimde okunamadı. Dosyayı yeniden yükle veya metni kopyalayıp yapıştır.';

export function assertReadableNote(text: string) {
  if (unreadableNote(text)) throw new Error(RETRY_NOTE);
}

export function checkReadingCancelled(signal?: AbortSignal) {
  if (signal?.aborted) throw signal.reason || new DOMException('Dosya okuma durduruldu.', 'AbortError');
}
