import { generateMaterialWithOrchestration } from '@/lib/studyAiClient';
import { describe, it, beforeEach, afterEach, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  asQuiz,
  caseQuestions,
  pairedQuestions,
  requiresReasoning,
  examCandidates,
} from '@/lib/appliedPractice';
import { practiceQuestions } from '@/lib/studyGuide';
import { buildRecallCards, presentCard } from '@/lib/studyRehearsal';
import { askFocusedCoach, questionFocus, type CoachMaterial } from '@/lib/studyCoachFocus';
import { findBooks, personalReading, searchReadings } from '@/lib/studyDiscovery';
import { ExternalStudy } from '@/components/study/neural/ExternalStudy';
import { StepHints } from '@/components/study/StepHints';
import { routedAskCoach } from '@/lib/neural/engineRouter';
import { parseStudyRequest, withStudyRequest } from '@/lib/studyRequest';
import type { ProcessedStudyBundle, StudioGenerationSettings } from '@/types/study';

vi.mock('@/lib/neural/engineRouter', () => ({ routedAskCoach: vi.fn() }));
const coach = vi.mocked(routedAskCoach);
const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
const text = 'Enflasyon fiyatlar genel düzeyinin süreklilik gösteren artışıdır.';
const topic = { id: '1', title: 'Ekonomi', evidence: [text], ref: 'Bölüm', evidenceRefs: ['s. 5'] };
const q = asQuiz(caseQuestions([topic])[0], topic.title);
const material: CoachMaterial = {
  id: 'test',
  material_type: 'quiz',
  title: 'Test',
  content: { questions: [q] },
  course: null,
};
const ask = (signal = new AbortController().signal) =>
  askFocusedCoach(
    material,
    questionFocus(q, false),
    [{ role: 'user', content: 'Nasıl başlayayım?' }],
    'tutor',
    vi.fn(),
    signal,
  );
beforeEach(() => {
  coach.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Deep study', () => {
  it.each(['Enflasyon', 'regresyon', 'arz', 'esneklik', 'çarpan'])(
    'builds a local advanced quiz for %s without repeating the solved example',
    async (title) => {
      const source = personalReading(findBooks(title)[0], 'İleri analiz');
      const bundle = {
        title: source.name,
        sourceFingerprint: source.id,
        combinedText: source.text,
        sources: [source],
        course: 'İktisat',
        sourceIds: [source.id],
        isMultiCourse: false,
        images: [],
        totalWords: source.wordCount,
        totalChars: source.charCount,
        totalPagesOrSlides: 1,
        outlinePreview: [],
        extractionWarnings: [],
      } as ProcessedStudyBundle;
      const settings = {
        guide: { localOnly: true, formats: [] },
        materialType: 'quiz',
        difficulty: 'hard',
        questionCount: 6,
        quizFormat: 'multiple_choice',
        customPrompt: '',
        examFocus: '',
        summaryDepth: 'comprehensive',
      } as StudioGenerationSettings;
      const { content } = await generateMaterialWithOrchestration(bundle, settings);
      const questions = content.questions!;
      expect(questions.length).toBeGreaterThanOrEqual(2);
      for (const item of questions) {
        expect(item.hints).toHaveLength(2);
        expect(item.options).toHaveLength(4);
        expect(source.text).not.toContain(item.question);
      }
      expect(content.extractionNotices?.join(' ')).toContain('soruluk hedef');
      expect(invoke).not.toHaveBeenCalled();
    },
  );
  it('uses evidence, never the filename, and keeps real page anchors for independent cases', () => {
    expect(
      caseQuestions([
        {
          ...topic,
          title: 'Enflasyon',
          evidence: ['Hücre zarındaki taşıyıcı proteinler belirli maddeleri seçer.'],
        },
      ]),
    ).toEqual([]);
    const qs = practiceQuestions([topic], ['test'], 6, 'hard');
    expect(qs).toHaveLength(3);
    expect(qs.every((x) => x.application && x.evidence === text && x.ref === 's. 5')).toBe(true);
    const cards = buildRecallCards({ overview: '', keyPoints: [], sections: [], practice: qs });
    expect(cards).toHaveLength(3);
    expect(presentCard(cards[0], true)).toMatchObject({ format: 'written', options: undefined });
    expect(practiceQuestions([topic], ['gap'], 4, 'hard').every((x) => x.format === 'gap')).toBe(true);
    expect(practiceQuestions([topic], ['test'], 4, 'easy').every((x) => !x.application)).toBe(true);
  });
  it('provides four unique options and a worked solution for every case', () => {
    const evidence = [
      'Enflasyon',
      'Fiyat esnekliği',
      'Arz ve talep',
      'Regresyon',
      'Harcama çarpanı',
      'Fırsat maliyeti',
    ].map((s) => s + ' bu bölümde incelenen ana kavramdır.');
    const all = caseQuestions([{ ...topic, evidence }]);
    expect(all.length).toBe(12);
    for (const item of all) {
      const quiz = asQuiz(item, 'Test');
      expect(new Set(quiz.options).size).toBe(4);
      expect(quiz.options![quiz.correctIndex!]).toBe(item.answer);
      expect(quiz.hints).toHaveLength(2);
      expect(quiz.explanation!.length).toBeGreaterThan(60);
    }
    expect(new Set(all.map((item) => item.options!.indexOf(item.answer))).size).toBeGreaterThan(2);
    expect(all[0].answer).toContain('reel ücret %10');
  });
  it('filters trivial, duplicate and malformed saved items before simulation', () => {
    const quiz = asQuiz(caseQuestions([topic])[0], topic.title);
    const easy = [
      'Elimizdeki verileri dikkatlice değerlendirdiğimiz bu senaryoda varsayımlar altında 2 + 2 işleminin sonucu kaçtır?',
      '2026 yılında bir firma 5 TL satış fiyatını 8 TL yaptı. Bu değişim tutarı kaç TL olmuştur?',
      'Öğrendiğiniz konuları dikkate aldığınızda tüketici fiyat endeksi kavramının tanımı nedir?',
    ];
    const pool = [
      ...easy.map((question) => ({ ...quiz, question })),
      { ...quiz, correctIndex: 8 },
      { ...quiz, options: ['a', 'a', 'b', 'c'] },
      quiz,
      { ...quiz, question: '  ' + quiz.question + '  ' },
    ];
    expect(examCandidates(pool)).toEqual([quiz]);
    expect(pool).toHaveLength(7);
    expect(
      requiresReasoning(
        'Para arzı sabitken artan para talebi faiz oranını nasıl değiştirir? Hangi varsayım bu sonucu geçersiz kılar?',
        'Dengeyi sağlamak için faiz artar. Merkez bankası para arzını da artırırsa sonuç değişebilir.',
      ),
    ).toBe(true);
  });
  it('admits the worked cases including density, conditional probability and variance', () => {
    const evidence = [
      'Enflasyon',
      'Fiyat esnekliği',
      'Arz ve talep',
      'Regresyon',
      'Harcama çarpanı',
      'Fırsat maliyeti',
      'Koşullu olasılık',
      'Yoğunluk fonksiyonu',
      'Örneklem varyansı',
    ].map((s) => s + ' bu bölümde incelenen ana kavramdır.');
    const all = caseQuestions([{ ...topic, evidence }]).map((q) => asQuiz(q, 'Test'));
    expect(all).toHaveLength(18);
    const accepted = examCandidates(all);
    expect(all.filter((q) => !accepted.includes(q)).map((q) => q.question)).toEqual([]);
    expect(accepted.find((q) => q.question.includes('Uçuş süresi'))?.options).toContain('7/12 ve 1/2');
  });
  it('keeps claims and citations in the same section across disciplines', () => {
    const biology = {
      ...topic,
      evidence: [
        'Difüzyon, taneciklerin yoğunluk farkıyla yayılmasıdır.',
        'Osmoz, suyun yarı geçirgen zardan net geçişidir.',
        'Endositoz, büyük moleküllerin keseciklerle hücreye alınmasıdır.',
      ],
    };
    expect(pairedQuestions([biology])[0].answer).toEqual('Difüzyon / Osmoz');
    expect(
      practiceQuestions([biology], ['test', 'written'], 4, 'hard')
        .map((item) => item.format)
        .sort(),
    ).toEqual(['test', 'written']);
    expect(requiresReasoning('2+2 işleminin sonucu nedir?', text)).toBe(false);
    expect(requiresReasoning(q.question, q.explanation!)).toBe(true);
  });
  it('keeps the selected level unless the student explicitly changes it', () => {
    const settings = { difficulty: 'hard' } as StudioGenerationSettings;
    expect(
      withStudyRequest(
        settings,
        parseStudyRequest('Kapsamlı ders notu ve 6 soru hazırla. Test ve açık uçlu soruları birleştir.'),
      ),
    ).toMatchObject({ difficulty: 'hard', questionCount: 6, guide: { formats: ['test', 'written'] } });
    expect(withStudyRequest(settings, parseStudyRequest('4 kolay test sorusu hazırla.')).difficulty).toBe(
      'easy',
    );
  });
  it('reveals hints one at a time', () => {
    render(<StepHints hints={q.hints} />);
    expect(screen.queryByText(q.hints![1], { exact: false })).toBeNull();
    fireEvent.click(screen.getByText('İlk ipucunu göster'));
    expect(screen.getByText(q.hints![0], { exact: false })).toBeVisible();
    fireEvent.click(screen.getByText('Bir ipucu daha'));
    expect(screen.getByText(q.hints![1], { exact: false })).toBeVisible();
  });
  it('only sends the active stem and options until feedback is available', async () => {
    coach.mockResolvedValue({ reply: 'Bir oran düşün.', engineUsed: 'cloud', model: 'test' });
    await expect(ask()).resolves.toMatchObject({ content: 'Bir oran düşün.' });
    const payload = coach.mock.calls[0][0];
    expect(payload.course).toBeUndefined();
    expect(payload.coachMode).toBe('socratic');
    expect(JSON.stringify(payload.materialContent)).not.toContain('correctIndex');
    expect(JSON.stringify(payload.materialContent)).not.toContain(q.explanation);
    expect(questionFocus(q, true, 0).explanation).toContain(q.explanation);
  });
  it('falls back visibly on timeout and ignores cancelled requests', async () => {
    vi.useFakeTimers();
    coach.mockImplementation(() => new Promise(() => {}));
    const pending = ask();
    await vi.advanceTimersByTimeAsync(35001);
    await expect(pending).resolves.toMatchObject({
      content: q.hints![0],
      meta: expect.stringContaining('Yerel'),
    });
    await expect(ask(AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' });
  });
  it('does not send anything for a local note or share it to the catalog', async () => {
    const send = vi.fn(),
      add = vi.fn();
    vi.stubGlobal('fetch', send);
    render(<ExternalStudy busy={false} onImport={add} />);
    fireEvent.click(screen.getByText('Dış kaynaktan kişisel not oluştur'));
    fireEvent.change(screen.getByLabelText('Ders konusu'), { target: { value: 'Enflasyon' } });
    expect(screen.queryByLabelText('Kaynak seç')).toBeNull();
    expect(document.body.textContent).not.toMatch(/OpenStax|Vikipedi|Wikipedia/i);
    fireEvent.click(await screen.findByText('İncele ve seç'));
    await act(async () => {
      fireEvent.click(screen.getByText('Kişisel notumu oluştur'));
    });
    expect(send).not.toHaveBeenCalled();
    const item = add.mock.calls[0][0][0];
    expect(item.kind).toBe('pasted');
    expect(item.text).toContain('https://openstax.org/');
    expect(item.text).toContain('Çözüm');
    expect(personalReading(findBooks('enflasyon')[0], 'Kavrama').text).not.toContain('Çözüm');
  });
  it('searches a fixed host only on explicit submission and attributes the selected article', async () => {
    const send = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        query: {
          pages: [
            { pageid: 4, title: 'Fiyat', extract: text.repeat(4) },
            { pageid: -1, extract: 'fake' },
          ],
        },
      }),
    });
    const add = vi.fn();
    vi.stubGlobal('fetch', send);
    render(<ExternalStudy busy={false} onImport={add} />);
    fireEvent.click(screen.getByText('Dış kaynaktan kişisel not oluştur'));
    fireEvent.change(screen.getByLabelText('Ders konusu'), { target: { value: 'faiz & para' } });
    expect(send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('İnternette ara'));
    fireEvent.click(await screen.findByText('İncele ve seç'));
    expect(document.body.textContent).not.toMatch(/OpenStax|Vikipedi|Wikipedia/i);
    expect(send).toHaveBeenCalledTimes(1);
    const details = screen.getByText('Kaynak bilgisi');
    expect(details.closest('details')).not.toHaveAttribute('open');
    fireEvent.click(details);
    expect(screen.getByRole('link', { name: 'Özgün metni aç' })).toHaveAttribute(
      'href',
      'https://tr.wikipedia.org/?curid=4',
    );
    expect(screen.getByRole('link', { name: 'Katkıda bulunanlar' })).toHaveAttribute(
      'href',
      expect.stringContaining('action=history'),
    );
    expect(new URL(send.mock.calls[0][0]).searchParams.get('gsrsearch')).toEqual('faiz & para');
    expect(send.mock.calls[0][1]).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
    expect(add).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByText('Kişisel notumu oluştur'));
    });
    const item = add.mock.calls[0][0][0];
    expect(item.text).toContain('https://tr.wikipedia.org/?curid=4');
    expect(item.text).toContain('CC BY-SA');
    expect(item.text).toContain('action=history');
    expect(item.text).not.toMatch(/Vikipedi katkıda|Wikipedia katkıda/);
  });
  it('tries English automatically only when no usable Turkish results match', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ query: { pages: [] } }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ query: { pages: [{ pageid: 8, title: 'Scarcity', extract: text.repeat(5) }] } }),
      });
    vi.stubGlobal('fetch', send);
    render(<ExternalStudy busy={false} onImport={vi.fn()} />);
    fireEvent.click(screen.getByText('Dış kaynaktan kişisel not oluştur'));
    fireEvent.change(screen.getByLabelText('Ders konusu'), { target: { value: 'scarcity' } });
    fireEvent.click(screen.getByText('İnternette ara'));
    expect(await screen.findByText('Scarcity')).toBeVisible();
    expect(send.mock.calls.map(([url]) => new URL(url).hostname)).toEqual([
      'tr.wikipedia.org',
      'en.wikipedia.org',
    ]);
    expect(document.body.textContent).not.toMatch(/OpenStax|Vikipedi|Wikipedia/i);
    fireEvent.click(screen.getByText('İncele ve seç'));
    fireEvent.click(screen.getByText('← Sonuçlara dön'));
    expect(screen.getByText('İncele ve seç')).toBeVisible();
  });
  it('keeps local results and drops stale web results when the topic changes', async () => {
    let release: (result: unknown) => void;
    const send = vi.fn(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    vi.stubGlobal('fetch', send);
    render(<ExternalStudy busy={false} onImport={vi.fn()} />);
    fireEvent.click(screen.getByText('Dış kaynaktan kişisel not oluştur'));
    const input = screen.getByLabelText('Ders konusu');
    fireEvent.change(input, { target: { value: 'kıtlık' } });
    fireEvent.click(screen.getByText('İnternette ara'));
    fireEvent.change(input, { target: { value: 'regresyon' } });
    await act(async () => {
      release({ ok: true, json: async () => ({ query: { pages: [] } }) });
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Doğrusal regresyon ve artıklar')).toBeVisible();
    expect(screen.queryByText(/yeterli açıklama|tamamlanamadı|uygun sonuç bulunamadı/i)).toBeNull();
  });
  it('does not fabricate notes on an empty search or a failed connection', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    expect(findBooks('bilinmeyen konu')).toEqual([]);
    await expect(searchReadings('bilinmeyen konu', 'en', new AbortController().signal)).rejects.toThrow();
  });
});
