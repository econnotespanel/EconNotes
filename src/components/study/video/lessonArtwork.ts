import { drawIllustration, illustrationFor } from './lessonIllustration';
import {
  artworkNames,
  exampleState,
  normalExample,
  residuals,
  motifFor,
  readLine,
  type Motif,
} from '@/lib/lessonDirection';
import type { StageFrame } from './renderStage';
type FigureFrame = Pick<StageFrame, 'scene' | 'poster' | 'sentenceIndex' | 'explore' | 'reduceMotion'>;
import type { StudioScene } from './sceneModel';

type C = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
type Pt = [number, number];
const mint = '#4DE6C2',
  blue = '#7DA2FF',
  gold = '#FFB66B',
  ice = '#F2F6FF',
  muted = '#A4B5DA';
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => {
  v = clamp(v);
  return v * v * (3 - 2 * v);
};
const cache = new WeakMap<StudioScene, ReturnType<typeof describe>>();
function describe(scene: StudioScene) {
  const kind = motifFor(scene.title, scene.sentences);
  const line = scene.sentences.map(readLine).find(Boolean);
  const hints = scene.sentences.map((s) => s.toLocaleLowerCase('tr'));
  const formula = scene.sentences.map((s) => (s.length < 100 && /[=≤≥≈]/.test(s) ? s : ''));
  // Dates and concept names must occur in the narration. The track follows spoken
  // order, so the reader can also follow a backwards historical comparison.
  const entries: { name: string; index: number }[] = [];
  const terms = scene.keyTerms
    .map((t) => t?.term)
    .filter((t) => typeof t === 'string' && t.length > 2 && t.length < 36);
  if (['law', 'book', 'history'].includes(kind))
    hints.forEach((s, index) => {
      const names =
        kind === 'history'
          ? Array.from(s.matchAll(/\b(?:1\d{3}|20\d{2})(?=['’\s]|$|[,.])/g), (m) => m[0])
          : terms.filter((term) => s.includes(term.toLocaleLowerCase('tr')));
      for (const name of names) if (!entries.some((e) => e.name === name)) entries.push({ name, index });
    });
  return { kind, line, formula, hints, entries };
}
export function direction(scene: StudioScene) {
  if (!cache.has(scene)) cache.set(scene, describe(scene));
  return cache.get(scene)!;
}
function gradient(c: C, x: number, y: number, X: number, Y: number, ...colors: string[]) {
  const g = c.createLinearGradient(x, y, X, Y);
  colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s));
  return g;
}
function haze(c: C, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function stroke(c: C, pts: Pt[], color: Paint, width = 3, dashes: number[] = []) {
  if (!pts.length) return;
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.strokeStyle = color;
  c.lineWidth = width;
  if (dashes.length) c.setLineDash(dashes);
  c.stroke();
  if (dashes.length) c.setLineDash([]);
}
function polygon(c: C, pts: Pt[], color: Paint, border?: string) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fillStyle = color;
  c.fill();
  if (border) {
    c.strokeStyle = border;
    c.lineWidth = 2;
    c.stroke();
  }
}
function oval(c: C, x: number, y: number, r: number, h: number, color: Paint, edge?: string, width = 2) {
  c.beginPath();
  c.ellipse(x, y, r, h, 0, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = width;
    c.stroke();
  }
}
function point(c: C, x: number, y: number, color: string, r = 12) {
  haze(c, x, y, r * 6, color + '60');
  oval(c, x, y, r * 1.95, r * 1.95, color + '22', color + '70', 2);
  oval(c, x, y, r, r, color, '#F6FBFF', 4);
}
function text(
  c: C,
  s: string,
  x: number,
  y: number,
  size: number,
  color: Paint,
  weight = 600,
  align: CanvasTextAlign = 'left',
  width = 1800,
) {
  c.font = weight + ' ' + size + 'px "Inter", system-ui, sans-serif';
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(s, x, y, width);
}
function lines(c: C, s: string, size: number, width: number, weight: number) {
  c.font = weight + ' ' + size + 'px "Inter", system-ui, sans-serif';
  const rows: string[] = [];
  let buf = '';
  for (const word of s.trim().split(/\s+/)) {
    if (buf && c.measureText(buf + ' ' + word).width > width) {
      rows.push(buf);
      buf = word;
    } else buf = buf ? buf + ' ' + word : word;
  }
  if (buf) rows.push(buf);
  return rows;
}
function block(
  c: C,
  s: string,
  x: number,
  y: number,
  size: number,
  w: number,
  h: number,
  paint: Paint,
  weight = 600,
  center = false,
) {
  let rows = lines(c, s, size, w, weight);
  while (rows.length * size * 1.21 > h && size > 24) {
    size -= 3;
    rows = lines(c, s, size, w, weight);
  }
  const max = Math.max(1, Math.floor(h / (size * 1.18)));
  if (rows.length > max) {
    rows = rows.slice(0, max);
    rows[max - 1] = rows[max - 1].replace(/[.,]$/, '') + '…';
  }
  rows.forEach((r, i) =>
    text(c, r, x, y + size * (0.57 + i * 1.19), size, paint, weight, center ? 'center' : 'left', w),
  );
  return rows.length * size * 1.19;
}
function plotGrid(c: C, y: string, x: string) {
  for (let i = 0; i <= 8; i++)
    stroke(
      c,
      [
        [92 + 95 * i, 80],
        [92 + 95 * i, 644],
      ],
      '#94B5FF21',
      2,
    );
  for (let i = 0; i <= 6; i++)
    stroke(
      c,
      [
        [92, 80 + 94 * i],
        [852, 80 + 94 * i],
      ],
      '#94B5FF21',
      2,
    );
  stroke(
    c,
    [
      [92, 52],
      [92, 644],
      [900, 644],
    ],
    '#A4B8E3',
    3,
  );
  stroke(
    c,
    [
      [81, 67],
      [92, 50],
      [103, 67],
    ],
    '#A4B8E3',
    3,
  );
  stroke(
    c,
    [
      [885, 634],
      [902, 644],
      [885, 654],
    ],
    '#A4B8E3',
    3,
  );
  text(c, y, 92, 8, 33, muted, 600, 'left', 420);
  text(c, x, 902, 694, 33, muted, 600, 'right', 360);
}
function drawPath(c: C, at: (t: number) => Pt, end: number, col: string, weight = 9) {
  const pts = Array.from({ length: 81 }, (_, i) => at((i * end) / 80));
  stroke(c, pts, col + '17', weight * 3);
  stroke(c, pts, col, weight);
  if (end < 0.995 && end > 0) point(c, ...at(end), col, 8);
}
function market(c: C, frame: FigureFrame, p: number, t: number) {
  const { hints } = direction(frame.scene),
    cue = hints[frame.sentenceIndex] || '';
  const demand = /talep/.test(cue) && !/arz/.test(cue);
  const supply = /arz/.test(cue) && !/talep/.test(cue);
  const x = 472,
    y = 362;
  plotGrid(c, 'Fiyat', 'Miktar');
  const showAll = frame.poster || frame.explore !== undefined || frame.reduceMotion;
  const amount = showAll ? 1 : 0.18 + 0.82 * ease(p * 6);
  const draw = (up: boolean) => {
    const color = up ? mint : gold;
    c.save();
    c.globalAlpha = showAll ? 1 : (up && demand) || (!up && supply) ? 0.48 : 1;
    drawPath(c, (v) => [144 + 656 * v, 362 + (up ? -1 : 1) * (v - 0.5) * 466], amount, color, 10);
    if (amount > 0.95) text(c, up ? 'Arz' : 'Talep', 813, up ? 111 : 611, 38, color, 800, 'left', 135);
    c.restore();
  };
  draw(true);
  draw(false);
  if (amount < 0.54) return;
  const q =
    frame.explore !== undefined
      ? frame.explore
      : /altında|altındaki|talep fazlası|aşağı in|sunduğundan/.test(cue)
        ? 26
        : /üstünde|üzerinde|arz fazlası/.test(cue)
          ? 74
          : 50;
  const dy = (50 - q) * 4 * (showAll ? 1 : ease(t * 3));
  stroke(
    c,
    [
      [92, y],
      [x, y],
      [x, 644],
    ],
    '#ACC0F6BB',
    3,
    [10, 11],
  );
  text(c, 'P*', 66, y, 33, ice, 700, 'right');
  text(c, 'Q*', x, 687, 33, ice, 700, 'center');
  if (Math.abs(dy) > 2) {
    const left = x - (Math.abs(dy) * 656) / 466,
      right = 2 * x - left;
    stroke(
      c,
      [
        [92, y + dy],
        [right, y + dy],
      ],
      '#FFFFFFB0',
      3,
      [8, 8],
    );
    stroke(
      c,
      [
        [left, y + dy],
        [right, y + dy],
      ],
      ice,
      5,
    );
    for (const a of [left, right]) {
      stroke(
        c,
        [
          [a, y + dy],
          [a, 644],
        ],
        '#E1EBFF83',
        2,
        [7, 9],
      );
      point(c, a, y + dy, (a === left && dy > 0) || (a === right && dy < 0) ? mint : gold, 10);
    }
    if (Math.abs(dy) > 90)
      text(
        c,
        dy > 0 ? 'Talep fazlası' : 'Arz fazlası',
        x,
        y + dy + (dy > 0 ? 47 : -47),
        31,
        ice,
        700,
        'center',
      );
  }
  point(c, x, y, blue, 15);
  if (Math.abs(dy) < 3) text(c, 'Denge', x, y - 66, 34, ice, 700, 'center');
}
function density(c: C, f: FigureFrame, p: number) {
  plotGrid(c, 'Standart normal dağılım', 'Z');
  const bell = (u: number): Pt => [92 + 760 * u, 644 - 492 * Math.exp(-0.5 * ((u - 0.5) * 6) ** 2)];
  const { lo, hi } = normalExample(f.explore ?? 32 + 40 * p);
  const a = 0.5 + lo / 6,
    b = 0.5 + hi / 6;
  const region = Array.from({ length: 81 }, (_, i) => bell(a + ((b - a) * i) / 80));
  polygon(
    c,
    [[bell(a)[0], 644], ...region, [bell(b)[0], 644]],
    gradient(c, 0, 130, 0, 644, '#4DE6C2BB', '#2E6DFC40'),
  );
  for (let x = bell(a)[0] + 8; x < bell(b)[0]; x += 14)
    stroke(
      c,
      [
        [x, 644],
        [x, bell((x - 92) / 760)[1]],
      ],
      '#A0F6FF38',
      2,
    );
  drawPath(c, bell, 1, blue);
  for (const v of [a, b]) {
    const [x, y] = bell(v);
    stroke(
      c,
      [
        [x, 644],
        [x, y],
      ],
      mint,
      3,
      [8, 7],
    );
    point(c, x, y, mint, 9);
  }
  if (b - a > 0.22) text(c, 'P(a ≤ Z ≤ b)', 472, 533, 34, ice, 700, 'center');
  text(c, 'a', bell(a)[0] - 8, 682, 34, mint, 700, 'right');
  text(c, 'b', bell(b)[0] + 6, 682, 34, mint, 700);
}
function fit(c: C, f: FigureFrame, p: number) {
  plotGrid(c, 'Y', 'X');
  const at = (u: number): Pt => [98 + 750 * u, 574 - 438 * u];
  const reveal = f.poster || f.explore !== undefined || f.reduceMotion ? 1 : ease(3 * p);
  const sel = f.explore !== undefined ? Math.round(f.explore / 10) : 6;
  drawPath(c, at, reveal, blue, 7);
  residuals.forEach((r, i) => {
    const d = -r;
    const [x, y] = at((i + 1) / 12),
      hi = i === sel;
    if (reveal >= (i + 1) / 12)
      stroke(
        c,
        [
          [x, y],
          [x, y + d],
        ],
        hi ? gold : '#A4C0EF77',
        hi ? 6 : 2,
        hi ? [] : [7, 6],
      );
    oval(c, x, y + d, 10, 10, hi ? gold : mint);
    if (hi && reveal >= (i + 1) / 12) {
      point(c, x, y + d, gold, 12);
      point(c, x, y, blue, 9);
      const side = x > 550 ? -1 : 1;
      const cy = Math.min(597, Math.max(114, y + d + (d > 0 ? 55 : -55)));
      stroke(
        c,
        [
          [x, y + d + Math.sign(d) * 18],
          [x, cy],
        ],
        gold,
        2,
      );
      text(c, r > 0 ? '+ Artık' : '− Artık', x + side * 15, cy, 31, gold, 750, side === 1 ? 'left' : 'right');
    }
  });
  if (reveal > 0.9) text(c, 'Tahmin doğrusu', 840, 47, 30, blue, 700, 'right');
}
function linear(c: C, f: FigureFrame, p: number) {
  const fn = direction(f.scene).line!;
  const read = (v: number) => v.toLocaleString('tr-TR', { maximumSignificantDigits: 7 });
  plotGrid(c, fn.y, fn.x);
  const ya = fn.a,
    yb = fn.a + fn.b * 10;
  text(c, read(ya), 80, fn.b > 0 ? 562 : 174, 29, muted, 600, 'right', 116);
  text(c, read(yb), 80, fn.b > 0 ? 174 : 562, 29, muted, 600, 'right', 116);
  if (ya * yb <= 0) {
    const y0 = fn.b > 0 ? 562 + (388 * ya) / (yb - ya) : 174 - (388 * ya) / (yb - ya);
    stroke(
      c,
      [
        [92, y0],
        [852, y0],
      ],
      '#9BBEFF77',
      3,
      [6, 6],
    );
    if (Math.min(Math.abs(y0 - 562), Math.abs(y0 - 174)) > 45) text(c, '0', 80, y0, 29, muted, 600, 'right');
  }
  const at = (u: number): Pt => [92 + 740 * u, fn.b > 0 ? 562 - 388 * u : 174 + 388 * u];
  const cue = direction(f.scene).hints[f.sentenceIndex] || '';
  const x =
    f.explore !== undefined
      ? f.explore / 10
      : cue.includes('sıfır olduğunda')
        ? 0
        : cue.includes('bir birim')
          ? 1
          : Math.round(p * 80) / 10 + 1;
  const y = fn.a + fn.b * x;
  const [px, py] = at(x / 10);
  drawPath(c, at, 1, blue);
  stroke(
    c,
    [
      [92, py],
      [px, py],
      [px, 644],
    ],
    mint,
    3,
    [9, 10],
  );
  text(c, read(x), px, 695, 34, mint, 700, 'center');
  if (x > 1) text(c, '0', 92, 695, 27, muted, 550, 'center');
  point(c, px, py, mint, 12);
  text(c, fn.text, 490, 18, 42, ice, 800, 'center', 650);
  text(
    c,
    fn.y + ' = ' + read(y),
    px > 550 ? px - 34 : px + 32,
    py - (fn.b > 0 ? 1 : -1) * (px > 550 ? 56 : -56),
    37,
    mint,
    700,
    px > 550 ? 'right' : 'left',
    360,
  );
}
function coin(c: C, x: number, y: number, r: number) {
  const h = r * 0.38;
  const metal = gradient(c, x - r, y, x + r, y, '#9A511F', '#FFC575', '#C67528', '#FFDB8E', '#AD5627');
  for (let i = 14; i >= 0; i -= 2) oval(c, x, y + i, r, h, metal);
  for (let a = 0; a < Math.PI; a += 0.115) {
    const xx = x + Math.cos(a) * r,
      yy = y + Math.sin(a) * h;
    stroke(
      c,
      [
        [xx, yy],
        [xx, yy + 12],
      ],
      '#73390999',
      2,
    );
  }
  oval(c, x, y, r, h, gradient(c, x - r, y - h, x + r, y + h, '#FFDB89', '#FFD377', '#EF9039'), '#FFEDAC', 3);
  oval(c, x, y, r * 0.83, h * 0.82, '#E3943433', '#B46E24', 2);
  c.save();
  c.translate(x, y);
  c.scale(1, 0.46);
  text(c, '₺', 0, -1, r * 0.85, '#9D4A22', 800, 'center');
  c.restore();
}
function podium(c: C, x: number, y: number, s: number, h: number) {
  const lift = s * 0.43,
    top = y - h;
  polygon(
    c,
    [
      [x - s, top],
      [x, top + lift],
      [x, y + lift],
      [x - s, y],
    ],
    gradient(c, x - s, top, x, y, '#3C68E4', '#153281'),
    '#779EFF',
  );
  polygon(
    c,
    [
      [x + s, top],
      [x, top + lift],
      [x, y + lift],
      [x + s, y],
    ],
    gradient(c, x + s, top, x, y, '#274CC0', '#091F5B'),
    '#5278DD',
  );
  polygon(
    c,
    [
      [x - s, top],
      [x, top - lift],
      [x + s, top],
      [x, top + lift],
    ],
    gradient(c, x - s, top, x + s, top, '#739BFF', '#3764EF'),
    '#AECFFF',
  );
}
function prices(c: C, p: number) {
  const path: Pt[] = [];
  for (let i = 0; i < 3; i++) {
    const x = 205 + 265 * i,
      y = 560 - 27 * i,
      h = (70 + 90 * i) * (0.75 + 0.25 * p);
    podium(c, x, y, 123, h);
    const n = 2 + i * 2;
    for (let j = 0; j < n; j++) coin(c, x, y - h - 16 - j * 19, 82);
    path.push([x, y - h - 110 - n * 19]);
  }
  path.push([880, 14]);
  stroke(c, path, mint, 8);
  stroke(
    c,
    [
      [826, 19],
      [880, 14],
      [879, 67],
    ],
    mint,
    8,
  );
  for (const pt of path.slice(0, 3)) point(c, ...pt, mint, 9);
}
function priceComparison(c: C, progress: number, result: boolean) {
  text(c, 'Örnek   ·   Başlangıç = 100', 460, 81, 35, muted, 600, 'center');
  const base = 100,
    scale = 5.8;
  for (const [i, label] of ['Gelir', 'Sepet fiyatı'].entries()) {
    const y = 230 + 163 * i;
    const color = i === 0 ? blue : mint;
    const value = 100 + (i === 0 ? 10 : 20) * ease(progress);
    text(c, label, base, y - 55, 37, ice, 650);
    c.fillStyle = '#1B3270';
    c.fillRect(base, y - 18, 120 * scale, 42);
    c.fillStyle = color;
    c.fillRect(base, y - 18, value * scale, 42);
    text(c, String(Math.round(value)), base + value * scale + 22, y + 3, 37, color, 750);
  }
  stroke(
    c,
    [
      [base + scale * 100, 181],
      [base + scale * 100, 454],
    ],
    '#E0EBFFBB',
    3,
    [7, 7],
  );
  if (result) {
    text(c, '110 ÷ 120 ≈ 0,917', 460, 528, 55, ice, 750, 'center');
    text(c, 'Alım gücü yaklaşık %8,3 azaldı.', 460, 619, 39, gold, 700, 'center');
  }
}
function balance(c: C, p: number) {
  const tilt = 0.1 * Math.sin(5 * p + 1),
    pivot = 461;
  podium(c, pivot, 616, 180, 50);
  stroke(
    c,
    [
      [pivot, 565],
      [pivot, 94],
    ],
    '#2346AA',
    42,
  );
  stroke(
    c,
    [
      [pivot - 7, 558],
      [pivot - 7, 94],
    ],
    blue,
    9,
  );
  for (const sign of [-1, 1]) {
    const x = pivot + sign * 294,
      y = 155 + sign * 294 * tilt;
    stroke(
      c,
      [
        [pivot, 155],
        [x, y],
      ],
      gold,
      15,
    );
    for (const r of [-135, 0, 135])
      stroke(
        c,
        [
          [x, y],
          [x + r, y + 274],
        ],
        '#E3CB94',
        4,
      );
    polygon(
      c,
      [
        [x - 140, y + 274],
        [x + 140, y + 274],
        [x + 92, y + 326],
        [x - 92, y + 326],
      ],
      gradient(c, x - 142, y, x + 142, y, '#E28935', '#FFE4A3', '#F49B47'),
    );
    oval(c, x, y + 274, 140, 25, '#E69139', '#FFE0A2', 4);
    point(c, x, y, gold, 10);
  }
  point(c, pivot, 155, mint, 21);
}
function columns(c: C, p: number) {
  const X = 475;
  const y = 565;
  for (let j = 2; j >= 0; j--) {
    const w = 371 + j * 31,
      h = y + j * 34;
    polygon(
      c,
      [
        [X - w, h],
        [X + w, h],
        [X + w - 18, h - 29],
        [X - w + 18, h - 29],
      ],
      gradient(c, 0, h - 30, 0, h, '#618CF1', '#173475'),
      '#8FB9FF',
    );
  }
  for (let i = 0; i < 5; i++) {
    const x = 194 + i * 141;
    const h = 307 * (0.78 + 0.22 * ease(p * 3));
    const fill = gradient(c, x - 39, 0, x + 39, 0, '#4666BE', '#A6C6FF', '#3457AF', '#14287A');
    c.fillStyle = fill;
    c.fillRect(x - 39, y - h - 40, 78, h);
    for (let d = -25; d <= 25; d += 12.5)
      stroke(
        c,
        [
          [x + d, y - h - 28],
          [x + d, y - 54],
        ],
        '#16296F70',
        5,
      );
    c.fillRect(x - 54, y - 55, 108, 24);
    c.fillRect(x - 54, y - h - 52, 108, 24);
  }
  const roof = y - 307 * (0.78 + 0.22 * ease(p * 3)) - 92;
  polygon(
    c,
    [
      [75, roof],
      [475, roof - 170],
      [875, roof],
      [875, roof + 56],
      [75, roof + 56],
    ],
    gradient(c, 150, roof - 100, 700, roof + 50, '#86B7FF', '#193DAD'),
    '#AACCFF',
  );
  polygon(
    c,
    [
      [162, roof - 14],
      [475, roof - 143],
      [788, roof - 14],
    ],
    '#162E70',
    mint,
  );
  stroke(
    c,
    [
      [76, roof + 5],
      [875, roof + 5],
    ],
    '#ACD9FF',
    5,
  );
  point(c, X, roof - 68, gold, 16);
}
function book(c: C, p: number) {
  for (const side of [-1, 1]) {
    c.save();
    c.translate(474, 0);
    c.scale(side, 1);
    for (let i = 0; i < 8; i++) {
      const y = 221 - i * 12,
        lift = i === 7 ? 30 * ease(p) : 0;
      c.beginPath();
      c.moveTo(0, y + 160);
      c.bezierCurveTo(128, y, 256, y, 406, y + 57 - lift);
      c.lineTo(406, y + 345 - lift);
      c.bezierCurveTo(246, y + 277, 114, y + 298, 0, y + 459);
      c.closePath();
      c.fillStyle =
        i === 0
          ? '#2751D0'
          : gradient(
              c,
              0,
              y,
              400,
              y + 240,
              side === 1 ? '#3657B0' : '#B3D5FF',
              side === 1 ? '#B0D1FF' : '#4E7DFB',
            );
      c.fill();
      c.strokeStyle = '#1B397C';
      c.lineWidth = 3;
      c.stroke();
    }
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.moveTo(53, 316 + 34 * i);
      c.quadraticCurveTo(190, 211 + 34 * i, 351, 241 + 34 * i - 30 * ease(p));
      c.strokeStyle = '#112B6FB0';
      c.lineWidth = i === 0 ? 13 : 6;
      c.stroke();
    }
    c.restore();
  }
  polygon(
    c,
    [
      [655, 143],
      [721, 148],
      [721, 377],
      [687, 345],
      [655, 375],
    ],
    gold,
  );
}
function flow(c: C, p: number) {
  const total = 3;
  for (let i = 0; i < total; i++) {
    const a = (i * 2 * Math.PI) / 3 - Math.PI / 2,
      b = a + (2 * Math.PI) / 3;
    const at = (u: number): Pt => [467 + 342 * Math.cos(u), 347 + 268 * Math.sin(u)];
    const [x, y] = at(a);
    const pts = Array.from({ length: 41 }, (_, j) => at(a + 0.32 + ((b - a - 0.64) * j) / 40));
    stroke(c, pts, '#719BFF', 6);
    point(c, ...pts[Math.round(((p * 3 + i) % 1) * 40)], mint, 9);
    const [xx, yy] = pts[40],
      [xx0, yy0] = pts[38],
      ang = Math.atan2(yy - yy0, xx - xx0);
    c.save();
    c.translate(xx, yy);
    c.rotate(ang);
    stroke(
      c,
      [
        [-25, 16],
        [0, 0],
        [-25, -16],
      ],
      blue,
      6,
    );
    c.restore();
    for (let j = 0; j < 4 - i; j++) coin(c, x, y + 20 - 18 * j, 75);
  }
  text(c, 'Harcama', 467, 310, 44, ice, 800, 'center');
  text(c, '↓', 467, 366, 38, mint, 700, 'center');
  text(c, 'Gelir', 467, 418, 40, mint, 700, 'center');
}
export const graphCaption: Partial<Record<Motif, string>> = {
  market: 'Arz ve talep',
  density: 'Olasılık alanı',
  fit: 'Regresyon',
  linear: 'Denklem',
};
export function renderArtwork(c: C, f: FigureFrame, kind: Motif, p: number, t: number) {
  c.save();
  c.lineJoin = 'round';
  c.lineCap = 'round';
  // Keep the interactive charts. Give otherwise generic scenes a diagram
  // based on the sentence being spoken, including money markets and rates.
  if (kind === 'book' || kind === 'history') {
    const visual = illustrationFor(f.scene, f.sentenceIndex);
    if (['money', 'bank', 'years', 'ratio', 'formula', 'linear', 'market', 'normal'].includes(visual.kind)) {
      c.translate(24, 27);
      drawIllustration(c, f.scene, f.sentenceIndex, f.poster || f.reduceMotion ? 1 : t);
      c.restore();
      return;
    }
  }
  const entries = direction(f.scene).entries;
  if (!f.poster && entries.length >= 2) {
    c.save();
    c.translate(134, -11);
    c.scale(0.72, 0.72);
    if (kind === 'book') book(c, p);
    else columns(c, p);
    c.restore();
    let active = 0;
    entries.forEach((entry, i) => {
      if (entry.index <= f.sentenceIndex) active = i;
    });
    const from = Math.max(0, Math.min(active - 1, entries.length - 3));
    const visible = entries.slice(from, from + 3);
    const spacing = 900 / visible.length;
    const mid = spacing / 2 + 16;
    stroke(
      c,
      [
        [mid, 531],
        [mid + (visible.length - 1) * spacing, 531],
      ],
      '#75A3FF80',
      4,
    );
    visible.forEach((e, i) => {
      const x = mid + spacing * i,
        selected = from + i === active;
      if (selected) point(c, x, 531, mint, 13);
      else oval(c, x, 531, 8, 8, blue);
      block(
        c,
        e.name,
        x,
        574,
        kind === 'history' ? 52 : 36,
        spacing - 24,
        120,
        selected ? mint : ice,
        700,
        true,
      );
    });
    c.restore();
    return;
  }
  switch (kind) {
    case 'market':
      market(c, f, p, t);
      break;
    case 'density':
      density(c, f, p);
      break;
    case 'fit':
      fit(c, f, p);
      break;
    case 'linear':
      linear(c, f, p);
      break;
    case 'prices': {
      const at = direction(f.scene).hints.findIndex((s) => s.includes('gelirin yüzde on artarken'));
      if (!f.poster && at >= 0 && f.sentenceIndex >= at) {
        const result = f.sentenceIndex > at;
        priceComparison(c, result || f.reduceMotion ? 1 : t, result);
      } else prices(c, p);
      break;
    }
    case 'choice':
      balance(c, p);
      break;
    case 'flow':
      flow(c, p);
      break;
    case 'law':
    case 'history':
      columns(c, p);
      break;
    case 'formula': {
      const formulas = direction(f.scene).formula;
      const s =
        formulas
          .slice(0, f.sentenceIndex + 1)
          .reverse()
          .find(Boolean) ||
        formulas.find(Boolean) ||
        '';
      const parts = s.split(/([=≤≥≈])/);
      const two = !!parts[1] && parts.length === 3;
      for (let i = 0; i <= 7; i++)
        stroke(
          c,
          [
            [40, 95 + 80 * i],
            [892, 95 + 80 * i],
          ],
          '#81A9FF33',
          2,
        );
      if (two) {
        block(c, parts[0], 460, 143, 72, 840, 132, ice, 700, true);
        text(c, parts[1], 460, 315, 68, mint, 800, 'center');
        block(c, parts[2], 460, 406, 67, 855, 208, blue, 750, true);
      } else block(c, s, 460, 178, 58, 850, 340, ice, 650, true);
      stroke(
        c,
        [
          [148, 605],
          [148 + 620 * p, 605],
        ],
        mint,
        6,
      );
      break;
    }
    default:
      book(c, p);
  }
  c.restore();
}
const kicker: Partial<Record<Motif, string[]>> = {
  market: ['Talep', 'Arz', 'Denge'],
  fit: ['Gözlem', 'Tahmin', 'Artık'],
  density: ['Yoğunluk', 'Aralık', 'Olasılık'],
  prices: ['Gelir', 'Fiyat', 'Alım gücü'],
  choice: ['Seçim', 'Alternatif'],
  flow: ['Tüketim', 'Gelir'],
};
function topicTags(scene: StudioScene, kind: Motif) {
  const terms = kicker[kind] || [];
  return terms.slice(0, 3);
}
function subtitle(c: C, f: StageFrame, line: string) {
  const size = { sm: 35, md: 42, lg: 49, xl: 55 }[f.subtitleSize || 'md'];
  const rows = lines(c, line, size, 1670, 600);
  const maxRows = size >= 48 ? 2 : 3;
  const used = rows.slice(0, -1).map((row) => row.length + 1);
  let n = 0,
    row = 0;
  while (n < used.length && row + used[n] <= f.charInSentence) {
    row += used[n];
    n++;
  }
  const start = Math.floor(n / maxRows) * maxRows,
    page = rows.slice(start, start + maxRows);
  const top = 977 - ((page.length - 1) * (size + 9)) / 2;
  let offset = used.slice(0, start).reduce((a, b) => a + b, 0);
  c.save();
  const fade = gradient(c, 0, 846, 0, 1080, '#060B1B00', '#050A19DB', '#050B18');
  c.fillStyle = fade;
  c.fillRect(0, 846, 1920, 234);
  page.forEach((r, j) => {
    const y = top + j * (size + 9);
    text(c, r, 960, y, size, '#D3DCF1', 600, 'center', 1730);
    const local = f.charInSentence - offset;
    if (!f.reduceMotion && local >= 0 && local < r.length && c.measureText(r).width < 1710) {
      const here = [...r.matchAll(/\S+/g)].find((m) => m.index! <= local && m.index! + m[0].length > local);
      if (here) {
        const left = 960 - c.measureText(r).width / 2 + c.measureText(r.slice(0, here.index)).width;
        text(c, here[0], left, y, size, '#76EAD6', 600);
      }
    }
    offset += r.length + 1;
  });
  c.restore();
}
export function drawLesson(c: C, f: StageFrame) {
  const { scene, poster } = f;
  const { kind, hints } = direction(scene);
  const index = Math.min(scene.sentences.length - 1, Math.max(0, f.sentenceIndex));
  const line = scene.sentences[index] || '';
  const t = clamp(f.charInSentence / Math.max(1, line.length));
  const explore = f.explore !== undefined;
  const p = poster || f.reduceMotion ? 1 : clamp(f.progress);
  const course = f.courseLabel?.trim() || 'EconNotes';
  const card = String(f.sceneIndex + 1).padStart(2, '0');
  c.save();
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.fillStyle = gradient(c, 100, 0, 1810, 940, '#101B3B', '#0A132D', '#0C1C42');
  c.fillRect(0, 0, 1920, 1080);
  haze(c, 1470, 427, 880, '#2654C55E');
  haze(c, 1760, 1010, 730, '#09819134');
  haze(c, 74, 31, 584, '#2746814D');
  c.fillStyle = '#82AAFF2A';
  for (let x = 830; x < 1920; x += 36) for (let y = 24; y < 1080; y += 36) c.fillRect(x, y, 2.4, 2.4);
  const dx = 875,
    dy = poster ? 204 : 141;
  c.save();
  c.translate(dx, dy);
  renderArtwork(c, f, kind, p, t);
  c.restore();
  const n = scene.sentences.length;
  const hasLegend = ['market', 'prices', 'fit', 'density', 'choice', 'flow'].includes(kind);
  text(c, 'BÖLÜM  ' + card, 103, 101, 30, '#96B5FF', 800);
  stroke(
    c,
    [
      [307, 102],
      [368, 102],
    ],
    '#5579BF',
    3,
  );
  text(c, course, 396, 101, 31, muted, 550, 'left', 440);
  const source = scene.sourceLabel || '';
  text(c, source || 'EconNotes', 1811, 75, 28, muted, 600, 'right', 420);
  const title = scene.title.replace(/^(Bölüm\s*)?\d+[.)]\s+/iu, '') || scene.title;
  const size = title.length < 23 ? 114 : title.length < 44 ? 92 : 75;
  const height = block(
    c,
    title,
    98,
    poster ? 229 : 193,
    size,
    743,
    352,
    gradient(c, 98, 216, 650, 520, '#FFFFFF', '#EEF3FF', '#AEC8FF'),
    800,
  );
  const baseline = (poster ? 229 : 193) + height + 45;
  const tags = topicTags(scene, kind);
  if (explore) {
    text(c, 'ETKİLEŞİMLİ ÖRNEK', 105, baseline, 27, mint, 800);
    block(c, exampleState(kind, f.explore!, direction(scene).line), 103, baseline + 44, 44, 715, 175, ice);
  } else if (tags.length && hasLegend) {
    let x = 107;
    tags.forEach((word, i) => {
      const tint = (
        kind === 'market' ? [gold, mint, blue] : kind === 'fit' ? [mint, blue, gold] : [blue, mint, gold]
      )[i];
      const selected = !poster && hints[index]?.includes(word.toLocaleLowerCase('tr').slice(0, 5));
      if (selected) point(c, x, baseline + 3, tint, 8);
      else oval(c, x, baseline + 3, 8, 8, tint);
      text(c, word, x + 22, baseline + 2, 34, selected ? ice : '#D0DEF9', 600, 'left', 190);
      x += Math.min(190, c.measureText(word).width) + 72;
    });
  } else {
    const label = scene.diagram.nodes[index]?.label;
    const alt = scene.keyTerms.find((term) => term?.term !== scene.title && line.includes(term?.term))?.term;
    const sub = alt || (poster && label && label !== scene.title ? label : artworkNames[kind]);
    stroke(
      c,
      [
        [107, baseline],
        [171, baseline],
      ],
      mint,
      5,
    );
    text(c, sub, 202, baseline, 35, mint, 650, 'left', 580);
  }
  if (!poster && !explore) {
    const w = Math.min(34, 620 / Math.max(1, n));
    const label = scene.diagram.nodes[index]?.label;
    const step = label && label !== scene.title && label.length < 35 ? label : 'Anlatım';
    text(c, step + '   ·   ' + (index + 1) + ' / ' + n, 104, 738, 33, muted, 550, 'left', 700);
    for (let i = 0; i < n; i++) {
      const start = 104 + i * w;
      c.fillStyle = i < index ? blue : '#45557B';
      c.fillRect(start, 792, w * 0.76, 7);
      if (i === index) {
        c.fillStyle = mint;
        c.fillRect(start, 792, Math.max(2, w * 0.76 * t), 7);
      }
    }
  }
  if (graphCaption[kind] && kind !== 'linear' && (poster || explore))
    text(c, 'Temsilî grafik', 1810, 1006, 25, '#A5BCE0', 500, 'right');
  if (!poster && !explore && f.showSubtitles) subtitle(c, f, line);
  c.restore();
}
