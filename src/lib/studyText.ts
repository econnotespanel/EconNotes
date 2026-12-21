import { CHECK_HINT, CHECK_READING, uncertainLine } from './sourceReadability';

const t1Symbols: Record<string, string> = { '\u0015': '–', '\u0010': '(', '\u0012': '(', '\u0011': ')', '\u0013': ')' };

// NFC is deliberate. Compatibility folding would silently turn x² and H₀ into x2 and H0.
export function restoreTurkish(text: string) {
  // T1 (Cork) text extracted without a Unicode font map. Also run on older
  // cached excerpts. Never globally substitute a superscript or a legal §.
  return text.normalize('NFC')
    .replace(/[^\P{Cc}\r\n\t]/gu, (glyph, index: number, raw: string) => {
      const before = raw[index - 1] || '', after = raw[index + 1] || '';
      if ([4, 6, 8].includes(glyph.charCodeAt(0)) && /^(?:imdi|üphesiz|u\b|[A-ZİĞÖŞÜÇ])/u.test(raw.slice(index + 1,index + 9))) return 'Ş';
      if (glyph === '\u0019' && /[\p{L}§³]/u.test(before + after)) return 'ı';
      if (glyph === '\u009d' && /\p{L}/u.test(after)) return 'İ';
      if (glyph === '\u0093' && /\p{L}/u.test(after)) return 'Ş';
      if (/\p{L}/u.test(before)) {
        if (glyph === '\u001b' && /\p{Ll}/u.test(after)) return 'ff';
        if (glyph === '\u001c') return 'fi';
        if (glyph === '\u001d' && /\p{Ll}/u.test(after)) return 'fl';
      }
      return t1Symbols[glyph] || glyph;
    })
    .replace(/(?<=\p{L})§(?=\p{Ll})/gu, 'ğ')
    .replace(/(?<!\p{L})(giri|satı|açıklanmı|deği|kö|dü|kar(?=³ı)|karşıla)³/giu,
      (_, stem: string) => stem + 'ş')
    .replace(/karşıla³/giu, stem => stem.slice(0, -1) + 'ş')
    .replace(/^[ \t]*˘[ \t]*g/gm, 'ğ')
    .replace(/^[ \t]*¸[ \t]*([sc])/gm, '$1\u0327')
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
const contents = /^(?:#+\s*)?(?:[İIiı]ç[İIiı]ndek[İIiı]ler|[Ii]cindekiler|[ŞşSs]ek[İIiı]l l[İIiı]stes[İIiı]|tabl[oO] l[İIiı]stes[İIiı]|table of contents|contents)\s*:?$/iu;
const entry = /^(?:\d+(?:\.\d+)*[.)]?\s+)?\p{L}[^=<>?!|%≤≥−]{1,92}\s+\d{1,4}$/u;
const marker = /^--- (Sayfa|Slayt) (\d+) ---[ \t]*$/;

export function studyBody(raw: string) {
  const lines = restoreTurkish(raw.replace(/\r\n?/g, '\n')).split('\n');
  let excludedCount = 0;
  const excludedPages = new Set<number>();
  const omitted = new Set<string>();
  const indexPages: number[] = [];
  let label = '', start = 0;
  function filter(end: number) {
    let title = false, dotted = 0, numbered = 0;
    for (let i = start; i < end; i++) {
      const line = lines[i].trim();
      if (uncertainLine(line)) {
        excludedCount++;
        if (label) excludedPages.add(Number(label.split(' ')[1]));
        lines[i] = '';
        continue;
      }
      if (contents.test(line)) title = true;
      if (leader.test(line) && !/[=<>≤≥?|]/.test(line)) dotted++;
      if (entry.test(line)) numbered++;
    }
    if (label && excludedPages.has(Number(label.split(' ')[1])) && !lines.slice(start, end).join('').trim()) {
      lines[start - 1] = '';
      return;
    }
    // A dated title page immediately before an index is bibliographic material.
    // Keep it in the reader and use it for course detection only.
    const cover = label === 'Sayfa 1' && lines.slice(end + 1, end + 5).some(s => contents.test(s.trim()))
      && lines.slice(start, end).some(s => /^hazırlayan\s*:?$/iu.test(s.trim()))
      && lines.slice(start, end).some(s => /^\d{1,2}\s+\p{L}+\s+20\d\d$/u.test(s.trim()));
    const bibliography = label === 'Sayfa 1' && lines.slice(start, end).some(s => /\bDers Kitabı\s*:/iu.test(s)) &&
      lines.slice(start, end).some(s => /(?:e-?mail:|@)/i.test(s)) && end-start <= 22;
    if (!dotted && !title && !cover && !bibliography) return;
    // Projected contents slides often have bullets and two columns instead of page numbers.
    const entries = lines.slice(start, end).map(s => s.trim()).filter(Boolean);
    const slideIndex = title && entries.length >= 6 && entries.filter(l => /[.!]$/.test(l) || /[=≤≥]/.test(l)).length === 0
      && entries.filter(l => l.length < 65).length > .85 * entries.length;
    let inIndex = title || dotted >= 2;
    let hasBody = false;
    const strongIndex = title && dotted + numbered >= 3;
    for (let i = start; i < end; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const dots = leader.test(line) && !/[=<>≤≥?|]/.test(line)
        && (inIndex || /^\d+(?:\.\d+)*\s/.test(line) || /\d+$/.test(line));
      const wrappedEntry = strongIndex && inIndex && /^\d+(?:\.\d+)+\s+\p{L}/u.test(line)
        && !/[=<>|≤≥?!]/.test(line) && leader.test(lines[i + 1] || '');
      const footer = strongIndex && /^(?:i{1,3}|iv|vi{0,3}|ix|x)$/i.test(line) && !lines.slice(i + 1, end).join('').trim();
      if (cover || bibliography || slideIndex || footer || wrappedEntry || contents.test(line) || dots || (inIndex && (entry.test(line) || /^\d{1,4}$/.test(line)))) {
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
  return { text: onlyIndex ? '' : text, omitted: [...omitted], indexPages, onlyIndex, excludedCount, excludedPages: [...excludedPages] };
}

export const INDEX_ONLY = 'Seçimde yalnızca kapak, içindekiler veya liste sayfaları var. Konunun anlatıldığı sayfayı seç veya ders metnini yükle.';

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
  const rows: { index: number; label: string; page?: number; line: string; hint: string; excluded?: boolean }[] = [];
  let label = 'Metin', page: number | undefined;
  text.split('\n').forEach((line, index) => {
    const match = marker.exec(line);
    if (match) {
      label = match[1] + ' ' + match[2];
      page = Number(match[2]);
    } else if (uncertainLine(line)) {
      rows.push({ index, label, page, line: line.trimStart().replace(CHECK_READING, ''), hint: CHECK_HINT, excluded: true });
    } else if (!leader.test(line) && !/^\s*\d+(?:\.\d+)+\s+\p{Lu}[^=<>%≤≥]*$/u.test(line) && !/^\[(?:UYARI|Taranmış|Görsel Ders Notu)/iu.test(line)
      && (hasQuantities(line) || /(?:^|\s)[Oo][.,]\d|[0-9][OoIl][0-9]/.test(line) || (line.includes('|') && /\d/.test(line)))) {
      rows.push({ index, label, page, line, hint: reviewHint(line) });
    }
  });
  return rows;
}
