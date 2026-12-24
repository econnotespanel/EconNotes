import type { GuideQuestion, StudyContentPayload, SummaryContent } from '@/types/study';
import { garbledText } from './sourceReadability';
import { guideSentences, practiceQuestions } from './studyGuide';

export type RecallCard = GuideQuestion & { evidence: string; topic: string; context?: string };
export type Grade = 'known' | 'guess' | 'miss' | 'surprise' | 'pass';
export type Attempt = { first: Grade; last: Grade; tries: number; due: number };
export type Session = { queue: number[]; results: Record<number, Attempt> };
const grades = new Set<Grade>(['known', 'guess', 'miss', 'surprise', 'pass']);
const clean = (s: string) => s.normalize('NFC').replace(/\s+/gu, ' ').trim();
const lower = (s: string) => clean(s).toLocaleLowerCase('tr-TR');

export function buildRecallCards(summary: SummaryContent): RecallCard[] {
  const sections = summary.sections.filter(s => s.content?.trim() && !garbledText(s.content))
    .map(s => ({ ...s, text: clean(s.content) }));
  const bySection = summary.practice?.length ? [] : sections.map((section, i) => ({
    id: String(i), title: section.heading, ref: section.pageRange || '',
    evidence: guideSentences(section.content),
  }));
  // Existing practice questions can cite sentences omitted by a short summary.
  // Keep the supplied evidence and only attach context if the exact text occurs there.
  const cards: RecallCard[] = [];
  const seen = new Set<string>();
  const questions = summary.practice?.length ? summary.practice
    : practiceQuestions(bySection.map(s => ({ ...s, evidence: s.evidence.filter(line => !line.includes('=')) })),
      ['test', 'gap'], 8);
  for (const q of questions) {
    if (typeof q?.evidence !== 'string' || !q.evidence.trim() || garbledText(q.evidence)
      || typeof q.prompt !== 'string' || !q.prompt.trim() || typeof q.answer !== 'string' || !q.answer.trim() || !['test', 'gap', 'written', 'boolean'].includes(q.format)) continue;
    if (q.format === 'test' && (!Array.isArray(q.options) || q.options.length < 2 ||
      !q.options.every(v => typeof v === 'string' && v.trim()) ||
      !q.options.some(v => lower(v) === lower(q.answer)))) continue;
    if (q.format === 'boolean' && !/^(?:Doğru|Yanlış)(?:[.\s]|$)/u.test(q.answer)) continue;
    const evidence = clean(q.evidence);
    const key = q.application ? q.prompt : evidence;
    if (seen.has(key)) continue;
    const source = sections.find(s => (!q.ref || (q.sectionRef || q.ref) === s.pageRange) && s.text.includes(evidence));
    cards.push({ ...q, evidence, topic: source?.heading || q.ref || 'Ders notu',
      context: source?.text });
    seen.add(key);
    if (cards.length === 50) break;
  }
  // Purely quantitative notes may have no verbal question candidates.
  if (!summary.practice?.length && cards.length < 8) {
    for (const section of bySection) {
      for (const line of section.evidence) {
        if (!/^[^=]{1,60}=[^=]{1,110}$/u.test(line) || seen.has(line)) continue;
        const [left, right] = line.split('=').map(s => s.trim());
        if (!left || !right) continue;
        cards.push({ topic: section.title, ref: section.ref, evidence: line, format: 'written',
          prompt: left + ' = ?  Bağıntıyı tamamlayıp terimleri açıkla.', answer: right });
        seen.add(line);
        if (cards.length === 8) return cards;
      }
    }
  }
  return cards;
}

// Offer an independent occurrence of a selected distractor, never an inferred definition.
export function relatedPassage(summary: SummaryContent, choice: string, evidence: string) {
  const term = lower(choice);
  if (!/^\p{L}{3,}$/u.test(term)) return;
  for (const section of summary.sections) {
    if (!section.content || garbledText(section.content)) continue;
    for (const line of guideSentences(section.content)) {
      if (line.length > 245 || line === evidence || garbledText(line)) continue;
      const tokens: string[] = lower(line).match(/\p{L}+/gu) || [];
      if (tokens.length >= 3 && tokens.includes(term)) {
        return { text: line, ref: section.pageRange || section.heading };
      }
    }
  }
}

export function recallAnswer(card: RecallCard) {
  return card.format === 'boolean' ? (card.answer.startsWith('Doğru') ? 'Doğru' : 'Yanlış') : card.answer;
}

export function gradeRecall(card: RecallCard, answer: string, sure: boolean): Grade {
  if (!answer.trim()) return 'pass';
  const normalized = (s: string) => lower(s).replace(/[.!?]+$/u, '');
  const correct = normalized(answer) === normalized(recallAnswer(card));
  return correct ? sure ? 'known' : 'guess' : sure ? 'surprise' : 'miss';
}

// A second look at a multiple choice item becomes unaided recall. No new facts are generated.
export function presentCard(card: RecallCard, again: boolean): RecallCard {
  if (again && card.application && card.format === 'test') {
    return { ...card, options: undefined, format: 'written', prompt: card.prompt + ' Gösterdiğin adımları gerekçelendir.' };
  }
  if (again && card.format === 'test' && card.prompt.includes('_____')) {
    return { ...card, options: undefined, format: 'gap' };
  }
  if (again && card.format === 'boolean') {
    return { ...card, format: 'written', prompt: 'Bu ifadeyi değerlendir ve gerekçesini yaz. “' + card.prompt + '”' };
  }
  return card;
}

// Clip only a verbatim passage in the saved video, preserving voice and local-only settings.
// A reference or a shared topic alone is insufficient for a match.
export function excerptFor(card: RecallCard, video?: StudyContentPayload): StudyContentPayload | undefined {
  if (!video?.guideVideo || !Array.isArray(video.scenes)) return;
  for (const raw of video.scenes) {
    const scene = raw as { ref?: string; title?: string; sentences?: string[]; labels?: string[]; visual?: string };
    if (!Array.isArray(scene?.sentences) || (card.ref && scene.ref !== card.ref)) continue;
    const lines = scene.sentences;
    for (let start = 0; start < lines.length; start++) {
      let text = '';
      for (let end = start; end < lines.length; end++) {
        if (typeof lines[end] !== 'string') break;
        text = clean(text + ' ' + lines[end]);
        if (!card.evidence.startsWith(text)) break;
        if (text !== card.evidence) continue;
        return {
          guideVideo: true, guideLocal: video.guideLocal, guidePace: video.guidePace, guideVoice: video.guideVoice,
          videoTitle: scene.title || card.topic,
          scenes: [{ title: scene.title || card.topic, ref: scene.ref, visual: scene.visual,
            sentences: lines.slice(start, end + 1), labels: scene.labels?.slice(start, end + 1) }],
        };
      }
    }
  }
}

export function startSession(cards: RecallCard[]): Session {
  return { queue: cards.map((_, i) => i), results: {} };
}

export function submitGrade(session: Session, grade: Grade, now: number): Session {
  const [id, ...queue] = session.queue;
  if (id === undefined) return session;
  const previous = session.results[id];
  const delay = grade === 'known' ? (previous && previous.last !== 'known' ? 1 : 3) : 0;
  const result: Attempt = {
    first: previous?.first ?? grade, last: grade, tries: (previous?.tries || 0) + 1,
    due: now + delay * 86400000,
  };
  // Each card gets at most one extra turn in the initial round. Never trap a learner in a loop.
  if (!previous && grade !== 'known') queue.splice(Math.min(queue.length, grade === 'surprise' ? 1 : 2), 0, id);
  return { queue, results: { ...session.results, [id]: result } };
}

export function dueQueue(session: Session, now: number) {
  return Object.keys(session.results).map(Number).filter(id => session.results[id].due <= now)
    .sort((a, b) => {
      const priority = (i: number) => session.results[i].last === 'surprise' ? 0 : session.results[i].last === 'known' ? 2 : 1;
      return priority(a) - priority(b) || session.results[a].due - session.results[b].due;
    });
}

// No note text, selected options or typed answers in persistent storage.
export function sessionKey(user: string, id: string, cards: RecallCard[]) {
  let hash = 2166136261;
  for (const card of cards) {
    const str = JSON.stringify([card.prompt, card.answer, card.evidence, card.ref, card.options]);
    for (let i = 0; i < str.length; i++) hash = Math.imul(hash ^ str.charCodeAt(i), 16777619);
  }
  return 'econnotes_recall_v1_' + user + '_' + id + '_' + (hash >>> 0).toString(36);
}

export function loadSession(key: string, cards: RecallCard[]): Session {
  const fresh = startSession(cards);
  try {
    const saved: Session = JSON.parse(localStorage.getItem(key) || 'null');
    const valid = (id: number) => Number.isInteger(id) && id >= 0 && id < cards.length;
    if (!saved || !Array.isArray(saved.queue) || !saved.queue.every(valid) ||
      new Set(saved.queue).size !== saved.queue.length ||
      !saved.results || Array.isArray(saved.results) || typeof saved.results !== 'object') return fresh;
    for (const [key, row] of Object.entries(saved.results)) {
      if (String(Number(key)) !== key || !valid(Number(key)) || !grades.has(row.first) || !grades.has(row.last) || !Number.isFinite(row.due) ||
        row.due < 0 || row.due > 8640000000000000 || !Number.isInteger(row.tries) || row.tries < 1) return fresh;
    }
    if (cards.some((_, id) => !saved.results[id] && !saved.queue.includes(id))) return fresh;
    return saved;
  } catch { return fresh; }
}
