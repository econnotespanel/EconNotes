// Only accept a complete affine equation. Never evaluate free-form course text.
export function parseLinearLesson(line: string) {
  const match = line
    .trim()
    .match(
      /^([A-Za-z])\s*=\s*([−-]?\d{1,4}(?:[,.]\d{1,2})?)\s*([+−-])\s*(\d{1,3}(?:[,.]\d{1,2})?)\s*[×*·]?\s*([A-Za-z])[.]?$/,
    );
  if (!match) return null;
  const [, y, constant, sign, coefficient, x] = match;
  const decimal = (text: string) => Number(text.replace('−', '-').replace(',', '.'));
  const a = decimal(constant);
  const b = decimal(coefficient) * (sign === '+' ? 1 : -1);
  if (!a || !b || x === y) return null;
  return { a, b, x, y };
}

export const numberTr = (v: number) =>
  v.toLocaleString('tr-TR', { maximumFractionDigits: 4, useGrouping: false });

// Ask for both a level and a change. Distractors represent specific errors:
// omitting the intercept, using the final level for the change, or swapping inputs.
export function linearCheck(line: string, sceneIndex: number) {
  const model = parseLinearLesson(line);
  if (!model) return;
  const { a, b, x, y } = model;
  const before = a + b * 20;
  const after = a + b * 50;
  const change = b * 30;
  const pair = (level: number, delta: number) => numberTr(level) + ' ve ' + numberTr(delta);
  const answer = pair(after, change);
  const options = [pair(b * 50, change), pair(after, b * 50), pair(before, -change)];
  const correctIndex = (sceneIndex + Math.abs(Math.round(100 * b)) + 1) % 4;
  options.splice(correctIndex, 0, answer);
  if (new Set(options).size !== 4) return;
  return {
    sceneIndex,
    options,
    correctIndex,
    question:
      'Uygulama örneği · ' +
      line.replace(/[.]$/, '') +
      ' bağıntısında ' +
      x +
      ' değeri 20’den 50’ye çıkıyor. ' +
      y +
      ' için son değer ve başlangıca göre değişim sırasıyla kaçtır?',
    explanation:
      'Başlangıçta ' +
      y +
      ' = ' +
      numberTr(before) +
      '. Son değer ' +
      numberTr(a) +
      ' + (' +
      numberTr(b) +
      ') × 50 = ' +
      numberTr(after) +
      '. Fark alınırken sabit terim gider. Değişim ' +
      numberTr(b) +
      ' × (50 − 20) = ' +
      numberTr(change) +
      '.',
  };
}
