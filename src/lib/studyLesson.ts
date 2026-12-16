import { guideSentences } from './studyGuide';
import type { StudyContentPayload, SummaryContent, VideoScenarioPlan } from '@/types/study';

// One transcript feeds the canvas, subtitles, search, speech and saved material.
export function lessonFromGuide(summary: SummaryContent, plan: VideoScenarioPlan | undefined, title: string, localOnly: boolean): StudyContentPayload {
  const scenes = summary.sections.flatMap((section, index) => {
    const chapter = plan?.chapters[index];
    const lines = guideSentences(section.content);
    if (!lines.length) return [];
    const visual = chapter?.diagramType === 'curve' ? 'visual' : chapter?.diagramType || 'visual';
    const sentences: string[] = [];
    for (const line of lines) {
      // Split at word boundaries for two-line captions, never slice numbers or operators.
      let part = '';
      for (const word of line.split(/\s+/)) {
        if (part && part.length + word.length > 128) {
          sentences.push(part);
          part = '';
        }
        part = part ? part + ' ' + word : word;
      }
      if (part) sentences.push(part);
    }
    return [{
      title: section.heading, narration: sentences.join(' '), sentences, visual,
      labels: sentences.map((s, i) => /[=≤≥≈]/.test(s) ? 'Bağıntı' : i === 0 ? 'Ana fikir' : 'Açıklama'),
      ref: section.pageRange || '', keyTakeaways: lines,
      keyTerms: (summary.keyTerms || []).filter(t => t.term === section.heading),
    }];
  });
  if (!scenes.length) throw new Error('Videolu özet için okunabilir bir bölüm bulunamadı.');
  const keyFacts = scenes.map(s => s.keyTakeaways[0]);
  const examQuestions = (summary.practice || []).flatMap(q => {
    if (!q.options?.length) return [];
    const correctIndex = q.options.indexOf(q.answer.toLocaleLowerCase('tr-TR'));
    if (correctIndex < 0) return [];
    return [{ question: q.prompt, correctIndex, options: q.options, explanation: q.answer + ' · ' + q.ref,
      sceneIndex: Math.max(0, scenes.findIndex(s => s.ref === q.ref)) }];
  });
  return {
    guideVideo: true, guideLocal: localOnly, guidePace: plan?.speechPace || 'normal',
    videoTitle: plan?.lessonTitle || title, outline: summary.overview, scenes, keyFacts, examQuestions,
    videoScript: scenes.map(s => s.narration).join('\n\n'), metadata: summary.metadata,
    extractionNotices: summary.extractionNotices,
  };
}
