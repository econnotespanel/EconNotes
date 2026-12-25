// Expand only the text sent to the voice. The caption and saved expression keep
// their original notation, including the direction of ratios and inequalities.
const symbols: Record<string, string> = {
  '≤': 'küçük eşit', '<=': 'küçük eşit', '≥': 'büyük eşit', '>=': 'büyük eşit',
  '<': 'küçüktür', '>': 'büyüktür', '=': 'eşittir', '≠': 'eşit değildir', '!=': 'eşit değildir',
  '≈': 'yaklaşık eşittir', '±': 'artı eksi', '+': 'artı', '−': 'eksi',
  '×': 'çarpı', '∗': 'çarpı', '*': 'çarpı', '÷': 'bölü', '/': 'bölü', '^': 'üzeri',
  '(': 'parantez aç', ')': 'parantez kapat', '∑': 'toplam', '√': 'karekök',
};
const letters: Record<string, string> = {
  α: 'alfa', β: 'beta', γ: 'gama', θ: 'teta', λ: 'lambda', μ: 'mü', σ: 'sigma', π: 'pi',
  ρ: 'ro', ε: 'epsilon', ϵ: 'epsilon', ω: 'omega', δ: 'delta', '∆': 'delta', Δ: 'delta',
  '∂': 'kısmi türev', '∞': 'sonsuz',
};
const names: Record<string, string> = {
  q: 'kü', x: 'iks', y: 'ye', p: 'pe', n: 'en', m: 'em', r: 're', c: 'ce', t: 'te', i: 'i', I: 'ı',
};
const variable = (s: string) => names[s] || names[s.toLowerCase()] || s;
function digits(value: string, set: string) {
  return Array.from(value, c => set.indexOf(c)).join('');
}

export function speakMath(raw: string): string {
  let text = raw.replace(/\bSEKK\b/g, 'sıradan en küçük kareler')
    .replace(/\bP\s*\(\s*([A-Z])\s*[|∣]\s*([A-Z])\s*\)/g, ' $2 verildiğinde $1 olayının olasılığı ')
    .replace(/\b([QP])\*(?!\s*[\p{L}\d(])/gu, (_, name) => ' ' + variable(name) + ' yıldız ')
    .replace(/(?<!\p{L})[ŷŶ](?!\p{L})/gu, ' ye şapka ')
    .replace(/\bQ_?([ds])\b/g, (_, index) => index === 'd' ? ' kü alt de ' : ' kü alt se ')
    .replace(/\bE\s*\(\s*([uy])\s*[|∣]\s*x\s*\)/g, (_, v: string) =>
      ' iks verildiğinde ' + (v === 'u' ? 'u' : 'ye') + ' değişkeninin koşullu beklenen değeri ')
    .replace(/\bE\s*\(\s*([uy])\s*\)/g, (_, v: string) =>
      ' ' + (v === 'u' ? 'u' : 'ye') + ' değişkeninin beklenen değeri ')
    .replace(/β(?:₀|_?0)/g, ' beta sıfır ').replace(/β(?:₁|_?1)/g, ' beta bir ')
    .replace(/([XxYyεϵu])(?:ᵢ|_i)/gu, '$1 alt i ')
    .replace(/σ²/g, 'varyans sigma kare').replace(/χ²/g, 'ki kare')
    .replace(/H[₀₁](?![\p{L}₀-₉\d])/gu, h => h === 'H₀' ? 'sıfır hipotezi' : 'alternatif hipotez')
    .replace(/\bMRSq₁,\s*q₂/g, 'birinci malın ikinci mal cinsinden marjinal ikame oranı')
    .replace(/\bMRSq₂,\s*q₁/g, 'ikinci malın birinci mal cinsinden marjinal ikame oranı')
    .replace(/(?<!\d)(\d{1,3}(?:\.\d{3})+)(?=,\d)/g, n => n.replace(/\./g, ''))
    .replace(/(\d+),(\d+)/g, (_, a: string, b: string) => a + ' virgül ' + b.replace(/^0+/, zeros => 'sıfır '.repeat(zeros.length)).trim())
    .replace(/%\s*([−-])?\s*(?=\d)/g, (_, sign) => sign ? 'eksi yüzde ' : 'yüzde ')
    .replace(/(^|[\s(])[−-]\s*(?=\d)/g, '$1eksi ')
    .replace(/([αβγθλμσπρεϵωδ∆Δ∂∞])/g, c => ' ' + letters[c] + ' ')
    .replace(/([₀-₉])(?=[a-zA-Z][₀-₉])/g, '$1 çarpı ')
    .replace(/([a-zA-Z])([₀-₉]+)/g, (_, base, index) => variable(base) + ' alt ' + digits(index, '₀₁₂₃₄₅₆₇₈₉') + ' ')
    .replace(/(?<!\p{L})[xXyYqQ](?=[⁰¹²³⁴-⁹⁺⁻])/gu, variable)
    .replace(/([⁺⁻]?)([⁰¹²³⁴-⁹]+)/g, (_, sign, power) => {
      if (!sign && power === '²') return ' kare ';
      if (!sign && power === '³') return ' küp ';
      return ' üzeri ' + (sign === '⁻' ? 'eksi ' : sign ? 'artı ' : '') + digits(power, '⁰¹²³⁴⁵⁶⁷⁸⁹') + ' ';
    });
  const formula = /[=≤≥<>≈≠±×÷∑√^]|\d\s*[/+*−]\s*\d|\b[A-Za-z]\s*\/\s*[A-Za-z]\b|\\(?:frac|sqrt|sum)/.test(text);
  if (formula) {
    text = text.replace(/\$/g, '')
      .replace(/\|([^|]+)\|/g, ' mutlak değer içinde $1 mutlak değer sonu ')
      .replace(/([A-Za-z])_(\w)\b/g, '$1 alt $2 ')
      .replace(/([a-zA-Z0-9])-(?=[a-zA-Z0-9](?!\p{L}))/gu, '$1−')
      .replace(/->/g, ' ardından ').replace(/\\(?:cdot|times)\b/g, '×').replace(/\\div\b/g, '÷')
      .replace(/\\leq?\b/g, '≤').replace(/\\geq?\b/g, '≥').replace(/\\neq\b/g, '≠')
      .replace(/\\(?:Delta|delta)\b/g, ' delta ').replace(/\\sum\b/g, '∑')
      .replace(/\\sqrt\{([^{}]+)\}/g, ' kök içinde $1 kök sonu ')
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, ' ($1) / ($2) ')
      .replace(/\{([^{}]+)\}_\{([^{}]+)\}/g, '$1 alt $2 ')
      .replace(/\*\*/g, '^').replace(/\^\{([^{}]+)\}/g, '^($1)')
      .replace(/(\d)(?=[a-zA-Z](?!\p{L}))/gu, '$1 çarpı ')
      .replace(/(?<!\p{L})[xXyYqQpPnNmMrRcCtTIi](?!\p{L})/gu, variable)
      .replace(/(?<=\d|\s)-(?=\s*[\d(])/g, '−').replace(/\s-\s/g, ' − ')
      .replace(/<=|>=|!=|[≤≥<>=≠≈±+−×∗*÷/^()∑√]/g, op => ' ' + symbols[op] + ' ');
  }
  return text.replace(/\s+([.,!?])/g, '$1').replace(/\s+/g, ' ').trim();
}
