import JSZip from 'jszip';
import { formatPdfItemsToText } from './studyPdf';
import { numericLines, restoreTurkish, reviewHint } from './studyText';
import { attachOriginal, originalFile, reviseNumbers } from './studyReview';
import { extractFile } from './extractFile';
import { analyzeDocumentForSummary } from './studyDocumentAnalyzer';
import { parseStudyRequest } from './studyRequest';
import { protectInlineMathForMarkdown, segmentAcademicMarkdown } from './latexToMathml';
import { describe, expect, it } from 'vitest';
import { buildGuideTopics, composeSection, guideSentences, practiceQuestions } from './studyGuide';
import { buildCanonicalSourceAnalysis, buildBundleFromCanonicalAnalysis, extractFormulasFromText } from './studySourceAnalysis';
import { scopeStudySources, searchStudySources } from './studyReading';
import { lessonFromGuide } from './studyLesson';
import { sanitizeMarkdownContent } from './academicTextSanitizer';
import type { ExtractedSourceItem, StudioGenerationSettings } from '@/types/study';

const file = (text: string): ExtractedSourceItem => ({
  id: 'micro', name: 'Mikro', kind: 'file', text, charCount: text.length,
  pagesOrSlides: 3, wordCount: text.split(/\s+/).length,
});
const index = [
  '--- Sayfa 2 ---', '5 Talep 19',
  '5.1 Gelirin De ˘ gi¸ smesi . . . . . . . . . . . . 5.1.1 Normal ve Dü¸ sük Mallar . . . . . .',
  '5.1.2 Gelir-Tüketim E ˘ grisi ve Engel E ˘ grisi . . . . . . . . . . . . . . .',
  '7 Slutsky Denklemi 30', '7.2 Gelir Etkisi ............. 31',
].join('\n');
const micro = file([index, '--- Sayfa 19 ---', '5. Talep', 'Gelir de˘gi¸sirse talep e˘grisi kayabilir.',
  'Q = 1.250,50 − 0,75P', '|E_d| < 1', 'P(A | B) = 0,25'].join('\n'));

describe('Sayısal derslerde kaynağa bağlı okuma', () => {
  it('separates the table of contents from lessons, retrieval and question references without renumbering', () => {
    const { topics } = buildGuideTopics([micro], 'comprehensive');
    expect(topics.map(t => t.ref)).toEqual(['Mikro · Sayfa 19']);
    expect(topics[0].evidence).toContain('Gelir değişirse talep eğrisi kayabilir.');
    expect(searchStudySources([micro], 'talep eğrisi')[0].chunk.sectionHeading).toBe('Sayfa 19');
    expect(practiceQuestions(topics, ['written']).every(q => q.ref.endsWith('19'))).toBe(true);
    const analysis = buildCanonicalSourceAnalysis({ sources: [micro] });
    expect(analysis.profiles[0].source.text).not.toContain('Slutsky');
    expect(analysis.extractionWarnings.join(' ')).toMatch(/içindekiler/i);
    expect(micro.text).toContain('Slutsky');
    expect(() => scopeStudySources([micro], 'Sayfa 2 için özet')).toThrow(/içindekiler/i);
    expect(searchStudySources([file(index)], 'Talep')).toEqual([]);
  });

  it('keeps real numbered headings and math on a mixed page', () => {
    const note = file('--- Sayfa 4 ---\nİÇİNDEKİLER\n4.1 Talep ............ 25\n4.2 Arz .......... 27\n4.3 Vergi ve Tüketici Dengesi\nVergi artışı tüketici dengesini etkiler.\nP = 1,25\nx = 1 + 2 + ... + n');
    const { topics } = buildGuideTopics([note], 'standard');
    expect(topics[0].title).toContain('Vergi');
    expect(topics[0].evidence).toContain('x = 1 + 2 + ... + n');
    expect(topics[0].evidence.join(' ')).not.toContain('.....');
  });

  it('retains mathematical bars, signs, powers and decimal notation from evidence to captions', () => {
    const expressions = ['|E_d| < 1', '|E_s| ≥ 0,05', 'P(A | B) = 0,25', '- 2,5 ≤ x < 3', 'σ² = 1.250,50', 'H₀: μ = 0', 'x**2 = 9'];
    const { topics } = buildGuideTopics([file(['# İstatistik', ...expressions].join('\n'))], 'comprehensive');
    expect(topics[0].evidence).toEqual(expressions);
    const { section } = composeSection(topics[0], 'comprehensive');
    expect(guideSentences(sanitizeMarkdownContent(section.content))).toEqual(expressions);
    const video = lessonFromGuide({ sections: [section], overview: '', keyPoints: [] }, undefined, 'İstatistik', true);
    expect(video.scenes?.[0].sentences).toEqual(expressions);
  });

  it('keeps rows of numbers attached to their headers and retains zero and negative values', () => {
    const src = file('| Yıl | Büyüme (%) | Fiyat |\n| --- | --- | --- |\n| 2024 | −1,5 | 1.250,50 |\n| 2025 | 0 | 900 |');
    const { topics } = buildGuideTopics([src], 'comprehensive');
    expect(topics[0].evidence).toEqual(['Yıl: 2024 · Büyüme (%): −1,5 · Fiyat: 1.250,50', 'Yıl: 2025 · Büyüme (%): 0 · Fiyat: 900']);
  });
});

describe('Sayısal not kontrolü', () => {
  it('repairs detached Turkish marks without normalizing away mathematical scripts', () => {
    expect(restoreTurkish('˙ Ikame, Kö¸ se, Dü¸ sük, De ˘ gi¸ smesi, E ˘ grisi, H₀ ve x²'))
      .toBe('İkame, Köşe, Düşük, Değişmesi, Eğrisi, H₀ ve x²');
  });

  it('uses baseline geometry and column alignment, without turning a prose line into a table', () => {
    const glyph = (str: string, x: number, y: number, size = 12, width = 8) =>
      ({ str, transform: [size, 0, 0, size, x, y], width });
    const values = [['Yıl', 'Fiyat'], ['2024', '1.250,50'], ['2025', '0']];
    const text = formatPdfItemsToText([
      glyph('x', 12, 110), glyph('2', 20, 116, 8), glyph('= 9', 31, 110),
      glyph('H', 12, 85), glyph('0', 20, 81, 8), glyph('= 0', 31, 85),
      ...values.flatMap((row, i) => row.map((v, j) => glyph(v, 10 + j * 80, 60 - i * 16))),
      glyph('Ders', 10, 10), glyph('notu', 120, 10),
    ]);
    expect(text).toBe('x² = 9\nH₀ = 0\n| Yıl | Fiyat |\n| --- | --- |\n| 2024 | 1.250,50 |\n| 2025 | 0 |\nDers notu');
  });

  it.each(['docx', 'pptx'])('reads native fractions, roots and indices from %s rather than concatenating digits', async ext => {
    const zip = new JSZip();
    const para = '<w:p xmlns:w="w" xmlns:m="m"><m:oMath><m:sSub><m:e><m:r><m:t>H</m:t></m:r></m:e>' +
      '<m:sub><m:r><m:t>0</m:t></m:r></m:sub></m:sSub><m:r><m:t> = </m:t></m:r>' +
      '<m:f><m:num><m:r><m:t>−1,25</m:t></m:r></m:num><m:den><m:rad><m:e><m:r><m:t>n</m:t></m:r></m:e></m:rad></m:den></m:f>' +
      '</m:oMath></w:p>';
    if (ext === 'docx') zip.file('word/document.xml', '<w:body xmlns:w="w">' + para + '</w:body>');
    else zip.file('ppt/slides/slide1.xml', para.replace(/w:/g, 'a:').replace('xmlns:w', 'xmlns:a'));
    const result = await extractFile(new File([await zip.generateAsync({ type: 'arraybuffer' })], 'istatistik.' + ext));
    expect(result.kind === 'text' && result.text).toContain('{H}_{0} = \\frac{−1,25}{\\sqrt{n}}$');
  });

  it('keeps the same page range valid across the analysis and summary passes and never reintroduces the index', () => {
    const request = parseStudyRequest('2 ve 19. sayfaları özetle');
    const selected = scopeStudySources([micro], request.instruction);
    const bundle = buildBundleFromCanonicalAnalysis(buildCanonicalSourceAnalysis({ sources: selected }));
    const { topics } = buildGuideTopics(bundle.sources, 'standard', false, request);
    expect(topics.map(t => t.ref)).toEqual(['Mikro · Sayfa 19']);
    expect(() => scopeStudySources([micro], '2, 19 ve 20. sayfalar')).toThrow('20');
    const onlyFormula = file('--- Sayfa 3 ---\nX=0');
    const short = buildBundleFromCanonicalAnalysis(buildCanonicalSourceAnalysis({ sources: [onlyFormula] }));
    expect(analyzeDocumentForSummary(short, { summaryDepth: 'standard' } as StudioGenerationSettings)
      .profile.unreadablePages).toEqual([]);
  });

  it('honours numeric punctuation and signs in tutor search and long-paragraph formula extraction', () => {
    const doc = file('--- Sayfa 9 ---\nx = 0,750\n--- Sayfa 10 ---\nx = 0,75\n--- Sayfa 11 ---\nx = −0,75');
    expect(searchStudySources([doc], '0,75 nedir?')[0].chunk.sectionHeading).toBe('Sayfa 10');
    expect(searchStudySources([doc], '-0,75 nedir?')[0].chunk.sectionHeading).toBe('Sayfa 11');
    expect(extractFormulasFromText('Denge koşulu sağlanmalıdır. '.repeat(10) + 'C = 80 + 0,75Y.')).toEqual(['C = 80 + 0,75Y.']);
  });

  it('distinguishes suspected reading errors from valid rounding and leaves values untouched', () => {
    for (const line of ['1 ÷ 3 = 0,33', '7,5 × 2 = 15', 'Y = 1.250,50 + 0,75X', '3 − 5 = −2', '0,1 + 0,2 = 0,3']) {
      expect(reviewHint(line)).toBe('');
    }
    expect(reviewHint('12 / 0 = 1')).toContain('sıfır');
    expect(reviewHint('Q = 8 × 3 = 20')).toContain('uyuşmuyor');
    expect(reviewHint('C = 8O0 + O,75Y')).toContain('harf');
    const flagged = buildGuideTopics([file('Q = 1O0 − 2P')], 'short').topics;
    expect(practiceQuestions(flagged, ['written'])).toEqual([]);
    expect(numericLines('--- Sayfa 5 ---\n5.1 Talep\nQ = 1O0 − 2P')).toMatchObject([{ page: 5, index: 2, line: 'Q = 1O0 − 2P' }]);
  });

  it('edits one line, invalidates stale material and never serializes the original upload', () => {
    const src = file('--- Sayfa 1 ---\nP = 0,5\n--- Sayfa 2 ---\nP = 0,5');
    const original = new File(['local'], 'not.pdf');
    attachOriginal(src, original);
    const changed = reviseNumbers(src, new Map([[3, 'P = 0,75']]));
    expect(originalFile(changed)).toBe(original);
    expect(originalFile(JSON.parse(JSON.stringify(changed)))).toBeUndefined();
    expect(changed.text).toContain('P = 0,5\n--- Sayfa 2 ---\nP = 0,75');
    expect(changed.id).not.toBe(src.id);
    expect(src.text.endsWith('0,5')).toBe(true);
    expect(changed.charCount).toBe(changed.text.length);
    expect(() => reviseNumbers(src, new Map([[3, '--- Sayfa 8 ---']]))).toThrow();
    expect(() => reviseNumbers(src, new Map([[1, 'P = 30\nX = 12']]))).toThrow();
    expect(() => reviseNumbers(src, new Map([[2, 'Q = 9']]))).toThrow();
  });

  it('keeps a negative leading operand visible and recognizes a complete LaTeX matrix', () => {
    expect(protectInlineMathForMarkdown('- 2,5 ≤ x').protectedText).toBe('\\- 2,5 ≤ x');
    expect(protectInlineMathForMarkdown('- Tüketim').protectedText).toBe('- Tüketim');
    expect(segmentAcademicMarkdown('\\begin{pmatrix}x & 1 \\\\ y & 0\\end{pmatrix}')[0].type).toBe('display-math');
  });
});

describe('Kaynak tablosundan çalışma soruları', () => {
  it('takes choices only from the matching column and retains the page and exact answer', () => {
    const src = file('--- Sayfa 7 ---\n| Yıl | Oran (%) | Fiyat |\n| --- | --- | --- |\n' +
      '| 2024 | −1,5 | 1.250,50 |\n| 2025 | 0 | 900 |\n| 2026 | 2,5 | 850 |');
    const { topics } = buildGuideTopics([src], 'comprehensive');
    const questions = practiceQuestions(topics, ['test'], 6);
    expect(questions).toHaveLength(6);
    expect(questions[0]).toMatchObject({ ref: 'Mikro · Sayfa 7', answer: '−1,5' });
    expect(new Set(questions[0].options)).toEqual(new Set(['−1,5', '0', '2,5']));
    expect(questions[1].answer).toBe('1.250,50');
    expect(questions[2].answer).toBe('0');
  });
});
