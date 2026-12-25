import type { QuizQuestion, QuizFormat, StudyProgressRow, StudyMaterial } from '@/types/study';
import { uncertainLine, garbledText } from './sourceReadability';

export const subjects = [
  ['Enflasyon', /enflasyon|tüfe|fiyat endeksi|satın alma gücü|reel ücret|deflatör/],
  ['Esneklik', /esnekli|elastikiyet|birim elastik/],
  ['Piyasa dengesi', /(?:^|[^\p{L}])arz|talep|denge fiyat|tavan fiyat|taban fiyat|kıtlık/u],
  ['Regresyon', /regresyon|en küçük kare|artık terim|ekonometri|korelasyon/],
  ['Olasılık', /olasılık|yoğunluk fonksiyonu|normal dağılım|bayes|koşullu olas/],
  ['İstatistik', /varyans|ortalama|standart sapma|örneklem|istatistik/],
  ['Çarpan', /harcama çarpanı|keynes|tüketim eğilimi|marjinal tasarruf/],
  ['Finans', /bileşik faiz|basit faiz|iskonto|bugünkü değer|net getiri/],
  ['Maliyet', /fırsat maliyeti|marjinal maliyet|karşılaştırmalı üstünlük/],
  ['Matematik', /türev|integral|fonksiyon|denklem|yüzde|cebir/],
] as const;
const lower = (s: string) => s.normalize('NFC').toLocaleLowerCase('tr');
export function subjectOf(s: string) {
  return subjects.find(([, re]) => re.test(lower(s)))?.[0];
}

export interface ExamStyle {
  count: number;
  mc: number;
  calculation: number;
  reasoning: number;
  labels: { name: string; count: number }[];
  confidence: string;
  duplicates: number;
}
const numbers = /^\s*(?:soru\s*)?\d{1,3}\s*[.):-]\s*(?!\d+\b[.,])/iu;
const option = /(?:^|\s)[A-Ea-e][.)]\s+/gu;
const command =
  /açıkla|gösterin|hesapla|analiz edi|bulunuz|bulun\b|karşılaştır|nedir|tartış|çözün|hangisi|gerekçelendir|yorumla|yazınız|çiziniz|belirtiniz|değerlendir|kanıtla|tanımla|ispatla|\?/iu;
export function analysePapers(raw: string): ExamStyle {
  const text = raw
    .slice(0, 250000)
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/(?:^|\n)\s*(?:cevap anahtarı|yanıt anahtarı)[^\n]*(?:\n(?!===)[^\n]*)*/giu, '\n')
    .replace(/([?!.])\s+(?=(?:Soru\s*)?\d{1,3}[.)]\s+\p{Lu})/gu, '$1\n');
  const questions = new Map<string, string>();
  let duplicates = 0;
  for (const paper of text.split(/\n===\n/)) {
    const lines = paper
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !/^(?:--- |öğrenci|ad[ı ]*soyad|süre\s*[:.]|cevap\s*[:.]|yanıt\s*[:.])/iu.test(l));
    const numbered = lines.some((l) => numbers.test(l));
    const blocks: string[] = [];
    for (const line of lines) {
      if (numbered ? numbers.test(line) : command.test(line) && !/^[A-Ea-e][.)]/u.test(line))
        blocks.push(line.replace(numbers, ''));
      else if (blocks.length) blocks[blocks.length - 1] += ' ' + line;
    }
    for (const block of blocks) {
      const stem = block.split(option)[0].trim();
      if (
        stem.length < 10 ||
        stem.length > 1600 ||
        garbledText(stem) ||
        uncertainLine(stem) ||
        (!command.test(stem) && !(block.match(option)?.length >= 2))
      )
        continue;
      const key = lower(stem).replace(/\s+/g, ' ').trim();
      if (questions.has(key)) {
        duplicates++;
        continue;
      }
      questions.set(key, block);
      if (questions.size === 150) break;
    }
    if (questions.size >= 150) break;
  }
  let mc = 0,
    calculation = 0,
    reasoning = 0;
  const counts = new Map<string, number>();
  const terms = new Map<string, number>();
  for (const [stem, whole] of questions) {
    if ((whole.match(option) || []).length >= 2 || /hangisi|aşağıdakilerden/.test(stem)) mc++;
    if (/hesapla|kaçtır|türev|integral|işlem|çözünüz|[=×÷%]|\d[\d,.]*\s*(?:tl|birim)/.test(stem))
      calculation++;
    if (
      /gerekçe|yorumla|karşılaştır|durumunda|varsay|tartış|analiz|açıkla|neden|değerlendir|çıkarım/.test(stem)
    )
      reasoning++;
    const subject = subjectOf(stem);
    if (subject) counts.set(subject, (counts.get(subject) || 0) + 1);
    for (const word of new Set(stem.match(/\p{L}{6,}/gu) || [])) {
      if (
        !/^(?:aşağı|soru|doğru|yanlış|göster|bulun|hangisi|açıkla|gerek|veril|şekil|hesap|nedir|tanımla|karşılaş|sonuç|olduğ|durum|yorum|tartış|ifade|konusu|üzerin|birlikte|olarak|seçenek|değil|buna|yazınız|belirt|yukarı|değerlendir)/.test(
          word,
        )
      )
        terms.set(word, (terms.get(word) || 0) + 1);
    }
  }
  const count = questions.size;
  if (!counts.size) for (const [word, n] of terms) if (n >= 2) counts.set(word, n);
  return {
    count,
    duplicates,
    mc,
    calculation,
    reasoning,
    confidence: count < 4 ? 'Sınırlı örnek' : count < 10 ? 'Orta örneklem' : 'Geniş örneklem',
    labels: [...counts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ name, count })),
  };
}

// The exam itself stays in the browser. Only aggregate instructions are attached to the new quiz.
export function examSettings(a: ExamStyle, notes: string) {
  if (!a.count) throw new Error('Önce en az bir soru ekle.');
  const format: QuizFormat = a.mc === 0 ? 'open_ended' : a.mc === a.count ? 'multiple_choice' : 'mixed';
  const count = Math.min(16, Math.max(4, a.count));
  const target = (n: number) => Math.round((count * n) / a.count);
  const choices = format === 'mixed' ? Math.max(1, Math.min(count - 1, target(a.mc))) : target(a.mc);
  const topics = a.labels
    .filter((l) => subjects.some(([name, re]) => l.name === name && re.test(lower(notes))))
    .map((l) => l.name);
  return {
    questionCount: count,
    quizFormat: format,
    difficulty: 'hard' as const,
    paperMix: { choices, topics },
    examFocus: '',
    deepResearch: false,
    examMode: 'balanced' as const,
    customPrompt:
      'Seçili notlardan özgün deneme hazırla. ' +
      count +
      ' sorunun yaklaşık ' +
      choices +
      ' tanesi test, kalanı açık uçlu olsun. ' +
      target(a.calculation) +
      ' soruda hesaplama, ' +
      target(a.reasoning) +
      ' soruda çıkarım ve gerekçelendirme iste. Bu beceriler örtüşebilir. Yeni senaryolar kur. ' +
      (topics.length ? 'Öncelikli konular ' + topics.join(', ') + '.' : ''),
  };
}

// Never fill a missing format with an unrelated question type.
export function withinPaperMix(questions: QuizQuestion[], count: number, choices: number) {
  let mc = choices,
    written = count - choices;
  return questions.filter((q) => (q.type === 'short_answer' ? written-- > 0 : mc-- > 0));
}

export type SessionKind = 'quiz' | 'oral' | 'foundation';
export type Evidence = { topic: string; kind: SessionKind; right: boolean; seconds: number; at: number };
export const insightKey = (user: string) => 'econnotes:insights:1:' + user;
const valid = (o: Evidence) =>
  o &&
  typeof o.topic === 'string' &&
  o.topic.length > 0 &&
  o.topic.length <= 75 &&
  typeof o.right === 'boolean' &&
  ['quiz', 'oral', 'foundation'].includes(o.kind) &&
  Number.isFinite(o.at) &&
  Number.isFinite(o.seconds) &&
  o.seconds >= 0;
export function historyFor(user: string): Evidence[] {
  if (!user) return [];
  try {
    const rows = JSON.parse(localStorage.getItem(insightKey(user)) || '[]');
    return Array.isArray(rows) ? rows.filter(valid).slice(-250) : [];
  } catch {
    return [];
  }
}
export function remember(user: string, entries: Evidence[]) {
  if (!user || !entries.length) return false;
  try {
    localStorage.setItem(
      insightKey(user),
      JSON.stringify([...historyFor(user), ...entries.filter(valid)].slice(-250)),
    );
    return true;
  } catch {
    return false;
  }
}
function questionTopic(q: QuizQuestion, course?: string | null) {
  return (
    subjectOf(q.question) || subjectOf(q.topic || '') || (q.topic || course || 'Genel').trim().slice(0, 75)
  );
}

// Only the chosen teaching strategy goes to the coach. Never attach history or prior answers.
export function coachPrompt(rows: Evidence[], q: QuizQuestion, reviewed: boolean, course?: string | null) {
  const topic = questionTopic(q, course);
  const recent = topic === 'Genel' ? [] : rows.filter((r) => r.topic === topic).slice(-5);
  const misses = recent.filter((r) => !r.right).length;
  if (misses >= 2)
    return reviewed
      ? 'Önce çözüm için gereken temel kavramı bir örnekle açıkla. Seçimimdeki ilk hatayı adım adım göster ve aynı kavramı farklı bir durumla yokla.'
      : 'Cevabı veya doğru seçeneği söyleme. Çözmek için gereken ön bilgiyi yoklayan tek bir kısa soru sor ve yanıtımı bekle.';
  if (recent.length >= 3 && !misses)
    return reviewed
      ? 'Çözümümü kısaca kontrol et. Sonucu değiştiren bir varsayımla daha zor bir örnek sor ve yanıtımı bekle.'
      : 'Cevabı veya doğru seçeneği söyleme. En kritik varsayımı kendim bulmam için tek bir ipucu ver.';
  return reviewed
    ? 'Bu soruda doğru çözümü adım adım göster. Seçimimde varsa hatayı ve kontrol yöntemini açıkla.'
    : 'Doğru seçeneği söyleme. Bu sorunun ilk adımına götüren bir ipucu ver.';
}

export function quizEvidence(
  questions: QuizQuestion[],
  choices: Record<number, number>,
  grades: Record<number, { score: number }>,
  seconds: number[],
  course?: string | null,
): Evidence[] {
  return questions.flatMap((q, i) => {
    const open = q.type === 'short_answer';
    if (open ? !Number.isFinite(grades[i]?.score) : choices[i] === undefined || q.correctIndex == null)
      return [];
    const topic = questionTopic(q, course);
    return [
      {
        topic,
        kind: 'quiz' as const,
        right: open ? grades[i].score >= 60 : choices[i] === q.correctIndex,
        seconds: Math.round(seconds[i] || 0),
        at: Date.now(),
      },
    ];
  });
}
export function topicStats(rows: Evidence[]) {
  const groups = new Map<string, Evidence[]>();
  for (const r of rows) {
    const label = r.topic.trim();
    const list = groups.get(label) || [];
    list.push(r);
    groups.set(label, list);
  }
  return [...groups]
    .map(([topic, list]) => {
      const right = list.filter((x) => x.right).length;
      const timed = list
        .filter((x) => x.seconds > 0 && x.seconds < 1800)
        .map((x) => x.seconds)
        .sort((a, b) => a - b);
      const mid = Math.floor(timed.length / 2);
      return {
        topic,
        right,
        total: list.length,
        rate: Math.round((right * 100) / list.length),
        recentMisses: list.slice(-5).filter((x) => !x.right).length,
        median: timed.length
          ? Math.round((timed[mid] + timed[Math.floor((timed.length - 1) / 2)]) / 2)
          : null,
      };
    })
    .sort((a, b) => b.recentMisses - a.recentMisses || a.rate - b.rate || b.total - a.total);
}
export function previousExams(progress: StudyProgressRow[], materials: StudyMaterial[]) {
  const titles = new Map(
    materials.filter((m) => m.material_type === 'quiz').map((m) => [m.id, m.course || m.title]),
  );
  return progress
    .filter(
      (p) =>
        titles.has(p.material_id) && p.total_questions > 0 && p.score >= 0 && p.score <= p.total_questions,
    )
    .sort((a, b) => b.completed_at.localeCompare(a.completed_at))
    .slice(0, 5)
    .map((p) => ({ ...p, label: titles.get(p.material_id)! }));
}
