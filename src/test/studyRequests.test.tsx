import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { PracticeList } from '@/components/study/neural/GuideControls';
import { NotebookTutorChat } from '@/components/study/neural/NotebookTutorChat';
import { selectVoicesForSpeakers, WARM_NARRATOR, type VoiceOption } from '@/components/study/video/speechEngine';
import { buildStudioContent } from '@/components/study/video/sceneModel';
import { buildGuideTopics, practiceQuestions, supportedSentence } from '@/lib/studyGuide';
import { parseStudyRequest, withStudyRequest, isCreationRequest } from '@/lib/studyRequest';
import { buildCanonicalSourceAnalysis, buildBundleFromCanonicalAnalysis } from '@/lib/studySourceAnalysis';
import { analyzeDocumentForSummary } from '@/lib/studyDocumentAnalyzer';
import { composeStudyGuide } from '@/lib/composeStudyGuide';
import type { ExtractedSourceItem, StudioGenerationSettings } from '@/types/study';

const text = [
  '--- Sayfa 1 ---', '1. Tüketim fonksiyonu',
  'Tüketim harcamaları kullanılabilir gelire bağlıdır. Otonom tüketim gelirden bağımsızdır.',
  'C = 80 + 0,75Y. Harcanmayan gelir tasarrufa ayrılır. Örneğin gelir artışı tüketimi etkiler.',
  '--- Sayfa 2 ---', '2. Para arzı', 'Merkez bankasının kararları para arzını etkiler.',
].join('\n');
const note: ExtractedSourceItem = { name: 'Makro', kind: 'file', id: 'src1', course: 'Makro İktisat',
  courseConfirmedByUser: true, text, pagesOrSlides: 2, wordCount: text.split(/\s+/).length, charCount: text.length };
const analysis = buildCanonicalSourceAnalysis({ sources: [note] });
const bundle = buildBundleFromCanonicalAnalysis(analysis, 'Makro');
const instruction = 'Sadece tüketim fonksiyonunu ayrıntılı anlat, özet, 3 test sorusu ve kısa bir video hazırla.';
const request = parseStudyRequest(instruction);
const base: StudioGenerationSettings = {
  materialType: 'summary', guide: { formats: [], localOnly: false }, summaryDepth: 'standard', deepResearch: true,
  pedagogicalStyle: 'balanced', questionCount: 10, cardCount: 10, difficulty: 'mixed', quizFormat: 'mixed',
  examFocus: '', customPrompt: '',
};
const settings = withStudyRequest(base, request);
const plan = analyzeDocumentForSummary(bundle, settings);

beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });

describe('Ders notuyla çalışma isteği', () => {
  it('separates a full request from a chat question', () => {
    expect(request.outputs).toEqual(['notes', 'summary', 'questions', 'video']);
    expect(request.focus).toBe('tüketim fonksiyonunu');
    expect(request.depth).toBe('comprehensive');
    expect(request.videoDepth).toBe('short');
    expect(request.questionCount).toBe(3);
    expect(settings.deepResearch).toBe(false);
    expect(isCreationRequest(instruction)).toBe(true);
    expect(isCreationRequest('Kısa özet')).toBe(true);
    expect(isCreationRequest('Bu notu özetler misin?')).toBe(true);
    expect(isCreationRequest('Özet nedir?')).toBe(false);
    expect(isCreationRequest('Bu soruyu çözebilir misin?')).toBe(false);
    expect(parseStudyRequest('Kısa bir video özeti hazırla').outputs).toEqual(['video']);
    expect(parseStudyRequest('20 adet klasik soru hazırla').formats).toEqual(['written']);
  });

  it('uses only matching pages, rejects a reversed claim, and fails closed for missing topics', () => {
    const { topics } = buildGuideTopics([note], 'comprehensive', false, request);
    expect(topics).toHaveLength(1);
    expect(topics[0].ref).toContain('Sayfa 1');
    expect(supportedSentence('Gelirden bağımsızdır tüketim harcamaları.', topics[0])).toBe(false);
    expect(() => buildGuideTopics([note], 'standard', false, { ...request, focus: 'Sıvı basıncı' })).toThrow('bulunamadı');
  });

  it('accepts references from the model, never its unsupported text, and persists a playable pack', async () => {
    const analyze = vi.fn().mockResolvedValue({ sourceMode: 'ai', model: 'test', content: {
      sections: [{ heading: 'Tüketim fonksiyonu', content: 'Mars ekonomisinde C = 888Y.', takeaways: ['K2', 'K80'] }] } });
    const result = await composeStudyGuide({ bundle, settings, jobId: 'j1' }, plan, analyze);
    expect(analyze.mock.calls[0][0].noteContext).not.toContain('Merkez bankası');
    expect(result.sourceMode).toBe('ai');
    expect(result.content.overview).toContain('Otonom tüketim gelirden bağımsızdır.');
    expect(result.content.sections[0].content).toContain('C = 80 + 0,75Y');
    expect(JSON.stringify(result.content)).not.toContain('888Y');
    expect(result.content.practice).toHaveLength(3);
    const lesson = JSON.parse(JSON.stringify(result.content.studyPack?.video));
    expect(lesson.guideVoice).toBe('warm');
    const studio = buildStudioContent(lesson, 'Makro');
    expect(studio.scenes).toHaveLength(1);
    expect(studio.scenes[0].sourceLabel).toContain('Sayfa 1');
    expect(studio.scenes[0].sentences.length).toBeLessThanOrEqual(2);
    expect(studio.scenes[0].narration).not.toContain('para arzı');
    expect(studio.scenes[0].diagram.nodes.some(n => n.label === 'Bağıntı')).toBe(true);
  });

  it('supports signals without throwIfAborted and stops before requesting work when cancelled', async () => {
    const analyze = vi.fn().mockResolvedValue(null);
    const signal = { aborted: false } as AbortSignal;
    await composeStudyGuide({ bundle, settings, jobId: 'older', signal }, plan, analyze);
    expect(analyze).toHaveBeenCalledOnce();
    const stopped = { aborted: true } as AbortSignal;
    await expect(composeStudyGuide({ bundle, settings, jobId: 'cancel', signal: stopped }, plan, analyze))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(analyze).toHaveBeenCalledOnce();
  });

  it('does not call an AI endpoint in local mode and explains question shortages', async () => {
    const local = withStudyRequest({ ...base, guide: { formats: [], localOnly: true } }, { ...request, questionCount: 50 });
    const analyze = vi.fn();
    const result = await composeStudyGuide({ bundle, settings: local, jobId: 'local' }, plan, analyze);
    expect(analyze).not.toHaveBeenCalled();
    expect(result.content.studyPack?.video?.guideLocal).toBe(true);
    expect(result.content.extractionNotices?.join(' ')).toContain('50 ayrı soru');
    const many = Array.from({ length: 32 }, (_, i) => 'Dönem ' + i + ' için tüketim ve gelir değerleri aynı tabloda gösterilmiştir.');
    const qs = practiceQuestions([{ id: 'a', title: 'Gelir', ref: 's1', evidence: many }], ['gap'], 25);
    expect(new Set(qs.map(q => q.prompt)).size).toBe(25);
  });

  it('reads past the old preview limit, restores the scroll position and retains the draft', () => {
    const longNote = { ...note, text: text.repeat(110) + 'Belgenin son cümlesi.' };
    render(<NotebookTutorChat guided notebookTitle="Makro" notebookEmoji="" activeSources={[longNote]}
      activeMaterials={[]} canonicalAnalysis={analysis} messages={[]} coachMode="tutor"
      onCoachModeChange={vi.fn()} busy={false} streamingText="" onSendMessage={vi.fn()} onPinMessage={vi.fn()}
      onClearChat={vi.fn()} onOpenAddSource={vi.fn()} onStudyRequest={vi.fn()}/>);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Gelir nedir?' } });
    const read = screen.getByRole('button', { name: 'Notu oku' });
    fireEvent.click(read);
    const article = screen.getByRole('article', { name: 'Not metni' });
    expect(article.textContent).toBe(longNote.text);
    expect(screen.queryByRole('textbox')).toBeNull();
    const scroll = article.closest('.overflow-y-auto')!;
    fireEvent.scroll(scroll, { target: { scrollTop: 1370 } });
    fireEvent.click(screen.getByRole('button', { name: 'Yazıyı büyüt' }));
    expect(article).toHaveClass('text-xl');
    fireEvent.click(screen.getByRole('button', { name: 'Sohbet' }));
    expect(screen.getByRole('textbox')).toHaveValue('Gelir nedir?');
    fireEvent.click(read);
    expect(scroll.scrollTop).toBe(1370);
  });

  it('prevents generation without notes, supports chip overrides and retains chat mode', () => {
    const create = vi.fn(), send = vi.fn(), upload = vi.fn();
    const view = (sources: ExtractedSourceItem[]) => <NotebookTutorChat notebookTitle="Makro" notebookEmoji=""
      activeSources={sources} activeMaterials={[]} canonicalAnalysis={analysis} messages={[]} coachMode="tutor"
      onCoachModeChange={vi.fn()} busy={false} streamingText="" onSendMessage={send} onPinMessage={vi.fn()}
      onClearChat={vi.fn()} onOpenAddSource={upload} onStudyRequest={create}/>;
    const ui = render(view([]));
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: instruction } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(upload).toHaveBeenCalledWith('upload');
    expect(create).not.toHaveBeenCalled();
    ui.rerender(view([note]));
    fireEvent.click(screen.getByRole('button', { name: 'Video özeti' }));
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(create.mock.calls[0][0].outputs).toEqual(['notes', 'summary', 'questions']);
    fireEvent.change(input, { target: { value: 'Gelir nedir?' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(send).toHaveBeenCalledOnce();
  });

  it('recognizes Turkish topic constraints and separates a source from an output', () => {
    expect(parseStudyRequest('Yüklediğim ders notunu özetle').outputs).toEqual(['summary']);
    expect(parseStudyRequest('Para arzı hakkında 5 klasik soru hazırla')).toMatchObject({
      focus: 'Para arzı', exclusive: true, questionCount: 5, outputs: ['questions'],
    });
    expect(parseStudyRequest('Sadece ayrıntılı özet hazırla').focus).toBeUndefined();
    expect(parseStudyRequest('Özellikle para arzı konusuna değin').exclusive).toBe(false);
    expect(parseStudyRequest('Bu ders notundan sadece 10 test sorusu hazırla').outputs).toEqual(['questions']);
  });

  it('shows the exact evidence and reference after answering a question', () => {
    const { topics } = buildGuideTopics([note], 'comprehensive', false, request);
    const [q] = practiceQuestions(topics, ['test'], 1);
    render(<PracticeList questions={[q]} />);
    const index = q.options!.indexOf(q.answer.toLocaleLowerCase('tr-TR'));
    fireEvent.click(screen.getAllByRole('button').find(button => button.textContent?.endsWith('· ' + q.options![index]))!);
    expect(screen.getByRole('status').textContent).toContain('Doğru cevap!');
    expect(screen.getByRole('status').textContent).toContain(q.evidence);
    expect(screen.getByRole('status').textContent).toContain(q.ref);
  });

  it('selects a real female voice, respecting local mode and manual choices', () => {
    const female: VoiceOption = { id: 'tr', name: 'Emel', cleanName: 'Emel', lang: 'tr-TR', gender: 'female',
      quality: 'neural', score: 92, engine: 'browser', voice: { localService: false } as SpeechSynthesisVoice };
    expect(selectVoicesForSpeakers([female], WARM_NARRATOR).Deniz.voice).toBe(female.voice);
    expect(selectVoicesForSpeakers([female], WARM_NARRATOR, undefined, true).Deniz.voice).toBeNull();
    expect(selectVoicesForSpeakers([female], 'tr').Deniz.narration).toBe('manual');
  });
});

describe('Seçili sayfadan çalışma paketi', () => {
  it('limits every output to the requested page and refuses stale source checkpoints', async () => {
    const scoped = parseStudyRequest('Sadece 1. sayfadan ders notu, özet, 2 klasik soru ve kısa video hazırla.');
    const local = withStudyRequest({ ...base, guide: { formats: [], localOnly: true } }, scoped);
    const opts = { bundle, settings: local, jobId: 'page-1' };
    const run = await composeStudyGuide(opts, plan, vi.fn());
    expect(run.content.sections).toHaveLength(1);
    expect(run.content.practice).toHaveLength(2);
    expect(run.content.practice?.every(q => q.ref === 'Makro · Sayfa 1')).toBe(true);
    expect(run.content.studyPack?.video?.videoScript).toContain('C = 80 + 0,75Y');
    expect(JSON.stringify(run.content.sections)).not.toContain('Merkez bankası');
    expect(JSON.stringify(run.content.studyPack?.video?.scenes)).not.toContain('Merkez bankası');
    run.checkpoints[0].sections[0].content = 'Otonom tüketim gelirden bağımsızdır. C = 777Y.';
    const resumed = await composeStudyGuide({ ...opts, existingCheckpoints: run.checkpoints }, plan, vi.fn());
    expect(JSON.stringify(resumed.content)).not.toContain('777Y');
    expect(resumed.content.sections[0].content).toContain('C = 80 + 0,75Y');
  });

  it('keeps the editable draft for an unavailable page and sends nothing', () => {
    const create = vi.fn(), send = vi.fn();
    render(<NotebookTutorChat guided notebookTitle="Makro" notebookEmoji="" activeSources={[note]}
      activeMaterials={[]} canonicalAnalysis={analysis} messages={[]} coachMode="tutor"
      onCoachModeChange={vi.fn()} busy={false} streamingText="" onSendMessage={send} onPinMessage={vi.fn()}
      onClearChat={vi.fn()} onOpenAddSource={vi.fn()} onStudyRequest={create}/>);
    const input = screen.getByRole('textbox');
    const draft = 'Sayfa 12 için kısa video hazırla';
    fireEvent.change(input, { target: { value: draft } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByRole('alert')).toHaveTextContent('12');
    expect(input).toHaveValue(draft);
    expect(create).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
});
