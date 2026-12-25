import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ReplyText } from '@/components/ReplyText';
import { useReplyFlow, wordEnds } from '@/lib/replyFlow';
import {
  guideBridge,
  motifFor,
  exampleState,
  readLine,
  residuals,
  normalExample,
} from '@/lib/lessonDirection';
import {
  buildSceneSpeakerTurns,
  lessonPhrasing,
  normalizeForTurkishSpeech,
} from '@/components/study/video/speechEngine';
import { buildStudioContent } from '@/components/study/video/sceneModel';
import { lessonFromGuide } from '@/lib/studyLesson';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const user = { role: 'user', content: 'Fiyat düşünce ne olur?' };
const answer = { role: 'assistant', content: 'Talep edilen miktar artar.' };
const history = [
  { role: 'user', content: 'İktisat nedir?' },
  { role: 'assistant', content: 'Kaynakların nasıl dağıldığını inceler.' },
];
function Feed({
  busy = false,
  preview = '',
  items,
}: {
  busy?: boolean;
  preview?: string;
  items: typeof history;
}) {
  const replies = useReplyFlow(items, busy);
  return (
    <section>
      {items.map((m, i) => (
        <ReplyText key={i} content={m.content} flow={replies.forMessage(m)} />
      ))}
      {preview && (
        <div>
          <ReplyText preview content={preview} flow={replies.preview} />
        </div>
      )}
    </section>
  );
}
describe('Yeni yanıtların görünmesi', () => {
  it('keeps history and the question intact, animates just the new response and supports skip', () => {
    vi.useFakeTimers();
    const ui = render(<Feed items={history} />);
    expect(screen.getByText(history[1].content)).toBeVisible();
    ui.rerender(<Feed busy items={[...history, user]} />);
    expect(screen.getByText(user.content)).toBeVisible();
    ui.rerender(<Feed items={[...history, user, answer]} />);
    expect(screen.getByText('Talep')).toBeInTheDocument();
    expect(screen.queryByText(answer.content)).toBeNull();
    act(() => vi.advanceTimersByTime(54));
    expect(screen.getByText('Talep edilen')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tümünü göster' }));
    expect(screen.getByText(answer.content)).toBeVisible();
    expect(vi.getTimerCount()).toBe(0);
    ui.rerender(<Feed busy items={[...history, user, answer, { ...user }]} />);
    expect(screen.getByText(answer.content)).toBeVisible();
  });
  it('keeps the revealed words between a token preview and the final message', () => {
    vi.useFakeTimers();
    const ui = render(<Feed items={[user]} busy preview="Talep edilen miktar" />);
    act(() => vi.advanceTimersByTime(52));
    ui.rerender(<Feed items={[user, answer]} />);
    expect(screen.getByText('Talep edilen')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(180));
    expect(screen.getByText(answer.content)).toBeVisible();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('respects reduced motion and does not start a timer for saved chats', () => {
    vi.useFakeTimers();
    const media = window.matchMedia('all');
    vi.spyOn(window, 'matchMedia').mockReturnValue({ ...media, matches: true });
    const ui = render(<Feed busy items={[user]} />);
    ui.rerender(<Feed items={[user, answer]} />);
    expect(screen.getByText(answer.content)).toBeVisible();
    expect(screen.queryByRole('button')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('does not split mathematical notation, inline code or links in completed text', () => {
    const full = 'Örnek $P = 10$ ve `x + y` [ders notu](https://example.org)';
    const cuts = wordEnds(full);
    expect(cuts).toHaveLength(5);
    expect(full.slice(0, cuts[1])).toBe('Örnek $P = 10$');
    expect(cuts.at(-1)).toBe(full.length);
  });
});
describe('Konuya bağlı dersler', () => {
  it('links the lesson question and worked example to the diagram without changing the original', () => {
    const heading = 'Arz ve talep dengesi';
    const content =
      'Arz ve talep eğrilerinin kesiştiği nokta dengeyi belirler. Denge fiyatında alıcı ve satıcıların kararlaştırdığı miktarlar eşittir.';
    const lesson = lessonFromGuide(
      {
        sections: [{ heading, content, pageRange: 's. 7' }],
        overview: heading,
        keyPoints: [],
        practice: [],
        keyTerms: [],
      },
      undefined,
      'İktisat',
      true,
    );
    const [scene] = buildStudioContent(lesson, 'İktisat', 'İktisat').scenes;
    expect(scene.sentences[0]).toMatch(/\?$/);
    expect(scene.sentences.join(' ')).toContain(content);
    expect(scene.recall?.question).toContain('denge fiyatı');
    expect(motifFor(heading, scene.sentences)).toBe('market');
    expect(exampleState('market', 30)).toBe('Talep fazlası');
    expect(exampleState('market', 70)).toBe('Arz fazlası');
  });
  it('does not show an ordinary market for monetary equilibrium or invent facts for unrelated chapters', () => {
    expect(motifFor('Para arzı ve para talebi', ['Faiz dengesi'])).not.toBe('market');
    expect(guideBridge('Tanım', ['Yargı yetkisi', 'Yasama yetkisi'])).toBeUndefined();
    expect(motifFor('Doğrusal regresyon', ['Negatif eğim'])).not.toBe('fit');
    expect(motifFor('Düzgün dağılım', ['Yoğunluk fonksiyonu'])).not.toBe('density');
  });
  it('substitutes the selected value only in a supported source equation', () => {
    const line = readLine('Q = 50 − 0,5P');
    expect(exampleState('linear', 40, line)).toBe('P = 4  →  Q = 48');
    expect(readLine('Q = 40 + 2P²')).toBeUndefined();
    expect(readLine('Q = 40 + 2Q')).toBeUndefined();
    expect(readLine('Q = 40 + 2P + 3Z')).toBeUndefined();
  });
  it('uses a consistent least squares example and an actual standard normal area', () => {
    expect(residuals.reduce((a, b) => a + b, 0)).toBe(0);
    expect(residuals.reduce((a, b, i) => a + i * b, 0)).toBe(0);
    expect(normalExample(0).area).toBe(0);
    expect(normalExample(100).area).toBeCloseTo(0.931843, 5);
    expect(normalExample(60).area).toBeLessThan(normalExample(70).area);
    expect(
      guideBridge('Olasılık yoğunluğu', ['Bir aralığa düşme olasılığı', 'Eğrinin altı'])?.demo,
    ).toContain('sınır');
  });
  it('speaks notation and isolates equations and pauses after questions', () => {
    expect(lessonPhrasing('Neden?').pauseMs).toBeGreaterThan(lessonPhrasing('Örnek.').pauseMs);
    expect(lessonPhrasing('Q = 10').rate).toBeLessThan(lessonPhrasing('Talep artar.').rate);
    expect(normalizeForTurkishSpeech('P* = 12')).toContain('pe yıldız');
    expect(normalizeForTurkishSpeech('Qd = Qs')).toContain('kü alt de');
    expect(normalizeForTurkishSpeech('P(A | B)')).toContain('verildiğinde');
    const sentences = ['Bir örnek yapalım.', 'Girdi beş olsun.', 'Q = 10 + 2P', 'Sonuç nedir?', 'Yirmi.'];
    const [scene] = buildStudioContent(
      { guideVideo: true, scenes: [{ title: 'Denklem', sentences }] },
      'Denklem',
    ).scenes;
    const turns = buildSceneSpeakerTurns(scene);
    expect(turns.find((t) => t.displaySentences.includes('Sonuç nedir?'))?.sentenceIndices).toHaveLength(1);
    expect(turns.find((t) => t.displaySentences.some((s) => s.includes('=')))?.sentenceIndices).toHaveLength(
      1,
    );
  });
});
