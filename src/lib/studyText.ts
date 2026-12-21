// NFC is deliberate. Compatibility folding would silently turn x² and H₀ into x2 and H0.
export function restoreTurkish(text: string) {
  return text.normalize('NFC')
    .replace(/(?:˙|\u0307)[ \t]*I(?=\p{Ll})/gu, 'İ')
    // Older TeX fonts position the breve before g and a cedilla on either side of s/c.
    .replace(/(?<=\p{L})[ \t]*(?:˘|\u0306)[ \t]*g/gu, 'ğ')
    .replace(/(?:˘|\u0306)[ \t]*G/gu, 'Ğ')
    .replace(/([sScC])[ \t]*(?:¸|\u0327)[ \t]*(?=\p{Ll})/gu, '$1\u0327')
    .replace(/([sScC])[ \t]*(?:¸|\u0327)/gu, '$1\u0327')
    .replace(/(?<=\p{L})[ \t]*(?:¸|\u0327)[ \t]*([sScC])/gu, '$1\u0327')
    .replace(/(?:¸|\u0327)[ \t]*([SC])(?=\p{Ll})/gu, '$1\u0327')
    .normalize('NFC');
}

export const isMathLine = (s: string) =>
  /[=≤≥≈≠<>±∑∫√∂∞∏∝]|\\(?:frac|sum|sqrt|int|prod)|[−-]\s*\d+[,.]\d+|[\p{L}\d)][²³⁰⁴-⁹^]|\}\$|\\(?:begin|overline)\{|(?:^|\s)[−-]?\d+(?:[,.]\d+)?\s*[×÷+*/−-]\s*\d/u.test(s);

export function hasQuantities(s: string) {
  return isMathLine(s) || /%\s*\d|\d\s*%|\d[,.]\d|[−-]\s*\d|(?:^|\s)\d+\s+\d+\s+\d+/.test(s);
}

// A navigation line needs more than a section number or an ellipsis.
// Work line by line so an index ending halfway down a page cannot hide the lesson below it.
const leader = /(?:[.·․][ \t]*){5,}|(?:…[ \t]*){2,}/u;
const contents = /^(?:#+\s*)?(?:[İIiı]ç[İIiı]ndek[İIiı]ler|[Ii]cindekiler|table of contents|contents)\s*:?$/iu;
const entry = /^(?:\d+(?:\.\d+)*[.)]?\s+)?\p{L}[^=<>?!|%≤≥−]{1,92}\s+\d{1,4}$/u;
const marker = /^--- (Sayfa|Slayt) (\d+) ---[ \t]*$/;

export function studyBody(raw: string) {
  const lines = restoreTurkish(raw.replace(/\r\n?/g, '\n')).split('\n');
  const omitted = new Set<string>();
  const indexPages: number[] = [];
  let label = '', start = 0;
  function filter(end: number) {
    let title = false, dotted = 0, numbered = 0;
    for (let i = start; i < end; i++) {
      const line = lines[i].trim();
      if (contents.test(line)) title = true;
      if (leader.test(line) && !/[=<>≤≥?|]/.test(line)) dotted++;
      if (entry.test(line)) numbered++;
    }
    if (!dotted && !(title && numbered)) return;
    let inIndex = title || dotted >= 2;
    let hasBody = false;
    for (let i = start; i < end; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const dots = leader.test(line) && !/[=<>≤≥?|]/.test(line)
        && (inIndex || /^\d+(?:\.\d+)*\s/.test(line) || /\d+$/.test(line));
      if (contents.test(line) || dots || (inIndex && (entry.test(line) || /^\d{1,4}$/.test(line)))) {
        lines[i] = '';
        omitted.add(label || 'Metin');
      } else {
        hasBody = true;
        if (isMathLine(line) || /[.!?]$/.test(line) || line.length > 95) inIndex = false;
      }
    }
    if (!hasBody && label) {
      indexPages.push(Number(label.split(' ')[1]));
      lines[start - 1] = '';
    }
  }
  for (let i = 0; i < lines.length; i++) {
    const match = marker.exec(lines[i]);
    if (!match) continue;
    filter(i);
    label = match[1] + ' ' + match[2];
    start = i + 1;
  }
  filter(lines.length);
  const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const onlyIndex = !!omitted.size && !text.replace(/^--- (?:Sayfa|Slayt) \d+ ---$/gm, '').trim();
  return { text: onlyIndex ? '' : text, omitted: [...omitted], indexPages, onlyIndex };
}

export const INDEX_ONLY = 'Seçim yalnızca içindekiler satırlarından oluşuyor. Konunun anlatıldığı sayfayı seç veya ders metnini yükle.';

// These are review hints, never automatic changes. Do not guess a locale for 1.250,
// eval expressions, or treat rounded divisions as exact contradictions.
export function reviewHint(line: string) {
  if (/(?:\d[.,]?[OoIl][.,]?\d|(?:^|[\s=+−-])[Oo][.,]\d)/.test(line)) {
    return 'Sayı içinde harf olabilir. 0 ile O, 1 ile l karışmış olabilir.';
  }
  if (/[=≤≥≈+×÷−]\s*$/.test(line)) return 'İfade yarım kalmış olabilir. Sonraki satırı kontrol et.';
  const simple = line.trim().match(/^(?:\p{L}{1,6}\s*=\s*)?([−+-]?\d{1,8}(?:,\d{1,6})?)\s*([+×*÷/−-])\s*([−+-]?\d{1,8}(?:,\d{1,6})?)\s*=\s*([−+-]?\d{1,12}(?:,\d{1,6})?)\.?$/u);
  if (!simple) return '';
  const [a, b, result] = [simple[1], simple[3], simple[4]].map(n => Number(n.replace(',', '.').replace('−', '-')));
  const op = simple[2];
  if (/[÷/]/.test(op) && b === 0) return 'Payda sıfır görünüyor. Bölme işlemini kaynaktan kontrol et.';
  const expected = op === '+' ? a + b : /[−-]/.test(op) ? a - b : /[×*]/.test(op) ? a * b : a / b;
  const decimals = simple[4].split(',')[1]?.length || 0;
  const tolerance = 0.5 * 10 ** -decimals + 1e-10;
  return Math.abs(expected - result) > tolerance
    ? 'İşlem ve sonuç uyuşmuyor. Sayıları ve işlem işaretini kontrol et.' : '';
}

export function numericLines(text: string) {
  const rows: { index: number; label: string; page?: number; line: string; hint: string }[] = [];
  let label = 'Metin', page: number | undefined;
  text.split('\n').forEach((line, index) => {
    const match = marker.exec(line);
    if (match) {
      label = match[1] + ' ' + match[2];
      page = Number(match[2]);
    } else if (!leader.test(line) && !/^\s*\d+(?:\.\d+)+\s+\p{Lu}[^=<>%≤≥]*$/u.test(line) && !/^\[(?:UYARI|Taranmış|Görsel Ders Notu)/iu.test(line)
      && (hasQuantities(line) || /(?:^|\s)[Oo][.,]\d|[0-9][OoIl][0-9]/.test(line) || (line.includes('|') && /\d/.test(line)))) {
      rows.push({ index, label, page, line, hint: reviewHint(line) });
    }
  });
  return rows;
}
