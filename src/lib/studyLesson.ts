import { teachSection, teachingLines } from './studyNarration';
import { factRole, guideSentences } from './studyGuide';
import type { StudyContentPayload, StudyRequest, SummaryContent, VideoScenarioPlan } from '@/types/study';

// One transcript feeds the canvas, subtitles, search, speech and saved material.
export function lessonFromGuide(summary: SummaryContent, plan: VideoScenarioPlan | undefined, title: string, localOnly: boolean, request?: StudyRequest): StudyContentPayload {
  const scenes = summary.sections.flatMap((section, index) => {
    const chapter = plan?.chapters[index];
    const lines = guideSentences(section.content);
    if (!lines.length) return [];
    const visual = chapter?.diagramType && !['visual', 'curve'].includes(chapter.diagramType)
      ? chapter.diagramType : lines.some(s => factRole(s) === 'Ayrım') ? 'comparison'
      : lines.some(s => /önce|sonra|ardından|aşama|adım/iu.test(s)) ? 'timeline' : 'structure';
    const { sentences, labels, recall } = teachSection(section.heading, lines, factRole,
      plan?.narrationStyle || 'feynman', request?.videoDepth === 'short');
    return [{
      title: section.heading, narration: sentences.join(' '), sentences, visual,
      labels, recall,
      ref: section.pageRange || '', keyTakeaways: lines,
      keyTerms: (summary.keyTerms || []).filter(t => t.term === section.heading),
    }];
  });
  if (!scenes.length) throw new Error('Videolu özet için okunabilir bir bölüm bulunamadı.');
  const keyFacts = scenes.map(s => s.keyTakeaways[0]);
  const examQuestions = (summary.practice || []).flatMap(q => {
    if (!q.options?.length) return [];
    const correctIndex = q.options.findIndex(o => o.toLocaleLowerCase('tr-TR') === q.answer.toLocaleLowerCase('tr-TR'));
    if (correctIndex < 0) return [];
    return [{ question: q.prompt, correctIndex, options: q.options, hints: q.hints, explanation: (q.solution || q.answer) + ' · ' + q.ref,
      sceneIndex: Math.max(0, scenes.findIndex(s => s.ref === (q.sectionRef || q.ref))) }];
  });
  return {
    guideVideo: true, guideLocal: localOnly, guideVoice: request?.voice || 'warm', guidePace: plan?.speechPace || request?.pace || 'normal',
    videoTitle: plan?.lessonTitle || title, outline: summary.overview, scenes, keyFacts, examQuestions,
    videoScript: scenes.map(s => s.narration).join('\n\n'), metadata: summary.metadata,
    extractionNotices: summary.extractionNotices,
  };
}

// Keep one persisted result, including the playable lesson, so reopening it never
// triggers a second AI job or depends on which notebook is currently selected.
export function attachStudyPack(summary: SummaryContent, request: StudyRequest, title: string, localOnly: boolean) {
  const pack: NonNullable<SummaryContent['studyPack']> = { outputs: request.outputs };
  if (request.outputs.includes('video')) {
    const maxScenes = request.videoDepth === 'short' ? 6 : request.videoDepth === 'standard' ? 12 : 24;
    const maxLines = request.videoDepth === 'short' ? 2 : request.videoDepth === 'standard' ? 4 : 8;
    const all = summary.sections;
    const chosen = all.length <= maxScenes ? all : Array.from({ length: maxScenes },
      (_, i) => all[Math.round(i * (all.length - 1) / (maxScenes - 1))]);
    const sections = chosen.map(section => {
      const lines = guideSentences(section.content);
      return { ...section, content: teachingLines(lines, maxLines).join('\n') };
    });
    const refs = new Set(sections.map(s => s.pageRange));
    pack.video = lessonFromGuide({ ...summary, sections, practice: summary.practice?.filter(q => refs.has(q.sectionRef || q.ref)) },
      undefined, title, localOnly, request);
  }
  summary.studyPack = pack;
}
