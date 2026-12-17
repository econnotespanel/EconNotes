import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StudyRehearsal } from '@/components/study/neural/StudyRehearsal';
import { StudyStart } from '@/components/study/neural/StudyStart';
import {
  buildRecallCards, dueQueue, excerptFor, gradeRecall, loadSession, presentCard, relatedPassage,
  sessionKey, startSession, submitGrade, type RecallCard,
} from '@/lib/studyRehearsal';
import { isCreationRequest, parseStudyRequest } from '@/lib/studyRequest';
import type { StudyContentPayload, StudyMaterial, SummaryContent } from '@/types/study';

const card: RecallCard = {
  format: 'test', prompt: '_____ harcamaları kullanılabilir gelire bağlıdır.', options: ['tüketim', 'yatırım'],
  answer: 'Tüketim', evidence: 'Tüketim harcamaları kullanılabilir gelire bağlıdır.', ref: 'Makro · 1', topic: 'Gelir',
};
const other = 'Yatırım harcamaları faiz oranıyla ilişkilidir.';
const summary: SummaryContent = {
  overview: '', keyPoints: [], practice: [card],
  sections: [{ heading: 'Gelir', content: card.evidence + ' ' + other, pageRange: card.ref }],
};
const material: StudyMaterial = {
  id: 'lesson', user_id: 'author', material_type: 'summary', title: 'Makro İktisat',
  source_type: 'own', source_note_id: null, course: null, content: summary, created_at: '', model: null,
};
const button = (name: string) => screen.getByRole('button', { name });
const day = 86400000;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('Kaynağa bağlı prova', () => {
  it('understands natural requests, preserves explicit choices and leaves explanation requests in chat', () => {
    expect(isCreationRequest('Beni sına')).toBe(true);
    expect(isCreationRequest('Akıllı Prova nedir?')).toBe(false);
    expect(parseStudyRequest('Beni sınava hazırla')).toMatchObject({ outputs: ['questions'], questionCount: 6 });
    expect(parseStudyRequest('Akıllı Prova için 4 klasik soru ve kısa bir video özeti hazırla.'))
      .toMatchObject({ outputs: ['questions', 'video'], formats: ['written'], questionCount: 4, videoDepth: 'short' });
    expect(parseStudyRequest('Sınav provası, soru istemiyorum, özet çıkar').outputs).toEqual(['summary']);
  });

  it('rejects corrupt passages and invalid options and keeps only one prompt per passage', () => {
    const practice = [card, { ...card, format: 'written' as const }, { ...card, evidence: '���' },
      { ...card, evidence: other, options: ['a', 'b'] }, { ...card, evidence: undefined }];
    const cards = buildRecallCards({ ...summary, practice });
    expect(cards).toHaveLength(1);
    expect(cards[0].context).toContain(other);
    expect(buildRecallCards({ ...summary, practice: [{ ...card, ref: 'Başka metin' }] })[0].context).toBeUndefined();
    expect(relatedPassage(summary, 'yatırım', card.evidence)).toEqual({ text: other, ref: card.ref });
    expect(relatedPassage(summary, 'yatır', card.evidence)).toBeUndefined();
    expect(relatedPassage(summary, 'tüketim', card.evidence)).toBeUndefined();
  });

  it('creates a local fallback from notes including formulas without inventing missing material', () => {
    const source = { ...summary, practice: [] };
    const fallback = buildRecallCards(source);
    expect(fallback.length).toBeGreaterThan(0);
    expect(fallback.every(c => summary.sections[0].content.includes(c.evidence))).toBe(true);
    expect(buildRecallCards({ ...source, sections: [{ heading: 'Tüketim', content: 'C = 80 + 0,75Y' }] })[0])
      .toMatchObject({ format: 'written', answer: '80 + 0,75Y' });
    expect(buildRecallCards({ ...source, sections: [] })).toEqual([]);
  });

  it('grades Turkish answers, hides options on retry and asks for justification on true/false retries', () => {
    expect(gradeRecall(card, 'TÜKETİM.', true)).toBe('known');
    expect(gradeRecall(card, ' tüketim ', false)).toBe('guess');
    expect(gradeRecall(card, 'yatırım', true)).toBe('surprise');
    expect(gradeRecall(card, 'yatırım', false)).toBe('miss');
    expect(gradeRecall(card, ' ', false)).toBe('pass');
    expect(presentCard(card, true)).toMatchObject({ format: 'gap', options: undefined });
    const binary = { ...card, format: 'boolean' as const, answer: 'Yanlış. ' + card.evidence };
    expect(gradeRecall(binary, 'Yanlış', true)).toBe('known');
    expect(presentCard(binary, true).format).toBe('written');
  });

  it('requires a verbatim scene match including split captions and retains local narration settings', () => {
    const scene = { ref: card.ref, sentences: ['Giriş.', 'Tüketim harcamaları', 'kullanılabilir gelire bağlıdır.', other],
      labels: ['Giriş', 'Tanım', 'Açıklama', 'İlişki'] };
    const video: StudyContentPayload = { guideVideo: true, guideLocal: true, guideVoice: 'warm', guidePace: 'calm', scenes: [scene] };
    const clip = excerptFor(card, video);
    expect(clip).toMatchObject({ guideLocal: true, guideVoice: 'warm', guidePace: 'calm',
      scenes: [{ sentences: scene.sentences.slice(1, 3), labels: ['Tanım', 'Açıklama'] }] });
    expect(excerptFor({ ...card, ref: 'Makro · 2' }, video)).toBeUndefined();
    expect(excerptFor({ ...card, evidence: 'Tüketim harcamaları kullanılabilir' }, video)).toBeUndefined();
    expect(excerptFor(card, { ...video, guideVideo: false })).toBeUndefined();
    expect(scene.sentences).toHaveLength(4);
  });

  it('prioritizes confident errors, bounds each round and distinguishes next-day from later reviews', () => {
    const fresh = startSession([card, card, card, card]);
    expect(submitGrade(fresh, 'guess', 0).queue).toEqual([1, 2, 0, 3]);
    const first = submitGrade(fresh, 'surprise', 0);
    expect(first.queue).toEqual([1, 0, 2, 3]);
    const second = submitGrade(first, 'known', 0);
    const recovered = submitGrade(second, 'known', 0);
    const end = (['miss', 'surprise', 'miss', 'surprise'] as const)
      .reduce((state, grade) => submitGrade(state, grade, 0), recovered);
    expect(end.queue).toEqual([]);
    expect(end.results[0]).toMatchObject({ tries: 2, first: 'surprise', last: 'known', due: day });
    expect(dueQueue(end, 0)).toEqual([3, 2]);
    expect(dueQueue(end, day)).toEqual([3, 2, 0]);
    expect(dueQueue(end, 3 * day)).toEqual([3, 2, 0, 1]);
    expect(submitGrade(end, 'pass', 10)).toBe(end);
    expect(fresh.queue).toEqual([0, 1, 2, 3]);
  });

  it('rejects damaged storage, isolates accounts and changes key when the source changes', () => {
    const key = sessionKey('student', 'lesson', [card]);
    expect(key).not.toBe(sessionKey('other', 'lesson', [card]));
    expect(key).not.toBe(sessionKey('student', 'lesson', [{ ...card, evidence: other }]));
    for (const raw of ['[', '{"queue":[4],"results":{}}', '{"queue":[],"results":{}}', '{"queue":[0,0],"results":{}}',
      '{"queue":[],"results":{"0":{"first":"bad","last":"known","tries":1,"due":1}}}']) {
      localStorage.setItem(key, raw);
      expect(loadSession(key, [card])).toEqual(startSession([card]));
    }
  });

  it('resumes without answer leakage and completes an unaided retry with note and alternative context', () => {
    const ui = <StudyRehearsal material={material} summary={summary} viewer="viewer"/>;
    const view = render(ui);
    fireEvent.click(button('Provayı başlat'));
    const modal = within(screen.getByRole('dialog'));
    expect(modal.queryByText(card.evidence)).toBeNull();
    expect(button('Eminim')).toBeDisabled();
    fireEvent.click(modal.getByText('yatırım'));
    fireEvent.click(button('Eminim'));
    expect(modal.getByText('Emindin ama yanıt farklı')).toBeVisible();
    expect(modal.getByText(/notta nerede geçiyor/)).toBeVisible();
    expect(modal.queryByRole('button', { name: 'Bu kısmı izle' })).toBeNull();
    view.unmount();
    render(ui);
    fireEvent.click(button('Provaya devam et'));
    expect(screen.queryByRole('group', { name: 'Cevap seçenekleri' })).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'Cevabın' }), { target: { value: 'TÜKETİM' } });
    fireEvent.click(button('Eminim'));
    fireEvent.click(button('Sonucumu gör'));
    expect(screen.getByText('Tekrar planın')).toBeVisible();
    const stored = localStorage.getItem(sessionKey('viewer', 'lesson', [card]));
    expect(stored).toContain('"tries":2');
    expect(stored).not.toMatch(/yatırım|TÜKETİM|harcamaları/);
  });

  it('lets students assess written answers and continue without storage permission', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    render(<StudyRehearsal material={material} summary={{ ...summary, practice: [
      { ...card, format: 'written', options: undefined, prompt: 'Gelir ile tüketim ilişkisini açıkla.' },
    ] }}/>);
    fireEvent.click(button('Provayı başlat'));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Kendi açıklamam.' } });
    fireEvent.click(button('Notumla karşılaştır'));
    expect(screen.getByText(card.evidence, { selector: 'blockquote' })).toBeVisible();
    fireEvent.click(button('Eksiklerim var'));
    expect(screen.getByText(/Tarayıcı kayda izin vermedi/)).toBeVisible();
    expect(button('Sonraki kart')).toBeVisible();
  });

  it('accepts a dropped note, resets invalid selections and waits for a valid file', async () => {
    const onImport = vi.fn();
    render(<StudyStart entry="choose" sources={[]} onImport={onImport} openSource={vi.fn()} busy={false}>{null}</StudyStart>);
    const target = screen.getByRole('button', { name: /Dosya yükle/ });
    fireEvent.drop(target, { dataTransfer: { files: [new File(['bad'], 'belge.zip')] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('dosya türünü');
    expect(onImport).not.toHaveBeenCalled();
    fireEvent.drop(target, { dataTransfer: { files: [new File([card.evidence], 'ders.txt', { type: 'text/plain' })] } });
    await waitFor(() => expect(onImport).toHaveBeenCalledTimes(1));
    expect(onImport.mock.calls[0][0][0].text).toContain(card.evidence);
  });
});
