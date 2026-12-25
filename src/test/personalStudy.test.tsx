import { generateMaterialWithOrchestration } from '@/lib/studyAiClient';
import { findBooks, personalReading } from '@/lib/studyDiscovery';
import { supabase } from '@/integrations/supabase/client';
import type { ProcessedStudyBundle, StudioGenerationSettings } from '@/types/study';
import { describe, it, vi, expect, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  analysePapers,
  coachPrompt,
  examSettings,
  historyFor,
  remember,
  quizEvidence,
  topicStats,
  previousExams,
  insightKey,
} from '@/lib/studyInsights';
import { assessProbe, scalar, checkLine, probes, tracks, type Track, trackFor } from '@/lib/studyFoundations';
import LearningStudio from '@/components/study/personal/LearningStudio';
import { followUps, oralTurns } from '@/components/study/personal/Interview';
import { routedGradeOpenEnded } from '@/lib/neural/engineRouter';
import { readStudyFiles } from '@/lib/studySourceProcessor';
import type { ExtractedSourceItem, StudyMaterial } from '@/types/study';
vi.mock('@/lib/neural/engineRouter', () => ({ routedGradeOpenEnded: vi.fn() }));
vi.mock('@/lib/studySourceProcessor', async (original) => ({
  ...(await original<typeof import('@/lib/studySourceProcessor')>()),
  readStudyFiles: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() } } }));
const exam =
  'Öğrenci 2999393\n1. Talep esnekliğini hesaplayınız.\n2. Enflasyon neden yükselir? \n3. Denge fiyatı kaçtır?\nA) 20\nB) 30\nC) 50\n4. Talep esnekliğini hesaplayınız.\nCevap anahtarı 3-B';
const src = {
  id: '1',
  kind: 'pasted',
  course: 'İktisat',
  name: 'Enflasyon',
  text: 'Enflasyon fiyatlar genel düzeyinde görülen bir artıştır. Reel gelir fiyat düzeyindeki değişime bağlı olarak değişebilir.',
  wordCount: 15,
  pagesOrSlides: 1,
  charCount: 160,
} satisfies ExtractedSourceItem;
const setup = (localOnly = false) => {
  const onExam = vi.fn();
  render(
    <MemoryRouter>
      <LearningStudio
        user="a"
        sources={[src]}
        progress={[]}
        materials={[]}
        onClose={vi.fn()}
        onExam={onExam}
        localOnly={localOnly}
      />
    </MemoryRouter>,
  );
  return onExam;
};
const go = (mode: string) =>
  fireEvent.change(screen.getByLabelText('Çalışma aracı'), { target: { value: mode } });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
  vi.clearAllMocks();
});
beforeEach(() => {
  localStorage.clear();
});
describe('Practice adapted to a past paper', () => {
  it('deduplicates, counts overlapping skills and strips raw paper data', () => {
    const a = analysePapers(exam);
    expect(a).toMatchObject({ count: 3, mc: 1, calculation: 2, reasoning: 1, duplicates: 1 });
    const config = examSettings(a, src.text);
    expect(config.quizFormat).toBe('mixed');
    expect(config.customPrompt).toContain('Enflasyon');
    expect(config.customPrompt).not.toMatch(/2999393|neden yükselir|Talep esnekliğini|Piyasa dengesi/);
  });
  it('keeps only the summary while selecting course notes', () => {
    const onDraft = vi.fn(),
      onClose = vi.fn(),
      onExam = vi.fn();
    const props = { user: 'a', progress: [], materials: [], onClose, onExam, onDraft, localOnly: true };
    const ui = render(
      <MemoryRouter>
        <LearningStudio {...props} sources={[]} />
      </MemoryRouter>,
    );
    go('papers');
    fireEvent.change(screen.getByLabelText('Geçmiş sınav metni'), { target: { value: exam } });
    click('Soru dağılımını incele');
    click('Dağılımı koru ve not seç');
    const draft = onDraft.mock.calls[0][0];
    expect(JSON.stringify(draft)).not.toMatch(/2999393|neden yükselir/);
    expect(onClose).toHaveBeenCalledOnce();
    ui.unmount();
    render(
      <MemoryRouter>
        <LearningStudio {...props} sources={[src]} draft={draft} />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText('Geçmiş sınav metni')).toHaveValue('');
    click('Bu tarzda deneme oluştur');
    expect(onExam).toHaveBeenCalledWith(draft);
  });
  it('generates a locally checked written-heavy test with no remote calls', async () => {
    const source = personalReading(findBooks('Enflasyon')[0], 'İleri analiz');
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
      summaryDepth: 'comprehensive',
      ...examSettings(analysePapers(exam), source.text),
    } as StudioGenerationSettings;
    const { content } = await generateMaterialWithOrchestration(bundle, settings);
    const qs = content.questions!;
    expect(qs.filter((q) => q.type === 'multiple_choice')).toHaveLength(1);
    expect(qs.filter((q) => q.type === 'short_answer').length).toBeGreaterThanOrEqual(2);
    expect(qs.every((q) => q.difficulty === 'hard')).toBe(true);
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });
  it('keeps a small sample honest and rejects empty prose', () => {
    expect(analysePapers('Giriş: Bu bir ders notudur.').count).toBe(0);
    expect(analysePapers('Reel ücret ne anlama gelir?').confidence).toBe('Sınırlı örnek');
    expect(() => examSettings(analysePapers(''), src.text)).toThrow();
    expect(examSettings(analysePapers('Enflasyonu tanımlayınız.'), src.text).quizFormat).toBe('open_ended');
  });
  it('preserves both papers and omits answer keys', () => {
    expect(analysePapers(exam + '\n===\n1. Faiz değişimini yorumlayınız.').count).toBe(4);
  });
  it('connects local file extraction to the quiz request', async () => {
    vi.mocked(readStudyFiles).mockResolvedValue({
      items: [{ ...src, text: exam }],
      failed: [],
      reviewFiles: [],
    });
    const onExam = setup();
    go('papers');
    fireEvent.change(screen.getByLabelText('Geçmiş sınav dosyaları'), {
      target: { files: [new File([exam], 'final.txt')] },
    });
    await waitFor(() => expect(screen.getByLabelText('Geçmiş sınav metni')).toHaveValue(exam));
    click('Soru dağılımını incele');
    click('Bu tarzda deneme oluştur');
    expect(onExam).toHaveBeenCalledWith(expect.objectContaining({ count: 3, duplicates: 1 }));
    expect(JSON.stringify(onExam.mock.calls)).not.toContain('2999393');
  });
});
describe('learning profile', () => {
  it('chooses a coaching strategy without sharing any answers or scores', () => {
    const item = {
      question: 'Enflasyon artınca reel ücret neden değişir?',
      type: 'multiple_choice' as const,
    };
    const mistake = { topic: 'Enflasyon', right: false, kind: 'oral' as const, seconds: 83, at: 100 };
    const correct = { ...mistake, right: true };
    const prompt = coachPrompt([mistake, mistake], item, false);
    expect(prompt).toContain('ön bilgiyi');
    expect(prompt).not.toMatch(/83|Enflasyon|100|oral/);
    expect(coachPrompt([correct, correct, correct], item, true)).toContain('daha zor');
    expect(coachPrompt([mistake, mistake], { ...item, question: 'Regresyon nedir?' }, false)).toContain(
      'ilk adımına',
    );
  });
  it('separates users and skips unanswered questions', () => {
    const quiz = quizEvidence(
      [
        { type: 'multiple_choice', question: 'Enflasyon örneği', correctIndex: 1 },
        { type: 'short_answer', question: 'Regresyon nedir?' },
        { type: 'multiple_choice', question: 'Geç', correctIndex: 2 },
      ],
      { 0: 1 },
      { 1: { score: 22 } },
      [12, 30],
    );
    expect(quiz).toHaveLength(2);
    remember('a', quiz);
    expect(historyFor('b')).toEqual([]);
    const stats = topicStats(historyFor('a'));
    expect(stats[0]).toMatchObject({ topic: 'Regresyon', right: 0, median: 30 });
    expect(trackFor(stats[0].topic)).toBe('slopes');
    expect(localStorage.getItem(insightKey('a'))).not.toContain('örneği');
  });
  it('does not double count old attempts as topic evidence', () => {
    const row = { material_id: 'm', score: 3, total_questions: 5, completed_at: '2026-12-01' };
    expect(
      previousExams([row], [{ id: 'm', material_type: 'quiz', title: 'Deneme' } as StudyMaterial])[0].label,
    ).toBe('Deneme');
    expect(previousExams([row], [])).toEqual([]);
    localStorage.setItem(insightKey('a'), '{');
    expect(historyFor('a')).toEqual([]);
  });
  it('routes a weak skill to an actionable diagnostic', () => {
    remember('a', [{ topic: 'Olasılık', kind: 'quiz', seconds: 14, right: false, at: 2 }]);
    setup();
    click('Temelimi kontrol et');
    expect(screen.getByLabelText('Konu')).toHaveValue('probability');
    for (const answer of ['0,26', '1/10', '27/35']) {
      fireEvent.change(screen.getByLabelText('Sayısal yanıt'), { target: { value: answer } });
      click('Kontrol et');
      click(answer === '27/35' ? 'Analizi gör' : 'Sonraki adım');
    }
    expect(screen.getByText(/Önce normalleştirme/)).toBeInTheDocument();
    expect(historyFor('a')).toHaveLength(4);
  });
});
describe('whiteboard arithmetic and three-step prerequisites', () => {
  it('supports decimals, parentheses, operator precedence and chained equalities', () => {
    expect(scalar('−(2+3)×4/2')).toBe(-10);
    expect(scalar('1 + 2 * 4')).toBe(9);
    expect(checkLine('0,1+0,2=0,3=3/10').ok).toBe(true);
    expect(checkLine('10/2=5=6')).toMatchObject({
      ok: false,
      detail: expect.stringContaining('2. eşitliği'),
    });
  });
  it.each(['abc()', '1/0', '1 2', '0.5.4', '(2+1', 'alert(3)', ''])('rejects invalid expression %s', (s) => {
    expect(scalar(s)).toBeNull();
  });
  it('distinguishes a mistake in the comparison base from an incorrect result', () => {
    setup(true);
    go('gaps');
    fireEvent.change(screen.getByLabelText('Sayısal yanıt'), { target: { value: '7,5%' } });
    click('Kontrol et');
    expect(screen.getByRole('status')).toHaveTextContent('harcama payı eşit');
    expect(screen.getByRole('status')).toHaveTextContent('100 TL');
    expect(historyFor('a')).toHaveLength(1);
    expect(assessProbe(probes('rates', 0)[0], '%10')?.right).toBe(true);
    expect(assessProbe(probes('rates', 0)[0], '1%0')).toBeNull();
    expect(assessProbe(probes('probability', 0)[2], '27/35')?.right).toBe(true);
    expect(assessProbe(probes('probability', 0)[2], '0,6')?.correction).toContain('sabit yoğunluk');
  });
  it('checks the first scenario of every track against independent numerical answers', () => {
    const expected: Record<Track, number[]> = {
      rates: [10, 27.5, 8],
      market: [6, 6, 60],
      slopes: [2, -1, -7],
      probability: [0.26, 1 / 8, 27 / 35],
      variance: [95, 192, 33],
      elasticity: [1 / 3, 110 / 190, 100 / 3],
      multiplier: [0.72, 1 / 0.46, 14],
      trade: [4, 12, 42],
    };
    for (const name of Object.keys(tracks) as Track[])
      probes(name, 0).forEach((q, i) => {
        expect(q.answer, name + ' ' + q.skill).toBeCloseTo(expected[name][i]);
      });
  });
  it('keeps generated probes finite and answerable', () => {
    for (const name of Object.keys(tracks) as Track[])
      for (let i = 0; i < 5; i++) {
        const run = probes(name, i);
        expect(run).toHaveLength(3);
        expect(run.every((p) => Number.isFinite(p.answer))).toBe(true);
        for (const q of run) {
          expect(assessProbe(q, q.answer.toFixed(3))?.right, q.skill).toBe(true);
          expect(assessProbe(q, q.trap.toFixed(3)), q.skill).toEqual({
            right: false,
            correction: q.correction,
          });
        }
        expect(trackFor(tracks[name])).toBe(name);
      }
    expect(probes('rates', 0)[2].answer).toBeCloseTo(8);
    expect(probes('market', 1)[2].answer).toBe(135);
  });
});
describe('oral exam', () => {
  it('anchors a sequence in the selected source', () => {
    const turns = oralTurns(src.name, src.text);
    expect(turns.length).toBeGreaterThanOrEqual(3);
    expect(turns[2].prompt).toMatch(/endeks/);
    expect(oralTurns('Dosya', '')).toEqual([]);
  });
  it('asks for a changed assumption after success, retries one missed concept at most once', () => {
    const base = oralTurns(src.name, src.text);
    const hard = followUps(base, [true]);
    expect(hard[1].prompt).toContain('varsayımı');
    const assisted = followUps(base, [false, false]);
    expect(assisted[1].retry).toBe(true);
    expect(assisted[1].prompt).toContain(base[0].prompt);
    expect(assisted[2]).toEqual(base[1]);
    expect(assisted.length).toBe(base.length + 1);
  });
  it('offers self-assessment in local mode and never submits the response', () => {
    setup(true);
    go('oral');
    fireEvent.change(screen.getByLabelText('Sözlü yanıtın'), { target: { value: 'Öğrenci yanıtı' } });
    click('Kendim değerlendireyim');
    click('Eksiklerim var');
    click('İpucuyla devam et');
    expect(screen.getByText(/İpucu ·/)).toBeInTheDocument();
    expect(routedGradeOpenEnded).not.toHaveBeenCalled();
    expect(JSON.stringify(historyFor('a'))).not.toContain('Öğrenci yanıtı');
  });
  it('requires an explicit request to grade and displays the returned feedback', async () => {
    vi.mocked(routedGradeOpenEnded).mockResolvedValue({
      score: 88,
      feedback: 'İyi gerekçe.',
      strengths: [],
      missingConcepts: [],
      verdict: 'Başarılı',
      improvedAnswer: '',
    });
    setup();
    go('oral');
    fireEvent.change(screen.getByLabelText('Sözlü yanıtın'), { target: { value: 'Genel fiyat artışı.' } });
    expect(routedGradeOpenEnded).not.toHaveBeenCalled();
    click('AI ile değerlendir');
    expect(await screen.findByText('İyi gerekçe.')).toBeVisible();
    expect(historyFor('a')[0].right).toBe(true);
  });
});
