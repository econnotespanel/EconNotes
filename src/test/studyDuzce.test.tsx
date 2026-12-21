import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CoursePlan } from '@/components/study/neural/CoursePlan';
import { buildStudioContent } from '@/components/study/video/sceneModel';
import { buildSceneSpeakerTurns, normalizeForTurkishSpeech } from '@/components/study/video/speechEngine';
import { curriculum } from '@/lib/duzceCourses';
import { planCandidates } from '@/lib/duzceMatch';
import { formatPdfItemsToText } from '@/lib/studyPdf';
import { studyBody, restoreTurkish } from '@/lib/studyText';
import { restoreStudyMaterial } from '@/lib/studySavedText';
import { buildGuideTopics, composeSection } from '@/lib/studyGuide';
import { lessonFromGuide } from '@/lib/studyLesson';
import { buildCanonicalSourceAnalysis } from '@/lib/studySourceAnalysis';
import { scopeStudySources } from '@/lib/studyReading';
import { teachingLines } from '@/lib/studyNarration';
import type { ExtractedSourceItem, StudyMaterial } from '@/types/study';

const file = (name: string, text = ''): ExtractedSourceItem =>
  ({ id: 'sample', name, kind: 'file', text, wordCount: 40, charCount: text.length, pagesOrSlides: 12 });
const text = [
  '--- Sayfa 1 ---', 'Mikro \u009dktisat \u0015 I', 'Hazırlayan', '4 Mayıs 2021',
  '--- Sayfa 2 ---', '\u009dçindekiler', 'Giri³ 1', '1 Bütçe K\u0019s\u0019t\u0019 2', '1.1 Denge ...... 3', 'ii',
  '--- Sayfa 3 ---', '\u0093ekil Listesi', '1.1 Grafik ...... 7', '1.2 Diğer grafik ...... 8', '1.3 Arz ...... 9', 'iii',
  '--- Sayfa 6 ---', 'Giri³', 'Tüketici tercihleri farklı olabilir.',
  '--- Sayfa 7 ---', '2.4 Bütçe Do§rusu', 'Toplam harcama bütçeyi aşamaz.', 'p₁q₁ + p₂q₂ ≤ I.', 'p₁q₁ + p₂q₂ = I.',
  '--- Sayfa 12 ---', '3.4 Marjinal \u009dkame Oran\u0019',
  'Aynı farksızlık eğrisi üzerinde bir birim için vazgeçilen miktara marjinal ikame oranı denir.',
  'MRSq₁,q₂ = ∆q₂/∆q₁',
].join('\n');
const source = file('ECON201_Ders_Notu(3).pdf', text);

describe('Türkçe PDF ve kayıtlı materyal', () => {
  it('decodes T1 letters and ligatures without changing real powers or law references', () => {
    const result = restoreTurkish('Giri³, Do§rusu, Art\u0019§\u0019, Kar³\u0019la³t\u0019rma, Gra\u001ck, Gi\u001ben, En\u001dasyon, x³ + m³, § 12');
    expect(result).toBe('Giriş, Doğrusu, Artığı, Karşılaştırma, Grafik, Giffen, Enflasyon, x³ + m³, § 12');
    expect(restoreTurkish(result)).toBe(result);
  });
  it('distinguishes a dated cover, navigational lists and real page numbers', () => {
    expect(studyBody(text).indexPages).toEqual([1, 2, 3]);
    expect(() => scopeStudySources([source],'Sayfa 1')).toThrow(/kapak/);
    const topics = buildGuideTopics([source], 'standard').topics;
    expect(topics.map(t => t.title)).toEqual(['Giriş', 'Bütçe Doğrusu', 'Marjinal İkame Oranı']);
    expect(topics[2].ref).toContain('Sayfa 12');
    expect(studyBody('--- Sayfa 1 ---\n4 Mayıs 2021\nİşlem bedeli 650 TL.').text).toContain('4 Mayıs');
  });
  it('recognizes centered fractions without inventing division between unrelated rows', () => {
    const run = (str: string, x: number, y: number, width: number) => ({ str, transform: [11,0,0,11,x,y],width });
    const top = [run('R =', 1, 60, 18),run('yeni değer', 24, 67, 48)];
    expect(formatPdfItemsToText([...top, run('ilk değer', 30, 53, 36)])).toBe('R = (yeni değer) / (ilk değer)');
    expect(formatPdfItemsToText([...top, run('farklı', 114, 53, 36)])).not.toContain('/');
  });
  it('fixes nested saved captions and headings without modifying the original', () => {
    const old = { material_type:'summary', title:'Giri³', content:{ sections:[{heading:'Do§ru'}],
      studyPack:{video:{ scenes:[{sentences:['\u009dkame Oran\u0019']}] }} } } as unknown as StudyMaterial;
    const fixed = restoreStudyMaterial(old);
    expect(JSON.stringify(fixed)).toContain('İkame Oranı');
    expect(fixed.content.sections?.[0].heading).toBe('Doğru');
    expect(old.title).toBe('Giri³');
  });
});

describe('Düzce Üniversitesi İktisat', () => {
  it('keeps eight terms for both plans and resolves different meanings of the same course number', () => {
    expect(new Set(curriculum.map(c => c.id)).size).toBe(curriculum.length);
    for (const name of ['previous', 'current']) {
      expect(new Set(curriculum.filter(c => c.plan === name).flatMap(c => c.terms)).size).toBe(8);
    }
    expect(planCandidates(file('ECON 303.pdf'))[0]).toMatchObject({ name: 'Büyüme Teorileri', terms: [5] });
    expect(planCandidates(file('ikt303.pdf'))[0].name).toBe('Uluslararası İktisat I');
    expect(planCandidates(file('ECON313'))[0].terms).toEqual([5,6]);
  });
  it('requires an explicit title or code and respects manual assignments', () => {
    expect(buildCanonicalSourceAnalysis({sources:[source]}).primaryCourseLabel).toBe('Mikro İktisat I');
    expect(planCandidates(file('Mikro_Iktisat_I (4).pdf')).map(c => c.code)).toEqual(['ECON201','İKT201']);
    expect(planCandidates(file('Mikro Iktisat II ders notlari.pdf'))[0].code).toBe('ECON202');
    expect(planCandidates(file('Mikro İktisat 1. hafta.pdf'))).toEqual([]);
    expect(planCandidates(file('ECON201', 'Makro İktisat II'))).toEqual([]);
    expect(planCandidates({...source,courseConfirmedByUser:true,course:'İstatistik II',planCourseId:'previous-İKT206'}))
      .toMatchObject([{code:'İKT206'}]);
  });
  it('supports switching plans and assigns a selection to a single source', () => {
    const assign = vi.fn();
    render(<CoursePlan source={source} assign={assign} multiple={false} disabled={false}/>);
    fireEvent.click(screen.getByText(/Öneri · Mikro/));
    fireEvent.change(screen.getByLabelText('İktisat müfredatı'), {target:{value:'previous'}});
    fireEvent.change(screen.getByLabelText('Ders adı veya kodu'), {target:{value:'ikt 301'}});
    fireEvent.click(screen.getByText('Ekonometri I'));
    expect(assign).toHaveBeenCalledWith(source.id,'Ekonometri I','previous-İKT301');
  });
});

describe('Videolu çalışma', () => {
  const sections = buildGuideTopics([source], 'standard', true).topics.map(t => composeSection(t,'standard').section);
  const studio = buildStudioContent(lessonFromGuide({ sections, overview:'', keyPoints:[] },undefined,'Mikro',true),'Mikro');
  it('uses the inequality and the equality, and ties the check to the right source scene', () => {
    const [,budget,mrs] = studio.scenes;
    expect(budget.narration).toContain('Küçük eşit');
    expect(budget.narration).toContain('bütçe doğrusunu');
    expect(mrs.recall?.answer).toContain('Δq₂');
    expect(mrs.sourceLabel).toContain('Sayfa 12');
    expect(mrs.narration).toContain('ters işaretlidir');
    expect(mrs.narration).not.toContain('bütçe');
    expect(mrs.sentences.join(' ')).toBe(mrs.narration);
  });
  it('speaks mathematical notation without rewriting the subtitles', () => {
    const turns = buildSceneSpeakerTurns(studio.scenes[2]);
    expect(turns.flatMap(t => t.spokenSentences).join(' ')).toContain('delta kü alt 2 bölü delta kü alt 1');
    expect(turns.flatMap(t => t.displaySentences)).toContain('MRSq₁,q₂ = ∆q₂/∆q₁');
    expect(normalizeForTurkishSpeech('p₁q₁ + p₂q₂ ≤ I.')).toContain('pe alt 1 çarpı kü alt 1 artı pe alt 2 çarpı kü alt 2 küçük eşit');
    expect(normalizeForTurkishSpeech('C = 1.250,50 − 0,05Y')).toContain('1250 virgül 50 eksi 0 virgül sıfır 5 çarpı ye');
    expect(normalizeForTurkishSpeech('x³ ≠ %−2,5')).toContain('iks küp eşit değildir eksi yüzde 2 virgül 5');
  });
  it('preserves signs and avoids extrapolation to unsupported relations', () => {
    function teach(content: string) {
      return buildStudioContent(lessonFromGuide({sections:[{content,heading:'Örnek'}],overview:'',keyPoints:[]},
        undefined,'Örnek',true),'Örnek').scenes[0];
    }
    expect(teach('Regresyonun sonunda hata terimi vardır.\nYᵢ = β₀ + β₁Xᵢ + εᵢ').narration).toContain('doğrunun eğimidir');
    expect(teach('Q = 50 − 0,5P').narration).toContain('0,5 birim azalır');
    expect(teach('Q = 50 + 0,5P²').narration).not.toContain('birim artar');
    expect(teach('MRS = −∆q₂/∆q₁').narration).not.toContain('negatiftir');
    expect(teachingLines(['0 u₁ a b u₂ grafik.', ') = [q₁(p', 'Bir malın talebi fiyatına bağlıdır.'], 4))
      .toEqual(['Bir malın talebi fiyatına bağlıdır.']);
  });
});
