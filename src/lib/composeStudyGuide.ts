import { sanitizeSummaryContent } from './academicTextSanitizer';
import { buildGuideTopics, composeSection, formats, firstSourceTable, guideSentences, orderChapters, practiceQuestions, type Topic } from './studyGuide';
import type { AnalyzedDocumentPlan } from './studyDocumentAnalyzer';
import type { ProcessedStudyBundle, StudioGenerationSettings, SummaryChunkCheckpoint, SummaryContent } from '@/types/study';
import type { MultiStageSummaryResult, SummaryProgressUpdate } from './studySummaryPipeline';

interface Options {
  jobId: string;
  bundle: ProcessedStudyBundle;
  settings: StudioGenerationSettings;
  existingCheckpoints?: SummaryChunkCheckpoint[];
  signal?: AbortSignal;
  onProgress?: (update: SummaryProgressUpdate) => void;
  onCheckpoint?: (checkpoint: SummaryChunkCheckpoint) => Promise<void> | void;
  buildPdfFn?: (summary: SummaryContent, meta: { title: string; course: string; createdAt: string }) => Promise<Uint8Array | undefined>;
}
type Analyze = (body: Record<string, unknown>) => Promise<{
  content: Record<string, unknown>; model: string; sourceMode: 'fallback' | 'ai';
} | null>;

function batches(topics: Topic[]) {
  const groups: Topic[][] = [];
  let size = 0;
  for (const topic of topics) {
    const len = topic.evidence.join(' ').length;
    if (!groups.length || groups[groups.length - 1].length === 4 || size + len > 16000) {
      groups.push([]);
      size = 0;
    }
    groups[groups.length - 1].push(topic);
    size += len;
  }
  return groups;
}

export async function composeStudyGuide(opts: Options, plan: AnalyzedDocumentPlan, analyze: Analyze): Promise<MultiStageSummaryResult> {
  const { settings, bundle, jobId, signal, onProgress } = opts;
  const video = settings.materialType === 'video';
  const depth = settings.summaryDepth;
  const preference = settings.guide!;
  const { topics: raw, warnings } = buildGuideTopics(bundle.sources, depth, video);
  if (!raw.length) throw new Error('Okunabilir içerik bulunamadı. Metin katmanlı dosya yükle veya notu metin olarak yapıştır.');
  const topics = orderChapters(raw, video ? settings.videoScenarioPlan?.chapters : undefined);
  const groups = batches(topics);
  const totalPages = plan.profile.totalPagesOrSlides;
  const checkpoints: SummaryChunkCheckpoint[] = [];
  const progress = (stage: number, stageCode: SummaryProgressUpdate['stageCode'], progressPct: number, message: string) =>
    onProgress?.({ stage, stageCode, stageLabel: message, detailMessage: message, progressPct,
      totalPages, processedPages: totalPages, totalChunks: groups.length, completedChunks: checkpoints.length,
      documentProfile: plan.profile });
  progress(4, 'chunking_document', 24, topics.length + ' konu kaynaklarına göre ayrıldı.');
  let model = '';
  let failures = 0;
  const styles = { academic: 'Akıcı ders anlatımı', feynman: 'Sade sözcükler ve kısa açıklamalar', exam_focus: 'Sınavda ayırt edilmesi gereken ilişkiler' };
  const focus = video ? '' : preference.formats.map(f => formats[f]).join(', ');
  const style = video && settings.videoScenarioPlan ? styles[settings.videoScenarioPlan.narrationStyle] : '';
  progress(5, 'academic_analysis', 31, 'Kavramlar, örnekler ve formüller inceleniyor.');
  for (const [i, group] of groups.entries()) {
    signal?.throwIfAborted();
    const previous = opts.existingCheckpoints?.find(cp => cp.chunkIndex === i && cp.status === 'completed'
      && cp.sections.length === group.length && group.every((g, j) => cp.sections[j].heading === g.title && cp.sections[j].pageRange === g.ref));
    if (previous && previous.guideAssisted !== undefined) {
      checkpoints.push(previous);
      continue;
    }
    progress(6, 'writing_sections', 36 + Math.round(i * 36 / groups.length),
      (video ? 'Anlatım' : 'Özet') + ' hazırlanıyor · ' + (i + 1) + '/' + groups.length);
    const max = depth === 'short' ? 40 : depth === 'standard' ? 95 : 180;
    const res = preference.localOnly || failures >= 2 ? null : await analyze({
      materialType: 'summary', stage: 'analyze_chunk', course: bundle.course, noteTitle: bundle.title,
      summaryDepth: depth, pedagogicalStyle: settings.pedagogicalStyle, deepResearch: false,
      examMode: settings.examMode, minWordsPerSection: 10, maxWordsPerSection: max,
      targetSectionRange: String(group.length), fullOutlineHint: group.map(t => t.title),
      chunkMeta: { index: i, total: groups.length, pageRangeLabel: group.map(t => t.ref).join(' / ') },
      customPrompt: [
        'Başlık başına sırasıyla tek bölüm yaz. Türkçe tam cümlelerle önce tanımı, sonra ilişkiyi ve varsa istisnayı açıkla.',
        'Bölümlerdeki bilgilere sadık kal. Sayı, birim, işaret ve formülleri aynen aktar. Giriş, sohbet, tekrar, sınav tahmini ve dış örnek ekleme.',
        video ? 'Sesli okunacak kısa cümleler kullan. ' + style : '',
        focus ? 'Tekrar biçimleri: ' + focus : '', settings.examFocus, settings.customPrompt,
        ...(settings.videoScenarioPlan?.learningObjectives || []),
      ].filter(Boolean).join(' ').slice(0, 1400),
      noteContext: group.map((t, j) => ['# ' + (j + 1) + ' ' + t.title, t.focus && 'Odak: ' + t.focus, ...t.evidence].filter(Boolean).join('\n')).join('\n\n'),
    });
    signal?.throwIfAborted();
    const candidates = res?.sourceMode === 'ai' && Array.isArray(res.content.sections) ? res.content.sections : [];
    failures = candidates.length ? 0 : failures + 1;
    const items = group.map((topic, j) => {
      const candidate = candidates.find(c => c?.heading === topic.title) || candidates[j];
      return composeSection(topic, depth, typeof candidate?.content === 'string' ? candidate.content : '');
    });
    const assisted = items.filter(item => item.usedModel).length;
    if (assisted && res) model = res.model;
    const cp: SummaryChunkCheckpoint = {
      chunkIndex: i, totalChunks: groups.length, status: 'completed', headingHints: group.map(t => t.title),
      sections: items.map(item => item.section), keyPoints: [], keyTerms: [], teacherEmphasis: [],
      memorize: [], interpret: [], studyChecklist: [], attemptCount: res ? 1 : 0, updatedAt: new Date().toISOString(),
      guideAssisted: assisted, guideModel: assisted ? model : undefined,
    };
    checkpoints.push(cp);
    await opts.onCheckpoint?.(cp);
  }
  signal?.throwIfAborted();
  progress(7, 'merging_sections', 76, 'Bölümler ve kaynak işaretleri birleştiriliyor.');
  const sections = checkpoints.flatMap(c => c.sections).map((s, index) => ({ ...s, index }));
  const assisted = checkpoints.reduce((n, cp) => n + (cp.guideAssisted || 0), 0);
  const sourceMode = !assisted ? 'local' : assisted === sections.length ? 'ai' : 'fallback';
  const analyzedAt = new Date().toISOString();
  const notices = Array.from(new Set([...plan.profile.warnings, ...warnings]));
  if (sourceMode === 'fallback') notices.push('Bazı bölümler doğrudan kaynak cümlelerinden derlendi.');
  const first = sections.map(s => guideSentences(s.content)[0] || s.heading);
  const highlights = [...new Set([first[0], first[Math.floor(first.length / 2)], first[first.length - 1]])];
  const terms = sections.flatMap((s, i) => {
    const definition = guideSentences(s.content).find(t => /denir|tanımlan|ifade eder|gösterir|(?:[dt][ıiuü]r)[. ]/iu.test(t));
    return definition && s.heading.length <= 55 && !definition.startsWith(s.heading + ' (')
      ? [{ term: topics[i].title, definition }] : [];
  });
  progress(8, 'quality_check', 84, 'Kaynaklar ve tekrar sorularının cevapları kontrol ediliyor.');
  const practice = practiceQuestions(topics, video ? ['test'] : preference.formats);
  if (!video && preference.formats.some(f => !practice.some(p => p.format === f)))
    notices.push('Seçilen bazı soru türleri için notta yeterli metin yoktu.');
  progress(9, 'formatting_notes', 92, 'Çalışma notu düzenleniyor.');
  const content = sanitizeSummaryContent({
    overview: highlights.join(' '), sections,
    keyPoints: sections.flatMap(s => guideSentences(s.content).filter(t => /[=≤≥≈]|[−-]\d|%\d/.test(t)))
      .filter((s, i, all) => !highlights.includes(s) && all.indexOf(s) === i).slice(0, 6),
    practice, comparativeMatrix: video ? undefined : firstSourceTable(bundle.sources), keyTerms: terms, extractionNotices: notices, disciplineTag: bundle.course,
    sourceCourseBreakdown: bundle.sources.map(s => ({ sourceName: s.name, course: s.course || bundle.course, pagesOrSlides: s.pagesOrSlides })),
    documentProfile: plan.profile,
    metadata: { jobId, sourceMode, summaryDepth: depth, deepResearch: false, examMode: settings.examMode,
      analyzedAt, sourceIds: bundle.sources.map(s => s.id), sourceFingerprint: bundle.sourceFingerprint,
      isMultiCourse: bundle.isMultiCourse, analyzedCourses: bundle.sourceCourses, pdfReady: false,
      sourceStats: { sourceCount: bundle.sources.length, sectionCount: sections.length, wordCount: bundle.totalWords, pagesOrSlides: totalPages } },
  });
  let pdfBytes: Uint8Array | undefined;
  if (opts.buildPdfFn) {
    progress(10, 'building_pdf', 97, 'PDF hazırlanıyor.');
    pdfBytes = await opts.buildPdfFn(content, { title: bundle.title, course: bundle.course, createdAt: analyzedAt }).catch(() => undefined);
    if (content.metadata) content.metadata.pdfReady = Boolean(pdfBytes?.length);
  }
  signal?.throwIfAborted();
  return { content, model: model || checkpoints.find(c => c.guideModel)?.guideModel || 'EconNotes · Kaynak derlemesi',
    sourceMode, plan, checkpoints, pdfBytes };
}
