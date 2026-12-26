import { numberTr, parseLinearLesson } from './linearLesson';
import type { StudioScene } from './sceneModel';

type Visual =
  | { kind: 'money' | 'market' | 'normal' | 'bank' | 'law' | 'book' }
  | { kind: 'linear'; model: NonNullable<ReturnType<typeof parseLinearLesson>> }
  | { kind: 'years'; years: string[] }
  | { kind: 'ratio'; text: string; value: number }
  | { kind: 'formula'; expression: string };

// Use the current passage, not the course name. For instance, an economics
// course can include a history chapter or a probability exercise.
export function illustrationFor(scene: StudioScene, index: number): Visual {
  const sentence = scene.sentences[index] || '';
  const context = (scene.title + ' ' + sentence).toLocaleLowerCase('tr-TR');
  const model = parseLinearLesson(sentence);
  if (model) return { kind: 'linear', model };
  if (/[=≤≥≈]/.test(sentence) && sentence.length <= 105) {
    return { kind: 'formula', expression: sentence };
  }
  if (
    /(?:^|\s)(?:normal dağılım|standart normal|gauss eğrisi)/.test(context) &&
    !/normal dağılım[aı]? (değil|göstermez)/.test(context)
  ) {
    return { kind: 'normal' };
  }
  if (
    /para arz|para piyasası/.test(context) &&
    /para taleb|para talep|md\b/i.test(context) &&
    /dikey|dışsal/.test(context)
  ) {
    return { kind: 'money' };
  }
  if (
    /(?:^|\s)arz(?:ı|ın|\s|-)/.test(context) &&
    /talep|taleb/.test(context) &&
    !/para |emek |toplam arz|toplam talep|dikey|yatay|esnek olmayan|giffen/.test(context)
  ) {
    return { kind: 'market' };
  }
  const ratios = [...sentence.matchAll(/%\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)%(?!\s*\d)/g)];
  if (ratios.length === 1 && !/[-−+]\s*%|[-−+]\d|%\s*[-−+]|%\s*\d+\s*[-–]/.test(sentence)) {
    const text = ratios[0][1] || ratios[0][2];
    const value = Number(text.replace(',', '.'));
    if (value <= 100) return { kind: 'ratio', text, value };
  }
  if (
    scene.diagram.type === 'timeline' ||
    scene.diagram.visualTheme === 'history' ||
    /yılında|yılları/.test(context)
  ) {
    const years = [
      ...new Set(scene.narration.match(/(?<![%,.\d])(?:1\d{3}|20\d{2})(?!\d|[,.]\d|\s*(?:TL|₺|%))/g)),
    ].sort();
    if (years.length >= 2 && years.length <= 5 && years.some((year) => sentence.includes(year))) {
      return { kind: 'years', years };
    }
  }
  if (/banka|merkez bank|mevduat|likidite|kredi faiz/.test(context)) return { kind: 'bank' };
  if (scene.diagram.visualTheme === 'law' || /hukuk|mahkeme|adalet/.test(context)) return { kind: 'law' };
  return { kind: 'book' };
}

type Point = [number, number];
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => 1 - (1 - clamp(v)) ** 3;
const TAU = Math.PI * 2;

// Coordinates are in an 880 × 560 view. All strokes are deterministic functions
// of spoken text position, so seeking and recording produce the same frames.
export function drawIllustration(
  ctx: CanvasRenderingContext2D,
  scene: StudioScene,
  index: number,
  progress: number,
) {
  const visual = illustrationFor(scene, index);
  const t = clamp(progress);
  const mint = '#58efd1',
    blue = '#86bcff',
    white = '#f3f8ff',
    faint = '#9bb3cd';
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = (s: string, x: number, y: number, size = 28, color = white, width = 760) => {
    ctx.fillStyle = color;
    ctx.font = '600 ' + size + 'px Inter, system-ui, sans-serif';
    ctx.fillText(s, x, y, width);
  };
  function path(points: Point[], color: string, width: number, amount = 1) {
    const n = (points.length - 1) * clamp(amount);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let i = 1; i <= Math.ceil(n); i++) {
      const [x, y] = points[i - 1],
        k = Math.min(1, n - i + 1);
      ctx.lineTo(x + k * (points[i][0] - x), y + k * (points[i][1] - y));
    }
    ctx.stroke();
  }
  const dot = (x: number, y: number, color: string, radius = 8) => {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  };
  const grid = () => {
    for (let i = 1; i < 8; i++) {
      path(
        [
          [100 + 90 * i, 100],
          [100 + 90 * i, 460],
        ],
        '#29405c',
        1.5,
      );
      path(
        [
          [100, 100 + 45 * i],
          [820, 100 + 45 * i],
        ],
        '#29405c',
        1.5,
      );
    }
    path(
      [
        [100, 98],
        [100, 460],
        [820, 460],
      ],
      faint,
      3,
    );
  };

  if (visual.kind === 'linear') {
    const { a, b, x, y } = visual.model;
    // Sample x in [0,50]. Fit the entire line, including negative slopes.
    const range = Math.abs(b * 50);
    const lo = Math.min(a, a + b * 50) - range * 0.12;
    const hi = Math.max(a, a + b * 50) + range * 0.12;
    const point = (v: number): Point => [150 + v * 12, 460 - (360 * (a + b * v - lo)) / (hi - lo)];
    const input = Math.round(50 * clamp(t * 1.18));
    const pos = point(input);
    label(
      'Örnek   ·   ' + x + ' = ' + input + '     →     ' + y + ' = ' + numberTr(a + b * input),
      440,
      40,
      32,
    );
    path(
      [
        [150, 100],
        [150, 460],
        [800, 460],
      ],
      faint,
      3,
    );
    label(y, 150, 69, 27, blue);
    label(x, 836, 460, 27, blue);
    for (const v of [0, 20, 50]) {
      const [px, py] = point(v);
      ctx.setLineDash([5, 8]);
      path(
        [
          [px, 460],
          [px, py],
          [150, py],
        ],
        '#48607d',
        2,
      );
      ctx.setLineDash([]);
      label(String(v), px, 498, 24, faint);
      label(numberTr(a + b * v), 74, py, 24, faint, 125);
      dot(px, py, blue, 6);
    }
    path([point(0), point(50)], '#385673', 5);
    path([point(0), pos], mint, 7);
    path([[pos[0], 460], pos, [150, pos[1]]], blue, 2);
    dot(...pos, '#58efd133', 26);
    dot(...pos, mint, 11);
  } else if (visual.kind === 'market' || visual.kind === 'money') {
    const money = visual.kind === 'money';
    grid();
    label(money ? 'Faiz' : 'Fiyat', 100, 60, 27, faint);
    label(money ? 'Para miktarı' : 'Miktar', 710, 505, 27, faint);
    const a = ease(t * 2.5),
      b = ease((t - 0.23) * 2.5),
      c = ease((t - 0.55) * 3);
    path(
      [
        [165, 120],
        [755, 420],
      ],
      blue,
      8,
      a,
    );
    label(money ? 'Para talebi' : 'Talep', 728, 355, 28, blue);
    path(
      money
        ? [
            [460, 434],
            [460, 102],
          ]
        : [
            [165, 420],
            [755, 120],
          ],
      mint,
      8,
      b,
    );
    label(money ? 'Para arzı' : 'Arz', money ? 580 : 720, money ? 107 : 85, 28, mint);
    ctx.setLineDash([7, 10]);
    path(
      [
        [460, 270],
        [100, 270],
      ],
      white,
      2,
      c,
    );
    path(
      [
        [460, 270],
        [460, 460],
      ],
      white,
      2,
      c,
    );
    ctx.setLineDash([]);
    if (c > 0) {
      dot(460, 270, '#ffffff26', 31 * c);
      dot(460, 270, white, 11 * c);
      label('Denge', 540, 270, 28);
      label(money ? 'i*' : 'P*', 60, 270, 25);
      label(money ? 'M*' : 'Q*', 460, 502, 25);
    }
    label('Şematik model', 440, 27, 23, faint);
  } else if (visual.kind === 'normal') {
    grid();
    label('Örnek · Standart normal dağılım', 440, 44, 32);
    const curve: Point[] = Array.from({ length: 181 }, (_, i) => {
      const z = (i - 90) / 30;
      return [460 + z * 120, 460 - 340 * Math.exp((-z * z) / 2)];
    });
    const p = ease(t * 1.45);
    path(curve, blue, 7, p);
    const k = ease((t - 0.45) * 2.2);
    const section = curve.slice(90 - Math.floor(k * 30), 91 + Math.floor(k * 30));
    path([[section[0][0], 460], ...section, [section[section.length - 1][0], 460]], mint, 3);
    ctx.fillStyle = '#58efd136';
    ctx.fill();
    for (let z = -2; z <= 2; z++) label(String(z), 460 + z * 120, 498, 26, Math.abs(z) === 1 ? mint : faint);
    label('z', 820, 498, 25);
    if (k === 1) label('≈ %68,27', 460, 356, 34, mint);
  } else if (visual.kind === 'ratio') {
    const end = (visual.value / 100) * ease(t * 1.35);
    for (let i = 0; i < 100; i++) {
      const angle = (TAU * i) / 100 - Math.PI / 2;
      const r = i % 5 === 0 ? 231 : 220;
      path(
        [
          [440 + 211 * Math.cos(angle), 275 + 211 * Math.sin(angle)],
          [440 + r * Math.cos(angle), 275 + r * Math.sin(angle)],
        ],
        i < end * 100 ? mint : '#47617b',
        3,
      );
    }
    for (const [ratio, color] of [
      [1, '#263e5a'],
      [end, mint],
    ] as const) {
      if (!ratio) continue;
      ctx.beginPath();
      ctx.arc(440, 275, 177, -Math.PI / 2, TAU * ratio - Math.PI / 2);
      ctx.lineWidth = 28;
      ctx.lineCap = 'butt';
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    label('%' + visual.text, 440, 275, 78, white, 284);
  } else if (visual.kind === 'years') {
    const years = visual.years;
    const gap = 680 / (years.length - 1);
    const current = years.findIndex((y) => scene.sentences[index].includes(y));
    label('Kronolojik sıra', 440, 100, 34);
    path(
      [
        [100, 284],
        [780, 284],
      ],
      '#48607d',
      5,
    );
    path(
      [
        [100, 284],
        [780, 284],
      ],
      mint,
      5,
      (current + ease(t) - 1) / (years.length - 1),
    );
    years.forEach((year, i) => {
      const x = 100 + i * gap,
        selected = scene.sentences[index].includes(year);
      if (selected) dot(x, 284, '#58efd126', 25 + 9 * ease(t));
      dot(x, 284, selected ? mint : blue, selected ? 14 : 8);
      label(year, x, i % 2 === 0 ? 216 : 354, selected ? 42 : 32, selected ? mint : faint);
    });
  } else if (visual.kind === 'formula') {
    const tokens = visual.expression.split(/(<=|>=|[=≤≥≈])/).filter(Boolean);
    const parts = tokens.length > 7 ? [visual.expression] : tokens;
    const size = parts.length <= 3 ? 64 : 46;
    const h = Math.min(130, 440 / parts.length);
    label('Bağıntı', 440, 44, 28, blue);
    parts.forEach((part, i) => {
      const y = 302 + (i - (parts.length - 1) / 2) * h;
      const p = ease(t * parts.length * 1.45 - i);
      ctx.globalAlpha = 0.35 + p * 0.65;
      label(part.trim(), 440, y + 12 * (1 - p), Math.min(h * 0.75, size), i % 2 ? mint : white);
      if (i % 2 === 0 && h > 56) {
        const half = Math.min(364, ctx.measureText(part.trim()).width / 2);
        path(
          [
            [440 - half, y + size * 0.72],
            [440 + half, y + size * 0.72],
          ],
          mint,
          4,
          p,
        );
      }
    });
  } else {
    const p = ease(1.5 * t);
    // Line illustrations for non-quantitative passages. No invented scores.
    if (visual.kind === 'bank') {
      path(
        [
          [160, 190],
          [440, 55],
          [720, 190],
          [160, 190],
        ],
        blue,
        10,
        ease(t * 3),
      );
      dot(440, 136, mint, 22 * ease(t * 3));
      for (let i = 0; i < 5; i++) {
        const x = 220 + i * 110;
        path(
          [
            [x, 227],
            [x, 400],
          ],
          white,
          28,
          ease(3 * t - 0.22 * i),
        );
        path(
          [
            [x - 24, 222],
            [x + 24, 222],
          ],
          blue,
          8,
        );
      }
      for (let i = 0; i < 3; i++)
        path(
          [
            [167 - i * 18, 431 + i * 24],
            [713 + i * 18, 431 + i * 24],
          ],
          mint,
          8,
          ease(3 * t - 1.45 - i * 0.12),
        );
    } else if (visual.kind === 'law') {
      path(
        [
          [287, 470],
          [593, 470],
        ],
        blue,
        12,
      );
      path(
        [
          [440, 470],
          [440, 64],
        ],
        white,
        12,
        p,
      );
      path(
        [
          [151, 142],
          [729, 142],
        ],
        blue,
        10,
        ease(3 * t),
      );
      for (const x of [200, 680]) {
        path(
          [
            [x - 126, 346],
            [x, 142],
            [x + 126, 346],
          ],
          faint,
          5,
          ease(3 * t - 0.5),
        );
        path(
          Array.from(
            { length: 51 },
            (_, i): Point => [x - 126 + 5.04 * i, 346 + 64 * Math.sin((i * Math.PI) / 50)],
          ),
          mint,
          11,
          ease(3 * t - 1.2),
        );
        path(
          [
            [x - 126, 346],
            [x + 126, 346],
          ],
          mint,
          5,
          ease(3 * t - 1.2),
        );
      }
      dot(440, 142, mint, 20);
    } else {
      for (const direction of [-1, 1]) {
        const edge = 440 + direction * 293;
        path(
          [
            [440, 465],
            [edge, 410],
            [edge, 113],
            [440, 168],
            [440, 465],
          ],
          blue,
          7,
          ease(t * 3.1),
        );
        path(
          [
            [440, 495],
            [edge + direction * 26, 435],
            [edge + direction * 26, 144],
          ],
          faint,
          5,
          p,
        );
        for (let i = 0; i < 5; i++) {
          const y = 211 + i * 45;
          const x = direction === 1 ? 489 : 198;
          const h = direction === 1 ? y : y - 38;
          const selected = i === index % 5 && direction === (index % 10 < 5 ? -1 : 1);
          path(
            [
              [x, h],
              [x + 194, h - direction * 38],
            ],
            selected ? mint : '#7898bb',
            selected ? 17 : 7,
            ease(t * 2.65 - 0.22 * i),
          );
        }
      }
      path(
        [
          [542, 150],
          [542, 264],
          [569, 238],
          [597, 254],
          [597, 140],
        ],
        mint,
        9,
        ease(2 * t - 0.6),
      );
    }
  }
  ctx.restore();
}
