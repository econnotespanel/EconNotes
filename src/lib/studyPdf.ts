import { sanitizeMarkdownTableCell } from './academicTextSanitizer';
import { restoreTurkish } from './studyText';

type Run = { str?: string; hasEOL?: boolean; transform?: number[]; width?: number };
type Cell = { x: number; text: string; right?: number };
type Row = { cells: Cell[]; y: number; size: number };

function formatRows(rows: Row[]) {
  const out: string[] = [];
  for (let i = 0; i < rows.length; i++) {
    const { cells, size } = rows[i];
    // Typeset fractions: the numerator sits ABOVE the equals sign and the
    // denominator below it. Require measured, aligned, overlapping extents.
    const top = rows[i + 1], bottom = rows[i + 2];
    if (cells.length === 1 && /=\s*$/.test(cells[0].text) && cells[0].right &&
        top?.cells.length === 1 && bottom?.cells.length === 1 &&
        top.y - rows[i].y > size * .35 && top.y - rows[i].y < size &&
        rows[i].y - bottom.y > size * .35 && rows[i].y - bottom.y < size) {
      const a = top.cells[0], b = bottom.cells[0];
      if (a.right && b.right && Math.min(a.x, b.x) >= cells[0].right - 1 &&
          Math.min(a.x, b.x) - cells[0].right <= size && Math.abs(a.x + a.right - b.x - b.right) < size) {
        out.push(cells[0].text + ' (' + a.text + ') / (' + b.text + ')');
        i += 2;
        continue;
      }
    }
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
  // Some exports rotate the entire slide. Rotate text coordinates together
  // before grouping by baseline. Ignore isolated vertical sidebar labels.
  const written = items.filter(it => it?.str?.trim() && it.transform?.length === 6);
  const vertical = written.filter(({transform:t}) => Math.abs(t![1]) > 3 * Math.abs(t![0]));
  if (vertical.length >= 3 && vertical.length > .75 * written.length) {
    const sign = vertical[0].transform![1] > 0 ? 1 : -1;
    items = items.map(it => {
      if (!it?.transform) return it;
      const [a,b,c,d,x,y] = it.transform;
      return { ...it, transform: [sign*b,-sign*a,sign*d,-sign*c,sign*y,-sign*x] };
    });
  }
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
      Math.abs(delta) >= row.size * 0.14 && Math.abs(delta) <= row.size * 0.72 &&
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
      // A TeX accent may overlap the next glyph. Respect the original space
      // before a word (e.g. "bir ¸" + "sekilde"), not the negative advance.
      if (gap < 0 && last.text.endsWith('¸') && /^[sScC]/.test(value)) {
        last.text = last.text.slice(0, -1) + (value[0] + '\u0327').normalize('NFC') + value.slice(1);
      } else {
        const separated = space || /^\s/.test(it.str) || Math.abs(gap) > Math.min(1.8, Math.max(0.3, size * 0.12));
        last.text += (separated ? ' ' : '') + value;
      }
    }
    space = /\s$/.test(it.str);
    right = t && it.width && it.width > 0 && t[0] > 0 ? x + it.width : undefined;
    row.cells[row.cells.length - 1].right = right;
    if (it.hasEOL) row = undefined;
  }
  return formatRows(rows);
}
