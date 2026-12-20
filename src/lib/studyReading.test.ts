import { describe, expect, it } from 'vitest';
import { readPages, scopeStudySources, searchStudySources } from './studyReading';
import { buildGuideTopics, practiceQuestions } from './studyGuide';
import { parseStudyRequest } from './studyRequest';
import { buildCanonicalSourceAnalysis } from './studySourceAnalysis';
import type { ExtractedSourceItem } from '@/types/study';

function file(text: string, id = 'a'): ExtractedSourceItem {
  return { id, kind: 'file', name: 'Makro ' + id, text, wordCount: text.split(/\s+/).length,
    charCount: text.length, pagesOrSlides: 100, courseConfirmedByUser: true, course: 'Makro İktisat' };
}
const pdf = file(Array.from({ length: 100 }, (_, i) => '--- Sayfa ' + (i + 1) + ' ---\n' +
  'Bölüm ' + (i + 1) + '\n' + (i === 99 ? 'Tüketim fonksiyonu harcanabilir gelire bağlıdır.' :
  'Yerel üretim için incelenen dönem kodu ' + (1001 + i) + ' olarak gösterilmiştir. Bu örnekte üretim artar.')).join('\n'));

describe('Yüklenen notun çalışma kapsamı', () => {
  it('retrieves an answer from the end of a long note without a vector index', () => {
    expect(pdf.text.indexOf('Tüketim')).toBeGreaterThan(8000);
    const [best] = searchStudySources([pdf], 'Tuketim fonksiyonu nedir?');
    expect(best.chunk).toMatchObject({ sectionHeading: 'Sayfa 100', docTitle: 'Makro a' });
    expect(best.chunk.text).toContain('harcanabilir');
    expect(searchStudySources([pdf], 'Kısaca anlat').at(-1)?.chunk.text).toContain('Tüketim');
  });

  it('honours explicit pages and does not consume question counts', () => {
    for (const [query, numbers] of [
      ['Sadece 2–4. sayfaları özetle', [2, 3, 4]],
      ['Sayfa 4, 10 test sorusu hazırla', [4]],
      ['1, 3 ve 5. sayfalardan klasik soru hazırla', [1, 3, 5]],
      ['Sayfa 99-100 için kısa video hazırla', [99, 100]],
    ] as const) {
      const [subset] = scopeStudySources([pdf], query);
      expect(readPages(subset).map(p => p.number)).toEqual(numbers);
      expect(subset.pagesOrSlides).toBe(numbers.length);
    }
    const original = [pdf];
    expect(scopeStudySources(original, 'Bana 20 test sorusu hazırla')).toBe(original);
    expect(readPages(pdf)).toHaveLength(100);
  });

  it('never expands missing, unreadable, reversed or unnumbered pages to the entire file', () => {
    for (const query of ['3–7. sayfalar', 'Sayfa 101', '7-4. sayfa', 'Slayt 5']) {
      expect(() => scopeStudySources([{ ...pdf, unreadablePages: [6] }], query)).toThrow();
    }
    expect(() => scopeStudySources([file('Yalnızca düz metin')], 'Sayfa 1')).toThrow();
  });

  it('keeps video topics, question evidence and file fingerprints tied to the right page', () => {
    const request = parseStudyRequest('Sayfa 100 için kısa video hazırla');
    const { topics } = buildGuideTopics([pdf], 'short', true, request);
    expect(topics).toHaveLength(1);
    expect(topics[0].ref).toBe('Makro a · Sayfa 100');
    expect(topics[0].evidence.join(' ')).not.toContain('Yerel');
    const all = buildGuideTopics([pdf], 'short').topics;
    const questions = practiceQuestions(all, ['gap'], 15);
    expect(questions).toHaveLength(15);
    for (const q of questions) {
      const page = Number(q.ref.split('Sayfa ')[1]);
      expect(readPages(pdf)[page - 1].text).toContain(q.evidence);
    }
    const fp = (n: number) => buildCanonicalSourceAnalysis({ sources: scopeStudySources([pdf], 'Sayfa ' + n) }).fingerprint;
    expect(fp(2)).not.toBe(fp(3));
  });

  it('uses source equations for practice without rounding decimals or inventing distractors', () => {
    const evidence = ['C = 80 + 0,75Y.', 'NX = X - M.', 'Y = C + I + G.'];
    const topics = [{ id: 'a', ref: 'Sayfa 4', title: 'Milli gelir', evidence }];
    const [q] = practiceQuestions(topics, ['test'], 1);
    expect(q.answer).toBe('80 + 0,75Y');
    expect(new Set(q.options)).toEqual(new Set(['80 + 0,75Y', 'X - M', 'C + I + G']));
    expect(practiceQuestions([{ ...topics[0], evidence: evidence.slice(0, 1) }], ['test'])).toEqual([]);
    expect(practiceQuestions(topics, ['written'], 1)[0].answer).toBe(evidence[0]);
  });
});
