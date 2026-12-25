import { guideBridge } from './lessonDirection';
import { isMathLine, reviewHint } from './studyText';
import type { VideoScenarioPlan } from '@/types/study';

type Style = VideoScenarioPlan['narrationStyle'];
export type Recall = { question: string; answer: string };
type Cue = { text: string; label: string };
type Walkthrough = { intro: string; explanation: string[]; evidence: string[]; recall: Recall };

// Use mechanical deductions only for a recognized relation with all the required
// evidence in this scene. Never assign arbitrary values to the student's variables.
function walkthrough(lines: string[], heading = ''): Walkthrough | undefined {
  const content = heading + ' ' + lines.join(' ');
  const mrs = lines.find(s => /^(?:O halde )?MRS(?:q₁,\s*q₂)?\s*=\s*[∆Δ]q₂\s*\/\s*[∆Δ]q₁(?: olacaktır)?\.?$/u.test(s));
  const definition = lines.find(s => /marjinal ikame oranı/iu.test(s) && /farksızlık eğrisi/iu.test(s) && /vazgeç/iu.test(s));
  if (mrs && definition && /bir birim/iu.test(definition)) return {
    intro: 'Aynı farksızlık eğrisinde kalmak için bir maldan bir birim daha aldığında diğerinden ne kadar vazgeçersin?',
    explanation: ['Marjinal ikame oranı bu değiş tokuşu ölçer. İki miktarı birbirine karıştırmamak için kesre bakalım.',
      'Üstte ikinci malın miktarındaki değişim var. Bunu alttaki birinci malın miktarındaki değişime bölüyoruz.',
      'İlk miktar artarken ikincisi azalıyorsa değişimler ters işaretlidir. Bu yazımda oran negatiftir.'],
    evidence: [mrs, definition],
    recall: { question: 'Bu gösterimde ikinci malın miktarındaki değişim kesrin neresinde?',
      answer: 'Δq₂ kesrin üstünde, yani pay kısmında yer alır. Altta ise Δq₁ bulunur.' },
  };
  const cap = lines.find(s => /^p₁\s*q₁\s*\+\s*p₂\s*q₂\s*(?:≤|<=)\s*I\.?$/.test(s));
  const equality = lines.find(s => /^p₁\s*q₁\s*\+\s*p₂\s*q₂\s*=\s*I\.?$/.test(s));
  if (cap && /bütçe|harcama/iu.test(content)) return {
    intro: 'İki mal alıyorsun. Seçtiğin sepet için bütçen yeterli mi?',
    explanation: ['İki mal için ayrı ayrı yapılan harcamaları topla. Soldaki toplamı sağdaki bütçeyle karşılaştır.',
      'Küçük eşit işareti iki durumu kapsar. Toplam daha küçükse para kalır. Eşitse bütçenin tamamı harcanır.',
      ...(equality ? ['Bu eşitlik bütçe doğrusunu verir. Doğrunun üzerindeki her sepet bütçeyi tam olarak tüketir.'] : [])],
    evidence: equality ? [cap, equality] : [cap],
    recall: { question: 'Harcama bütçeden küçükse eşitlik sağlanır mı?', answer: 'Hayır. Bütçe kısıtı sağlanır ama harcanmamış bir tutar kalır.' },
  };
  const conditional = lines.find(s => /^E\s*\(\s*u\s*[|∣]\s*x\s*\)\s*=\s*0\.?$/.test(s));
  const average = lines.find(s => /^E\s*\(\s*u\s*\)\s*=\s*0\.?$/.test(s));
  if (conditional && average && /regresyon|koşullu|hata terimi/iu.test(content)) return {
    intro: 'Hataların genel ortalaması sıfırsa her grupta da sıfır olduğunu söyleyebilir miyiz?',
    explanation: ['Bu ilk eşitlik yalnızca genel ortalamayı anlatır. Farklı gruplardaki artılar ve eksiler birbirini götürebilir.',
      'Şimdi x değerini sabit tut. Koşullu ortalama varsayımında, her x düzeyinde hatanın beklenen değeri sıfırdır.',
      'Bu daha güçlü bir koşuldur. Tek tek bütün hataların sıfır olmasını gerektirmez.'],
    evidence: [average, conditional],
    recall: { question: 'Sadece genel ortalamayı bilmek yeterli mi?', answer: 'Hayır. Koşullu ortalama her x düzeyinde ayrı ayrı sıfır olmalı.' },
  };
  const regression = lines.find(s => /^[Yy](?:ᵢ|_i)?\s*=\s*β(?:₀|_?0)\s*\+\s*β(?:₁|_?1)\s*[×*]?\s*[Xx](?:ᵢ|_i)?\s*\+\s*(?:[εϵu]|e)(?:ᵢ|_i)?\.?$/.test(s));
  if (regression && /regresyon|ekonometri|hata terimi/iu.test(content)) return {
    intro: 'Bir regresyon denkleminde sabit terimi, eğimi ve hata terimini nasıl ayırt edersin?',
    evidence: [regression],
    explanation: ['Önce sabit terimi bul. X sıfır olduğunda doğrunun verdiği değer beta sıfırdır.',
      'Beta bir, doğrunun eğimidir. X bir birim artınca doğrunun verdiği değer beta bir kadar değişir.',
      'En sondaki hata terimi, gözlenen değer ile doğrunun verdiği değer arasındaki farkı temsil eder.'],
    recall: { question: 'X bir birim değişince hangi katsayıya bakarsın?', answer: 'Eğimi gösteren β₁ katsayısına bakarsın.' },
  };
  for (const line of lines) {
    const linear = line.match(/^([A-Za-z])\s*=\s*([−-]?\d+(?:,\d+)?)\s*([+−-])\s*(\d+(?:,\d+)?)\s*[×*]?\s*([A-Za-z])\.?$/);
    if (!linear || linear[1] === linear[5] || Number(linear[4].replace(',', '.')) === 0) continue;
    const [, y, a, sign, slope, x] = linear;
    const change = slope + ' birim ' + (sign === '+' ? 'artar' : 'azalır');
    return {
      intro: x + ' bir birim arttığında ' + y + ' nasıl değişir?',
      explanation: ['Önce sabit terimi bulalım. ' + x + ' sıfır olduğunda çarpım sıfır olur ve geriye ' + a + ' kalır.',
        'Şimdi katsayıya ve önündeki işarete bak. ' + x + ' bir birim artarsa ' + y + ' ' + change + '.'],
      evidence: [line],
      recall: { question: x + ' sıfır olduğunda ' + y + ' kaç olur?', answer: 'Sabit terim olan ' + a + ' kalır.' },
    };
  }
}

function recallFrom(lines: string[], heading: string): Recall | undefined {
  const formula = lines.find(line => /^[\p{L}₀-₉]{1,12}\s*=\s*[^=]+$/u.test(line) && !reviewHint(line));
  if (formula) return { question: formula.split('=')[0].trim() + ' hangi ifadeye eşittir?', answer: formula };
  const definition = lines.find(s => !isMathLine(s) && /denir|tanımlan|ifade eder|anlamına gelir|olarak adlandırılır/iu.test(s));
  const example = lines.find(s => /örneğin|mesela|söz gelimi/iu.test(s));
  const cause = lines.find(s => /çünkü|dolayı|sebebi|nedeni|bağlıdır|yol açar/iu.test(s));
  const answer = definition || cause || example || lines.find(s => !isMathLine(s) && s.length >= 32);
  if (!answer) return;
  const gap = answer.match(/([\p{L}]{5,})(?=\s+(?:denir|olarak adlandırılır|anlamına gelir)|[.!?]$)/u);
  if (gap && gap.index && gap.index > 15 && answer.length <= 195) {
    return { question: 'Cümleyi tamamla. ' + answer.slice(0, gap.index) + '____' + answer.slice(gap.index + gap[0].length), answer };
  }
  return { question: '“' + heading + '” bölümündeki ' + (definition ? 'tanımı' : cause ? 'ilişkiyi' : example ? 'örneği' : 'ana fikri') +
    ' nasıl açıklarsın?', answer };
}

// Keep one transcript for speech, scrubbing and subtitles. Prefer phrase breaks;
// never split a short equation, decimal, or a signed operand across two captions.
function captions(cues: Cue[]) {
  return cues.flatMap(({ text, label }) => {
    const out: Cue[] = [];
    let rest = text;
    while (rest.length > 128) {
      const breaks = [...rest.slice(0, 129).matchAll(/(?<=[.!?,;])\s+|\s+(?=ancak |çünkü |oysa |fakat |buna |dolayısıyla )/giu)];
      const at = breaks.filter(m => m.index! >= 55).pop()?.index ?? rest.lastIndexOf(' ', 128);
      if (at <= 0) break;
      const nearOperator = /[+×=≤≥−*/-]\s*$/.test(rest.slice(0, at)) || /^\s*[+×=≤≥−*/-]/.test(rest.slice(at));
      const stop = nearOperator ? rest.lastIndexOf(' ', at - 1) : at;
      if (stop < 1) break;
      out.push({ text: rest.slice(0, stop), label });
      rest = rest.slice(stop).trimStart();
    }
    out.push({ text: rest, label });
    return out;
  });
}

export function teachSection(heading: string, lines: string[], role: (s: string) => string, style: Style, short: boolean) {
  const steps = walkthrough(lines, heading);
  const bridge = !steps && !short && style !== 'academic' ? guideBridge(heading,lines) : undefined;
  const recall = steps?.recall || (bridge ? {question:bridge.question,answer:bridge.answer} : recallFrom(lines, heading));
  const cues: Cue[] = [];
  const add = (text: string, label: string) => cues.push({ text, label });
  if (steps) {
    if (!short) add(style === 'exam_focus' ? 'Sınavda şuna dikkat et. ' + steps.intro : steps.intro, 'Düşün');
    add(steps.evidence[0].replace(/^O halde (MRS.+) olacaktır\.$/, '$1'), 'Bağıntı');
    if (short) add(steps.explanation[1], 'Yorum');
    else {
      add(steps.explanation[0], 'İlk adım');
      add(steps.explanation[1], 'Yorum');
      if (steps.evidence[1] && isMathLine(steps.evidence[1])) add(steps.evidence[1], 'Bağıntı');
      if (steps.explanation[2]) add(steps.explanation[2], 'Sonuç');
      if (style === 'academic' && steps.evidence[1] && !isMathLine(steps.evidence[1])) add(steps.evidence[1], 'Tanım');
    }
  } else if(bridge){
    add(bridge.open, 'Düşün');
    lines.forEach(line=>add(line,role(line)));
    add(bridge.demo, 'Uygulama');
    add(bridge.resolve, 'Çıkarım');
  } else {
    const definition = lines.find(s => role(s) === 'Tanım');
    const example = lines.find(s => role(s) === 'Örnek');
    const distinction = lines.find(s => role(s) === 'Ayrım' || role(s) === 'Koşul');
    const cause = lines.find(s => role(s) === 'İlişki');
    const focus = style === 'exam_focus' ? distinction || cause : style === 'feynman' ? example || definition : definition;
    // Never introduce text into formula-only sequences or invent a premise for an example.
    if (!short && heading.length < 65 && !isMathLine(heading) && lines.length > 1 && !lines.every(isMathLine)) {
      const term = heading.replace(/ \(\d+\)$/, '');
      if (focus && focus === distinction) add('“' + term + '” konusunda hangi ayrıntı sonucu değiştiriyor?', 'Dikkat');
      else if (focus && focus === example) add('“' + term + '” konusunu bir örnekle düşünelim.', 'Örnek');
      else if (definition) {
        const concept = definition.match(/([\p{L}]{3,}(?:\s+\p{L}{3,}){0,2})\s+denir\.$/u)?.[1];
        const subject = concept && !/\b(?:bu|bir|buna|ise|da|de|ve)\b/iu.test(concept) &&
          term.toLocaleLowerCase('tr-TR').includes(concept.toLocaleLowerCase('tr-TR')) ? concept : term;
        add('“' + subject + '” ne anlama geliyor?', 'Düşün');
      }
      else if (cause) add('“' + term + '” konusunda neden ve sonuç nasıl bağlantılı?', 'Düşün');
    }
    lines.forEach((line, i) => {
      const label = role(line);
      const hint = label === 'Bağıntı' && reviewHint(line);
      if (hint && !short) add('Bu satırdaki işlemi kaynakla karşılaştır. ' + hint, 'Kontrol');
      add(line, i && label === 'Ana fikir' ? 'Açıklama' : label);
    });
  }
  const parts = captions(cues);
  return { sentences: parts.map(c => c.text), labels: parts.map(c => c.label), recall };
}

// A PDF diagram, a running header and a cut-off half of a fraction are not
// sentences. Retain the raw source for the reader even when omitted from speech.
export function speakable(line: string) {
  if (/^(?:şekil|tablo|grafik)\s+\d|^(?:bkz\.|kaynak:)|\.{4}|@/iu.test(line)) return false;
  if (/^(?:\p{L} \p{L} →|[),=≤≥→]|[A-Za-z]\s*[′₀-₉]*\s*[),]|0\s+\p{L}[₀-₉])|^[a-zçğıöşü]{3,}\s/u.test(line)) return false;
  if (/^(?:\p{L}|∆\p{L})[₀-₉]+\s*=\s*(?:∆\p{L}|\p{L})$/u.test(line)) return false;
  if (/[=÷×+\-−,;:/]$/.test(line) || /^(?:olarak|olduğu|nin|nın|ları|leri|şeklinde|ve|ile)\s/iu.test(line)) return false;
  let depth = 0;
  for (const c of line) {
    if (c === '(') depth++;
    if (c === ')' && --depth < 0) return false;
  }
  if (depth > 0) return false;
  if (!isMathLine(line)) return true;
  return line.length < 280 && !reviewHint(line) && !/(?:\s|^)[=≤≥]\s*$/.test(line);
}

export function teachingLines(lines: string[], limit: number) {
  const clean = lines.filter(speakable);
  if (!clean.length) return lines.slice(0, limit);
  const steps = walkthrough(clean);
  const complete = clean.filter(line => (isMathLine(line) && !/\p{Ll}{4,}$/u.test(line)) || /[.!?]$/.test(line) || line.includes(' · '));
  const pool = complete.length ? complete : clean;
  const definition = pool.find(s => /denir|tanımlan|ifade eder|adlandırılır|anlamına gelir/iu.test(s));
  const idea = pool.find(s => !isMathLine(s) && s.length > 30 && !/^(?:bu |o halde|yani|dolayısıyla|bir önceki|şekil )/iu.test(s));
  const context = steps && pool.find(s => /bütçe|harcama/iu.test(s));
  const chosen = new Set([...new Set([...(steps?.evidence || []), context, definition, idea, pool.find(isMathLine),
    pool.find(s => /örneğin|mesela|örnek/iu.test(s)), pool.find(s => /çünkü|ancak|bağlı|sonuc/iu.test(s)), ...pool]
    .filter((x): x is string => !!x))].slice(0, limit));
  return [...new Set(lines.filter(l => chosen.has(l)))];
}

export function lessonScore(lines: string[]) {
  const clean = lines.filter(speakable);
  return (walkthrough(clean) ? 30 : 0) + (clean.some(l => /denir|tanımlan|ifade eder|adlandırılır/iu.test(l)) ? 6 : 0)
    + (clean.some(l => /örneğin|çünkü|bağlıdır/iu.test(l)) ? 3 : 0)
    + (clean.some(l => isMathLine(l) && l.length < 80) ? 2 : 0)
    + Math.min(5, clean.filter(l => /[.!?]$/.test(l) && l.length >= 35).length);
}
