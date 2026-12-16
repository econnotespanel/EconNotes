import { describe, expect, it } from 'vitest';
import { buildGuideTopics, composeSection, firstSourceTable, needsVisualAnalysis, orderChapters, practiceQuestions, supportedSentence } from './studyGuide';
import { lessonFromGuide } from './studyLesson';
import { buildStudioContent, positionFromElapsed } from '../components/study/video/sceneModel';
import type { ExtractedSourceItem, VideoScenarioChapter } from '@/types/study';

function source(text: string, name = 'Makro'): ExtractedSourceItem {
  return { name, id: name, kind: 'file', text, pagesOrSlides: 1, wordCount: text.split(/\s+/).length, charCount: text.length };
}
const file = source([
  '--- Sayfa 1 ---', '1. Tüketim fonksiyonu',
  'Gelir arttığında tüketim de', 'artar. Otonom tüketim gelirden bağımsızdır. C = 80 + 0,75Y.',
  'Hanehalkının harcamaları kullanılabilir gelire bağlıdır. Harcanmayan gelir tasarrufa ayrılır.',
  '--- Sayfa 2 ---', '2. Dış denge',
  'Net ihracat, ihracat ile ithalat arasındaki farktır. NX = X - M. Net ihracat -12,5 milyar liradır.',
].join('\n'));
const { topics } = buildGuideTopics([file], 'standard', true);

describe('Kaynaklı çalışma notları', () => {
  it('joins soft PDF wraps, preserves signs and uses real page labels', () => {
    expect(topics.length).toBe(2);
    expect(topics[0].evidence[0]).toBe('Gelir arttığında tüketim de artar.');
    expect(topics[1].ref).toBe('Makro · Sayfa 2');
    expect(composeSection(topics[1], 'comprehensive').section.content).toContain('-12,5');
    expect(composeSection(topics[0], 'short').section.content).toContain('C = 80 + 0,75Y');
  });
  it('keeps short notes short and rejects unsupported figures and off-topic additions', () => {
    const [short, middle, long] = (['short', 'standard', 'comprehensive'] as const)
      .map(depth => composeSection(topics[0], depth).section.content.length);
    expect(short < middle && middle < long).toBe(true);
    expect(supportedSentence('C = 20 + 0,15Y.', topics[0])).toBe(false);
    expect(supportedSentence('Gelir arttığında tüketim de azalır.', topics[0])).toBe(false);
    expect(supportedSentence('Okyanus akıntıları sıcaklık farkını açıklar.', topics[0])).toBe(false);
  });
  it('reports unreadable slides instead of summarizing a placeholder', () => {
    const empty = buildGuideTopics([source('--- Slayt 7 ---\n[UYARI: metin yok.]')], 'short');
    expect(empty.topics.length).toBe(0);
    expect(empty.warnings.length).toBe(1);
  });
  it('preserves the visual route when OCR cannot read a scan', () => {
    const images = [{ data: 'image', mimeType: 'image/jpeg' }];
    const scan = { ...source('[Görsel Ders Notu: tarama.png]'), images };
    expect(needsVisualAnalysis([file, scan])).toBe(true);
    expect(needsVisualAnalysis([{ ...file, images }])).toBe(false);
    expect(buildGuideTopics([scan], 'standard').topics.length).toBe(0);
  });
  it('keeps the first line of a PDF paragraph when no heading is present', () => {
    const page = source('--- Sayfa 1 ---\nHarcanabilir gelir arttıkça\ntüketim artar.');
    const result = buildGuideTopics([page], 'short');
    expect(result.topics[0].evidence[0]).toBe('Harcanabilir gelir arttıkça tüketim artar.');
  });
  it('retains the tail of a long document and separates files with the same page number', () => {
    const deck = source(Array.from({ length: 100 }, (_, i) =>
      '--- Slayt ' + (i + 1) + ' ---\nBölüm ' + (i + 1) + '\nBu dersin özgün örnek kodu ' + (1000 + i) + ' olarak belirlenmiştir.').join('\n'), 'Sunum');
    const all = buildGuideTopics([file, deck], 'standard');
    const end = all.topics[all.topics.length - 1];
    expect(end.ref).toContain('Slayt 100');
    expect(end.evidence.join(' ')).toContain('1099');
    expect(composeSection(end, 'standard').section.content).toContain('1099');
    expect(all.topics[0].ref).toContain('Makro');
    expect(end.ref).toContain('Sunum');
  });
  it('preserves table headers and only builds the requested review formats', () => {
    const table = source('| Tür | Tutar |\n| --- | --- |\n| İhracat | 150 |\n| İthalat | 200 |');
    expect(firstSourceTable([table])?.rows[1][1]).toBe('200');
    expect(practiceQuestions(topics, []).length).toBe(0);
    const questions = practiceQuestions(topics, ['test', 'written', 'boolean', 'gap']);
    expect(new Set(questions.map(q => q.format)).size).toBe(4);
    expect(questions.every(q => Boolean(q.answer && q.ref))).toBe(true);
  });
  it('follows reordered chapters and does not inject invented curriculum into a single scene', () => {
    const plan: VideoScenarioChapter[] = topics.map(t => ({
      id: t.id, title: t.title, diagramType: 'visual', focusNotes: '',
    }));
    const ordered = orderChapters(topics, plan.reverse());
    expect(ordered[0].ref).toBe(topics[1].ref);
    const section = composeSection(ordered[0], 'standard').section;
    const content = lessonFromGuide({ sections: [section], overview: '', keyPoints: [] }, undefined, 'Makro', true);
    const studio = buildStudioContent(content, 'Makro');
    expect(studio.scenes.length).toBe(1);
    const scene = studio.scenes[0];
    expect(scene.sentences.join(' ')).toBe(scene.narration);
    expect(scene.durationSec < 60).toBe(true);
    scene.sentenceOffsets.forEach((offset, i) => {
      const seconds = (offset + 1) * scene.durationSec / scene.totalChars;
      expect(positionFromElapsed(scene, seconds).sentenceIndex).toBe(i);
    });
  });
});
