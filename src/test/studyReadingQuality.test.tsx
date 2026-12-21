import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Progress } from '@/components/ui/progress';
import { PageReview } from '@/components/study/neural/PageReview';
import { NumberReview } from '@/components/study/neural/NumberReview';
import { projectedSlide } from '@/lib/studySlide';
import { assessReading } from '@/lib/studyOcrQuality';
import { CHECK_READING, uncertainLine } from '@/lib/sourceReadability';
import { buildCanonicalSourceAnalysis, buildBundleFromCanonicalAnalysis } from '@/lib/studySourceAnalysis';
import { buildGuideTopics, composeSection, overviewLine, needsVisualAnalysis, practiceQuestions } from '@/lib/studyGuide';
import { scopeStudySources, searchStudySources } from '@/lib/studyReading';
import { formatPdfItemsToText } from '@/lib/studyPdf';
import { lessonFromGuide } from '@/lib/studyLesson';
import { speakMath } from '@/components/study/video/mathSpeech';
import { numericLines, studyBody } from '@/lib/studyText';
import { damagedStudyMaterial } from '@/lib/studySavedText';
import { originalFile, parsePageDraft, reviseNumbers, saveReviewedPages } from '@/lib/studyReview';
import type { ExtractedSourceItem, StudyMaterial } from '@/types/study';

vi.mock('@/lib/extractFile', () => ({ previewStudyPage: async (_: File, n: number, signal: AbortSignal, count: (n: number) => void) => {
  if (!signal.aborted) count(3);
  return 'data:image/jpeg;base64,' + n;
}}));
const file = new File(['fixture'], 'sample.pdf', {type:'application/pdf'});
const source = (text: string): ExtractedSourceItem => ({id:'s', name:'Ekonometri I - 8. Hafta', text,
  kind:'file', wordCount:15, charCount:text.length, pagesOrSlides:2, isScannedOcr:true, recoveredPages:[1,2]});
const claim = 'Dağılımın ortalaması ile varyansı ayrı ayrı hesaplanır.';
const broken = 'XZQ TE > JJU Ka . u';
const note = source(['--- Sayfa 1 ---', broken, '--- Sayfa 2 ---', 'Regresyon Analizi',
  'R?\'nin değeri okunamadı.', claim, 'Y = β₀ + β₁X + u', 'E - - XYZ'].join('\n'));

describe('Sayfa ve satır güveni', () => {
  it('retains complete relations, tables and decimal separators', () => {
    for (const s of ['|E_d| < 1', 'P(A | B) = 0,72', 'x² − 4 ≤ 0', 'Y = β₀ + β₁X + u', '| 1.234,56 | −0,87 |',
      'E(u | x) = 0', 'x > 2 ve y > 3', 'R² = 0,91', '5 − 3 = 2']) expect(uncertainLine(s)).toBe(false);
    expect(assessReading('Y = β₀ + β₁X + u',98)).toMatchObject({usable:true, flagged:0});
    expect(assessReading('5 − 3 = 2',98)).toMatchObject({usable:true, flagged:0});
  });
  it('does not interpret damaged coefficients or equality signs as facts', () => {
    for (const s of ['E(e | a, b) - O - koşul', 'Sabit Bo #0 ise Bı sapmalıdır.', "x;'ler farklıdır.", '? istatistikleri aynıdır.']) {
      const reading = assessReading(claim + '\n' + s, 99);
      expect(studyBody(reading.text).text).toBe(claim);
    }
    expect(assessReading('E(e | a, b) = 0',99).flagged).toBe(0);
    expect(scopeStudySources([note],'Sayfa 2')[0].extractionWarnings?.[0]).toContain('belirsiz satırlar');
  });
  it('keeps an uncertain number out even on a high-confidence page', () => {
    const line = 'D = −0,87';
    const reading = assessReading(claim + '\n' + line, 96, [{text:claim,confidence:98},
      {text:line,confidence:91,words:[{text:'−0,87',confidence:42}]}]);
    expect(reading).toMatchObject({flagged:1,usable:true});
    expect(studyBody(reading.text).text).toBe(claim);
    expect(numericLines(reading.text)[0]).toMatchObject({excluded:true,line,index:1});
    const revised = reviseNumbers(source(reading.text),new Map([[1,'D = −0,81']]));
    expect(revised.text).toBe(claim + '\nD = −0,81');
  });
  it('does not join a broken line to the previous clause or index a watermark', () => {
    const opening = 'Katsayıların işaretleri yorumlanırken birim değişimlerinden sonra';
    const read = assessReading([opening,'hatalar £ istatistikleri ile hesaplanır.',claim].join('\n'),95);
    expect(studyBody(read.text).text).toBe(claim);
    expect(assessReading('Bu not Örnek Kullanıcı tarafından indirilmiştir.',95).usable).toBe(false);
    expect(assessReading('A ui nm z • \nX e R 0 l 0\nsöz',34)).toMatchObject({usable:false});
  });
  it('keeps broken page continuations out of headings, overviews and quiz evidence', () => {
    const raw = ['--- Sayfa 2 ---','mektedir).','Denklem 3.1 düzenlenirse,','= 27',claim].join('\n');
    const topics = buildGuideTopics([{...source(raw), isScannedOcr:false, recoveredPages:[]}], 'standard').topics;
    expect(topics[0].evidence).toEqual([claim]);
    expect(overviewLine(raw.split('\n'),'mektedir).')).toBe(claim);
    expect(overviewLine(['P(B) = 0,25'])).toBe('P(B) = 0,25');
  });
  it('sends scans containing only headings or ambiguous identifiers back to page review', () => {
    expect(needsVisualAnalysis([source('--- Sayfa 1 ---\nTahmin Modelleri\nBa: örnek etki katsayısı.\nKüçük p - Hg aleyhine kanıt.')])).toBe(true);
    expect(needsVisualAnalysis([source('--- Sayfa 1 ---\nTahmin Modelleri\n' + claim)])).toBe(false);
  });
  it('skips a projected contents list without swallowing the next real page', () => {
    const list = ['--- Sayfa 1 ---','Regresyon','İçindekiler','Tahmin','Çıkarım','Hipotezler','Sonuç','--- Sayfa 2 ---',claim].join('\n');
    expect(studyBody(list)).toMatchObject({indexPages:[1],text:'--- Sayfa 2 ---\n'+claim});
  });
  it('recognizes a slanted screen but leaves a full white page alone', () => {
    const pixels = new Uint8ClampedArray(600*640*4);
    for(let y=0;y<640;y++) for(let x=0;x<600;x++) {
      const inside = x>48 && x<554 && y>214-x*.17 && y<475-x*.05;
      pixels.fill(inside ? 215 : 65, (y*600+x)*4, (y*600+x+1)*4);
    }
    const rect = projectedSlide(pixels,600,640)!;
    expect(rect.tl[1]-rect.tr[1]).toBeGreaterThan(70);
    expect(projectedSlide(pixels.fill(255),600,640)).toBeUndefined();
  });
  it('groups rotated PDF words by real baseline', () => {
    const item = (str:string, y:number) => ({str, transform:[0,-12,12,0,10,y], width:20});
    expect(formatPdfItemsToText([item('İlk',80),item('iki',57),item('değer',34)])).toBe('İlk iki değer');
  });
});

describe('Bir kaynak, tüm çalışma araçları', () => {
  it('does not pass a bad line to an outline, search result, drill or video', () => {
    const analysis = buildCanonicalSourceAnalysis({sources:[note]});
    const bundle = buildBundleFromCanonicalAnalysis(analysis,'Ders');
    expect(bundle.course).toBe('Ekonometri I');
    expect(analysis.profiles[0].resolvedDiscipline).toBe('Ekonometri');
    expect(analysis.extractionWarnings.join('')).toContain('3 satır');
    expect(() => scopeStudySources([note],'Sayfa 1')).toThrow(/okunabilen/);
    const topics = buildGuideTopics(bundle.sources,'standard').topics;
    expect(topics).toHaveLength(1);
    expect(topics[0]).toMatchObject({title:'Regresyon Analizi',ref:expect.stringContaining('Sayfa 2')});
    const questions = practiceQuestions(topics,['written']);
    expect(questions.length).toBeGreaterThan(0);
    const lesson = lessonFromGuide({overview:'',sections:topics.map(t=>composeSection(t,'standard').section),keyPoints:[]},undefined,'Ders',true);
    const hits = searchStudySources([note],'varyans');
    const outputs = JSON.stringify({bundle,topics,questions,lesson,hits});
    expect(outputs).not.toMatch(/XZQ|JJU|R\?'nin|XYZ|⟦/);
    expect(note.text).toContain(broken);
  });
  it('separates repeated statistics terms from a named course, but respects a manual choice', () => {
    const text = 'İstatistik ve olasılık, normal dağılım, örneklem ortalaması, varyans ve standart sapma. '.repeat(14);
    expect(buildCanonicalSourceAnalysis({sources:[source(text)]}).primaryCourseLabel).toBe('Ekonometri I');
    expect(buildCanonicalSourceAnalysis({sources:[{...source(text), course:'İstatistik II',courseConfirmedByUser:true}]}).primaryCourseLabel).toBe('İstatistik II');
  });
  it('checks late saved sections and nested video without overwriting the old record', () => {
    const sections = Array.from({length:20}, () => ({heading:'Model',content:claim}));
    sections[18].heading = broken;
    const old = {content:{sections}} as StudyMaterial;
    expect(damagedStudyMaterial(old)).toBe(true);
    expect(old.content.sections?.[18].heading).toBe(broken);
    expect(damagedStudyMaterial({content:{studyPack:{video:{scenes:[{sentences:[broken]}]}}}} as StudyMaterial)).toBe(true);
  });
  it('teaches the two expectations only with both equations visible', () => {
    const teach = (content:string) => lessonFromGuide({overview:'',sections:[{heading:'Regresyon',content}],keyPoints:[]},undefined,'Ders',true);
    expect(teach('E(u) = 0\nE(u | x) = 0').videoScript).toContain('her x düzeyinde');
    expect(teach('E(u) = 0').videoScript).not.toContain('her x düzeyinde');
    expect(speakMath('E(u | x) = 0')).toContain('koşullu beklenen değeri eşittir 0');
  });
});

describe('Okuma kontrolü', () => {
  it('restores selected pages in order and rejects unverified drafts', () => {
    const reviewed = saveReviewedPages(file,4,new Map([[4,'D = −0,5'],[2,claim]]));
    expect(reviewed.unreadablePages).toEqual([1,3]);
    expect(originalFile(reviewed)).toBe(file);
    expect(reviewed.text).toBe('--- Sayfa 2 ---\n'+claim+'\n\n--- Sayfa 4 ---\nD = −0,5');
    const next = saveReviewedPages(file,4,new Map([[3,'Y = 4']]),reviewed);
    expect(next.unreadablePages).toEqual([1]);
    expect(next.text).toContain('D = −0,5');
    expect(() => saveReviewedPages(file,4,new Map([[2,'X = ⟦?⟧']]))).toThrow();
    expect(() => parsePageDraft('Ek açıklama')).toThrow();
    expect(parsePageDraft(JSON.stringify({text:claim}))).toBe(claim);
  });
  it('can edit a non-numeric line in its original position', () => {
    const apply = vi.fn();
    render(<NumberReview source={source(CHECK_READING+'Belirsiz satır\n'+claim)} disabled={false} onRevise={apply}/>);
    fireEvent.click(screen.getByText(/Okuma kontrolü ·/));
    fireEvent.change(screen.getByLabelText('Okunan satır'),{target:{value:'Tahmin yöntemi'}});
    fireEvent.click(screen.getByText('Kaydet (1)'));
    expect(apply.mock.calls[0][1].text).toBe('Tahmin yöntemi\n'+claim);
  });
  it('lets the student transcribe a failed page locally and keep the source number', async () => {
    const apply = vi.fn();
    render(<PageReview file={file} disabled={false} onApply={apply}/>);
    fireEvent.click(screen.getByText(/Sayfa seçip/));
    fireEvent.change(await screen.findByLabelText('İncelenen sayfa'),{target:{value:'2'}});
    await screen.findByAltText('Kaynak sayfa 2');
    fireEvent.change(screen.getByLabelText('Kaynak metni'),{target:{value:claim}});
    fireEvent.click(screen.getByText(/Kontrol ettim/));
    await waitFor(()=>expect(apply).toHaveBeenCalledOnce());
    expect(apply.mock.calls[0][0].text).toContain('--- Sayfa 2 ---');
  });
  it('paints exactly the reported completion even when transforms are disabled', () => {
    const {rerender} = render(<Progress value={0}/>);
    const bar=screen.getByRole('progressbar');
    expect(bar.getAttribute('aria-valuenow')).toBe('0');
    expect((bar.firstChild as HTMLElement).style.width).toBe('0%');
    rerender(<Progress value={1} max={4}/>);
    expect((bar.firstChild as HTMLElement).style.width).toBe('25%');
  });
});
