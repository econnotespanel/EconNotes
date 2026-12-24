import { scopeStudySources } from './studyReading';
import { sanitizeSummaryContent } from './academicTextSanitizer';
import { buildGuideTopics, composeSection, formats, firstSourceTable, guideSentences, overviewLine, orderChapters, practiceQuestions, type Topic } from './studyGuide';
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
  const checkAborted = () => {
    if (signal?.aborted) throw signal.reason || new DOMException('Analiz durduruldu.', 'AbortError');
  };
  checkAborted();
  const video = settings.materialType === 'video';
  const depth = settings.summaryDepth;
  const preference = settings.guide!;
  const request = preference.request;
  const sources = request ? scopeStudySources(bundle.sources, request.instruction) : bundle.sources;
  const { topics: raw, warnings } = buildGuideTopics(sources, depth, video, request);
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
    checkAborted();
    const previous = opts.existingCheckpoints?.find(cp => cp.chunkIndex === i && cp.status === 'completed'
      && cp.sections.length === group.length && group.every((g, j) => {
        const saved = cp.sections[j];
        const lines = guideSentences(saved.content);
        return saved.heading === g.title && saved.pageRange === g.ref && lines.length > 0
          && lines.every(line => g.evidence.includes(line))
          && (saved.takeaways || []).every(t => g.evidence.some(line => t.endsWith(' · ' + line)));
      }));
    if (previous && previous.guideAssisted !== undefined) {
      checkpoints.push(previous);
      continue;
    }
    progress(6, 'writing_sections', 36 + Math.round(i * 36 / groups.length),
      (video ? 'Anlatım' : 'Özet') + ' hazırlanıyor · ' + (i + 1) + '/' + groups.length);
    const max = depth === 'short' ? 40 : depth === 'standard' ? 95 : 320;
    const res = preference.localOnly || failures >= 2 ? null : await analyze({
      materialType: 'summary', stage: 'analyze_chunk', course: bundle.course, noteTitle: bundle.title,
      summaryDepth: depth, pedagogicalStyle: settings.pedagogicalStyle, deepResearch: false,
      examMode: settings.examMode, minWordsPerSection: 10, maxWordsPerSection: max,
      targetSectionRange: String(group.length), fullOutlineHint: group.map(t => t.title),
      chunkMeta: { index: i, total: groups.length, pageRangeLabel: group.map(t => t.ref).join(' / ') },
      disciplineGuidance: 'Her başlık altında cümleler K1, K2 gibi etiketlidir. Öğrencinin çalışma amacına uygun temel bilgileri seç. Her bölümün takeaways dizisinde en önemli cümlelerin sadece etiketlerini önem sırasına göre ver. Başlıklar arasında etiket taşıma.',
      customPrompt: [
        settings.customPrompt || 'Kaynaktaki tanımı, koşulu, gerekçeyi, örneği ve istisnayı varsa koru.',
        video ? 'Sesli okumaya uygun cümleler. ' + style : '',
        focus ? 'Soru türleri: ' + focus : '', settings.examFocus,
        ...(settings.videoScenarioPlan?.learningObjectives || []),
      ].filter(Boolean).join(' ').slice(0, 500),
      noteContext: group.map((t, j) => ['# ' + (j + 1) + ' ' + t.title, t.focus && 'Odak: ' + t.focus, ...t.evidence.map((line, i) => '[K' + (i + 1) + '] ' + line)].filter(Boolean).join('\n')).join('\n\n'),
    });
    checkAborted();
    const candidates = res?.sourceMode === 'ai' && Array.isArray(res.content.sections) ? res.content.sections : [];
    failures = candidates.length ? 0 : failures + 1;
    const items = group.map((topic, j) => {
      const candidate = candidates.find(c => c?.heading === topic.title) || candidates[j];
      // The model selects evidence. Only original passages can reach notes, questions and narration.
      const refs: unknown[] = Array.isArray(candidate?.takeaways) ? candidate.takeaways : [];
      const facts = refs.flatMap(key => {
        const id = typeof key === 'string' && key.trim().match(/^\[?K([1-9]\d?)\]?$/);
        return id && topic.evidence[Number(id[1]) - 1] ? [topic.evidence[Number(id[1]) - 1]] : [];
      });
      const exact = typeof candidate?.content === 'string' ? candidate.content : '';
      return composeSection(topic, depth, [...facts, exact].join('\n'));
    });
    const assisted = items.filter(item => item.usedModel).length;
    if (assisted && res) model = res.model;
    const cp: SummaryChunkCheckpoint = {
      chunkIndex: i, totalChunks: groups.length, status: 'completed', headingHints: group.map(t => t.title),
      sections: items.map(item => item.section), keyPoints: items.map(item => item.highlight), keyTerms: [], teacherEmphasis: [],
      memorize: [], interpret: [], studyChecklist: [], attemptCount: res ? 1 : 0, updatedAt: new Date().toISOString(),
      guideAssisted: assisted, guideModel: assisted ? model : undefined,
    };
    checkpoints.push(cp);
    await opts.onCheckpoint?.(cp);
  }
  checkAborted();
  progress(7, 'merging_sections', 76, 'Bölümler ve kaynak işaretleri birleştiriliyor.');
  const sections = checkpoints.flatMap(c => c.sections).map((s, index) => ({ ...s, index }));
  const assisted = checkpoints.reduce((n, cp) => n + (cp.guideAssisted || 0), 0);
  const sourceMode = !assisted ? 'local' : assisted === sections.length ? 'ai' : 'fallback';
  const analyzedAt = new Date().toISOString();
  const notices = Array.from(new Set([...plan.profile.warnings, ...warnings]));
  // Preserve the source order in the full notes, but feature the passages selected
  // for this student's goal in the overview. Revalidate resumed checkpoints.
  const first = checkpoints.flatMap(cp => cp.sections.map((section, i) => {
    const lines = guideSentences(section.content);
    return overviewLine(lines, cp.guideAssisted ? cp.keyPoints[i] : undefined);
  })).filter((s): s is string => !!s);
  if (!first.length) first.push(...sections.map(s => s.heading));
  const highlights = [...new Set(first.length <= 8 ? first : Array.from({ length: 8 },
    (_, i) => first[Math.round(i * (first.length - 1) / 7)]))];
  const terms = sections.flatMap((s, i) => {
    const definition = guideSentences(s.content).find(t => /denir|tanımlan|ifade eder|gösterir|(?:[dt][ıiuü]r)[. ]/iu.test(t));
    return definition && s.heading.length <= 55 && !definition.startsWith(s.heading + ' (')
      ? [{ term: topics[i].title, definition }] : [];
  });
  progress(8, 'quality_check', 84, 'Kaynaklar ve tekrar sorularının cevapları kontrol ediliyor.');
  const practice = practiceQuestions(topics, video ? ['test'] : preference.formats, video ? undefined : request?.questionCount, settings.difficulty);
  if (!video && request?.outputs.includes('questions') && practice.length < request.questionCount) {
    notices.push('Notta ' + request.questionCount + ' ayrı soru için yeterli içerik yok. ' + practice.length + ' soru hazırlanabildi.');
  }
  if (!video && preference.formats.some(f => !practice.some(p => p.format === f)))
    notices.push('Seçilen bazı soru türleri için notta yeterli metin yoktu.');
  progress(9, 'formatting_notes', 92, 'Çalışma notu düzenleniyor.');
  const content = sanitizeSummaryContent({
    overview: highlights.join(' '), sections,
    keyPoints: sections.flatMap(s => guideSentences(s.content).filter(t => /[=≤≥≈]|[−-]\d|%\d/.test(t)))
      .filter((s, i, all) => !highlights.includes(s) && all.indexOf(s) === i).slice(0, 6),
    practice, comparativeMatrix: video || request?.exclusive ? undefined : firstSourceTable(sources), keyTerms: terms, extractionNotices: notices, disciplineTag: bundle.course,
    sourceCourseBreakdown: sources.map(s => ({ sourceName: s.name, course: s.course || bundle.course, pagesOrSlides: s.pagesOrSlides })),
    documentProfile: plan.profile,
    metadata: { jobId, sourceMode, summaryDepth: depth, deepResearch: false, examMode: settings.examMode,
      analyzedAt, sourceIds: bundle.sources.map(s => s.id), sourceFingerprint: bundle.sourceFingerprint,
      isMultiCourse: bundle.isMultiCourse, analyzedCourses: bundle.sourceCourses, pdfReady: false,
      sourceStats: { sourceCount: bundle.sources.length, sectionCount: sections.length, wordCount: bundle.totalWords, pagesOrSlides: totalPages } },
  });
  if (request && !video) {
    const { attachStudyPack } = await import('./studyLesson');
    attachStudyPack(content, request, bundle.title, preference.localOnly);
  }
  let pdfBytes: Uint8Array | undefined;
  if (opts.buildPdfFn) {
    progress(10, 'building_pdf', 97, 'PDF hazırlanıyor.');
    pdfBytes = await opts.buildPdfFn(content, { title: bundle.title, course: bundle.course, createdAt: analyzedAt }).catch(() => undefined);
    if (content.metadata) content.metadata.pdfReady = Boolean(pdfBytes?.length);
  }
  checkAborted();
  return { content, model: model || checkpoints.find(c => c.guideModel)?.guideModel || 'EconNotes · Kaynak derlemesi',
    sourceMode, plan, checkpoints, pdfBytes };
}
