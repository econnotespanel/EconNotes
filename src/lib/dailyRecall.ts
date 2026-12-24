import { caseQuestions } from './appliedPractice';
import { buildRecallCards, sessionKey, type Grade, type RecallCard } from './studyRehearsal';
import { studyBody } from './studyText';
import { guideSentences, practiceQuestions } from './studyGuide';
import { garbledText, reliableLines } from './sourceReadability';
import { changeJournal, record, studyDay, type Journal, type Source } from './studyDay';

export function cardsFromText(title: string, raw: string): RecallCard[] {
  const text = reliableLines(studyBody(raw).text);
  if (!text) return [];
  const sections = text.split(/(?=^--- (?:Sayfa|Slayt) \d+ ---\s*$)/gm).flatMap((part) => {
    const heading = part.match(/^--- ((?:Sayfa|Slayt) \d+) ---\s*/);
    const content = part.slice(heading?.[0].length || 0).trim();
    if (!content || garbledText(content)) return [];
    return [{ heading: title, pageRange: heading?.[1] || '', content }];
  });
  const topics = sections.map((s, i) => ({
    id: String(i),
    title,
    ref: s.pageRange,
    evidence: guideSentences(s.content).filter((line) => !garbledText(line)),
  }));
  // Keep original prompts addressable for existing Hata Defterim entries.
  const practice = [...caseQuestions(topics), ...practiceQuestions(topics, ['test', 'gap'], 12)];
  const summary = { overview: '', keyPoints: [], sections };
  const first = buildRecallCards({ ...summary, practice });
  if (first.length >= 3) return first;
  // Quantitative notes sometimes have only equations.
  const other = buildRecallCards(summary).filter((c) => !first.some((q) => q.evidence === c.evidence));
  return [...first, ...other];
}

// Only an identifier is retained, never the passage, the answer or the student's text.
export function cardKey(source: Source, card: RecallCard) {
  return sessionKey(source.kind, source.id, [card]);
}
export function chooseCards(bank: RecallCard[], source: Source, data: Journal, retry?: string) {
  const choices = bank.map((card, index) => ({ card, position: index + 1, key: cardKey(source, card) }));
  if (retry) return choices.filter((c) => c.key === retry).slice(0, 1);
  const last = new Map(data.answers.map((a) => [a.key, a]));
  const priority = (k: string) => {
    const trace = last.get(k);
    if (!trace) return '1';
    return (trace.status === 'wrong' ? '0' : '2') + trace.due;
  };
  return choices.sort((a, b) => priority(a.key).localeCompare(priority(b.key))).slice(0, 3);
}
export function saveGrade(
  user: string,
  source: Source,
  card: RecallCard,
  position: number,
  grade: Grade,
  completed = false,
) {
  const day = studyDay();
  return changeJournal(user, (data) => {
    record(data, source, cardKey(source, card), position, grade, day);
    if (completed && source.kind === 'note') {
      const done = (data.done[day] ||= []);
      if (!done.includes(source.id)) done.push(source.id);
    }
  });
}
