import { sanitizeMarkdownTableCell } from './academicTextSanitizer';
import { restoreTurkish } from './studyText';

type Run = { str?: string; hasEOL?: boolean; transform?: number[]; width?: number };
type Cell = { x: number; text: string };
type Row = { cells: Cell[]; y: number; size: number };

function formatRows(rows: Row[]) {
  const out: string[] = [];
  for (let i = 0; i < rows.length; i++) {
    const { cells, size } = rows[i];
    // Only infer a table from a header and two or more aligned rows of data.
    // Leave ambiguous layouts in reading order rather than guessing missing cells.
    let end = i + 1;
    if (cells.length >= 2 && cells.length <= 10 && cells.every(c =>
      /\p{L}/u.test(c.text) && !/[=|<>…]|\.{3}/.test(c.text) && c.text.length <= 55)) {
      while (end < rows.length) {
        const next = rows[end];
        if (next.cells.length !== cells.length || Math.abs(rows[end - 1].y - next.y) > size * 4 ||
            !next.cells.every((c, j) => Math.abs(c.x - cells[j].x) <= size) ||
            !next.cells.some(c => /\d/.test(c.text))) break;
        end++;
      }
    }
    if (end - i >= 3) {
      const format = (row: Row) => '| ' + row.cells.map(c => sanitizeMarkdownTableCell(c.text)).join(' | ') + ' |';
      out.push(format(rows[i]), '| ' + cells.map(() => '---').join(' | ') + ' |');
      while (++i < end) out.push(format(rows[i]));
      i--;
    } else {
      out.push(cells.map(c => c.text).join(' '));
    }
  }
  return restoreTurkish(out.join('\n'));
}

export function formatPdfItemsToText(items: Run[]) {
  const rows: Row[] = [];
  let row: Row | undefined;
  let right: number | undefined;
  let space = false;
  for (const it of items) {
    if (!it || typeof it.str !== 'string') continue;
    const value = it.str.trim();
    const t = it.transform;
    const x = t?.[4] ?? 0, y = t?.[5] ?? 0;
    const size = Math.abs(t?.[0] || 0) || 12;
    const gap = t && right !== undefined ? x - right : Infinity;
    if (!value) {
      space ||= !!it.str;
      if (it.hasEOL) row = undefined;
      continue;
    }
    const delta = row ? y - row.y : 0;
    const last = row?.cells[row.cells.length - 1];
    const script = row && last && size < row.size * 0.88 && gap >= -2 && gap <= row.size * 0.36 &&
      Math.abs(delta) >= row.size * 0.16 && Math.abs(delta) <= row.size * 0.72 &&
      /[\p{L}\d)]$/u.test(last.text) && /^[\d+\-−]{1,4}$/.test(value);
    if (script && last) {
      const digits = delta > 0 ? '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻' : '₀₁₂₃₄₅₆₇₈₉₊₋';
      last.text += [...value].map(c => digits['0123456789+-'.indexOf(c === '−' ? '-' : c)]).join('');
    } else if (!row || !last || Math.abs(delta) > Math.min(4, row.size * 0.32)) {
      row = { y, size, cells: [{ x, text: value }] };
      rows.push(row);
    } else if (Number.isFinite(gap) && gap > row.size * 1.7) {
      row.cells.push({ x, text: value });
    } else {
      const separated = space || /^\s/.test(it.str) || Math.abs(gap) > Math.min(1.8, Math.max(0.3, size * 0.12));
      last.text += (separated ? ' ' : '') + value;
    }
    space = /\s$/.test(it.str);
    right = t && it.width && it.width > 0 && t[0] > 0 ? x + it.width : undefined;
    if (it.hasEOL) row = undefined;
  }
  return formatRows(rows);
}
