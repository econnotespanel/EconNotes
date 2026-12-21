import { CHECK_READING, uncertainLine, isDownloadStamp } from './sourceReadability';

export type ConfidenceWord = { text: string; confidence?: number };
export type ConfidenceLine = ConfidenceWord & { words?: ConfidenceWord[] };

function doubtful(row: ConfidenceLine) {
  const s = row.text.trim().replace(/^[>»›]\s+/, '');
  if (!s || /^\(?\d{1,3}\.\d{1,3}\)$|^\|[^|]*$|^\d{1,2}\s*[|)]\s*$/.test(s)) return true;
  if (/\d[.,]\d/.test(s) && !/[=≤≥]/.test(s) && !/^(?:Örnek|Tablo|Şekil|Bölüm)\s+/iu.test(s) &&
      /[()%"']|yaklaşık|\b[yY]ol\b|[=>]|[a-z]\d/.test(s)) return true;
  if (/^(\p{L}{1,2}\s+){2,}\p{L}{1,3}(?:\s|$)|[<>]-\p{L}|\b[Bb][ıoO]\s*[,*+]|[a-zA-Z]"\s*$|[|<>]\s*[+=-]/u.test(s)) return true;
  if (/^\p{Lu}\p{Ll}{2,}\s+\p{Lu}{5,}$|^\p{L}+ye Giriş\s*-\s*\p{Lu}\p{Ll}+|^\d+[;]\s+\p{Lu}/u.test(s)) return true;
  // OCR can turn a Greek coefficient into Latin letters, an equality into
  // a dash, or a subscript into punctuation. A high word score cannot fix that.
  if (/(?:^|\s)B[ıoO](?:\s|[,;:#.]|$)|#\s*\d|\p{L};['’]\p{L}|\)\s*[-–]\s*[Oo0](?:\s|$)|\?\s+istatistik|\s[İI]le\s+\p{Lu}\p{Ll}?\s+arasındaki/u.test(s)) return true;
  if (/\p{Ll}{3}\s+4\s+\p{Ll}{3}/u.test(s) && /\bSLR\b|kavram|örnekleme|atama/u.test(s)) return true;
  const mathematical = /\d[.,]\d|[=≠<>≤≥×+÷±β∑²³%]|[-−]\s*\d/.test(s.replace(/^>\s+/, ''));
  if ((row.confidence ?? 100) < (mathematical ? 82 : 73)) return true;
  // A dash in place of an equals sign and flattened coefficient tables are
  // not trustworthy formulae, even when all the digits look plausible.
  if (/^(?:[\p{L}\d]+(?:\([^)]*\))?)\s+-\s+(?:[\dBO]|[\p{L}]{1,9}\/)|\d\s+-\s*[-\d]|[£©]|(?:\bR|[0-9])[?"”](?:\s|['’]|$)|[|]\s*[\p{L}\d]+\)\s+-/u.test(s)) return true;
  if (/\d[.,]\d/.test(s) && !/[=≤≥]/.test(s) &&
      ((s.match(/\d+[.,]\d+/g) || []).length > 1 || /(?:^| )[-+4]\s+\d|[)]\s+-|[.,]\d+\s+[-+4]/.test(s))) return true;
  if (/(?:^| )[\p{L}]\d*\s+4\s+\p{L}|\p{L}[;,.]?\s+[©£]\p{L}|\b[OoIl]\s*[.,]\s*\d|[^=]>\s*[O0]\s+.*\d/u.test(s)) return true;
  if (!mathematical && !/\p{L}{3}/u.test(s) && !/^\d{1,4}$/.test(s)) return true;
  const words = row.words?.filter(w => w.text.trim()) || [];
  // Low-confidence operators and digits can change an answer even on a page
  // whose other words are all recognized perfectly.
  return words.some(w => /[0-9=+−×÷<>≤≥²³β∑-]/u.test(w.text) && (w.confidence ?? 100) < 80) ||
    words.some(w => (w.confidence ?? 100) < 38 && w.text.length >= 2) ||
    words.filter(w => (w.confidence ?? 100) < 60).length > words.length / 5;
}

const compact = (s: string) => s.replace(/\s+/g, '').replace(/[—–−=]/g, '-').replace(/[“”]/g, '"');

// Keep transcription order. Align by actual text, since blank rows, blocks
// and wrapped lines make Tesseract line offsets unreliable.
export function assessReading(text: string, confidence: number, lines?: ConfidenceLine[], words?: ConfidenceWord[]) {
  const rows = text.split('\n');
  const metadata = new Map<string, ConfidenceLine[]>();
  for (const line of lines || []) {
    const key = compact(line.text);
    if (!metadata.has(key)) metadata.set(key, []);
    metadata.get(key)!.push(line);
  }
  let flagged = 0, trusted = 0, cursor = 0, reliableRows = 0;
  const marked = rows.map(row => {
    const key = compact(row);
    if (!key) return row;
    const line = metadata.get(key)?.shift();
    // Standalone slide counters are navigation. Preserve ratios inside sentences.
    if (/^\d{1,3}\s*\/\s*\d{1,3}$/.test(row.trim()) && rows.length > 4 &&
        row === rows.at(-1) && !metadata.get(key)?.length) return '';
    const tokens: ConfidenceWord[] = [];
    if (words?.length) {
      let matched = '';
      while (cursor < words.length && matched.length < key.length) {
        const token = words[cursor];
        if (!key.startsWith(matched + compact(token.text))) break;
        tokens.push(token);
        matched += compact(token.text);
        cursor++;
      }
      if (matched !== key) tokens.length = 0;
    }
    if (isDownloadStamp(row)) return '';
    const measured = { text: row, confidence: line?.confidence, words: line?.words?.length ? line.words : tokens };
    if (uncertainLine(row) || doubtful(measured) || (confidence < 55 && measured.confidence == null && !measured.words.length)) {
      flagged++;
      return CHECK_READING + row;
    }
    trusted += Math.min(120, key.length);
    reliableRows++;
    return row.replace(/^[>»›]\s+(?=\p{Lu}\p{Ll}{2,})/u, '');
  });
  // If one half of a wrapped sentence is rejected, the other half
  // is unsafe for retrieval too. Leave both lines available for review.
  const reject = (i: number) => {
    if (!marked[i] || marked[i].startsWith(CHECK_READING)) return;
    trusted -= Math.min(120, compact(rows[i]).length);
    reliableRows--;
    flagged++;
    marked[i] = CHECK_READING + rows[i];
  };
  for (let i = 0; i < marked.length; i++) {
    if (!marked[i].startsWith(CHECK_READING)) continue;
    if (/^\p{Ll}{2}/u.test(rows[i]) && rows[i].length > 15) {
      for (let j = i-1; j >= 0 && rows[j].length > 48 && !/[.!?:;]$/.test(rows[j]); j--) reject(j);
    }
    if (!/[.!?]$/.test(rows[i]) && rows[i].length > 20) {
      for (let j = i+1; j < rows.length && /^\p{Ll}{2}/u.test(rows[j]); j++) {
        reject(j);
        if (/[.!?]$/.test(rows[j])) break;
      }
    }
  }
  const usable = trusted > 0 && (confidence >= 62 || (confidence >= 50 && trusted > 85 && reliableRows >= 2 &&
    reliableRows > flagged / 2)) && (flagged < 5 || trusted > 65 || reliableRows > flagged / 3);
  return { text: marked.join('\n'), flagged, confidence, usable,
    score: (trusted + reliableRows * 12) * Math.max(0.55, confidence / 100) };
}
