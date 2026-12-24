import type { CoachMode, QuizQuestion, StudyContentPayload, StudyMaterial } from '@/types/study';
import { routedAskCoach } from './neural/engineRouter';

export type CoachMaterial = Pick<StudyMaterial, 'id' | 'title' | 'course' | 'material_type' | 'content'>;
export type CoachTurn = { role: 'user' | 'assistant'; content: string; meta?: string };
export type Focus = { title: string; text: string; hint?: string; explanation?: string; locked?: boolean };
export type Prompt = { id: number; text: string; mode?: CoachMode; focus?: Focus };

export function questionFocus(q: QuizQuestion, show: boolean, chosen?: number): Focus {
  const choice = chosen !== undefined && q.options?.[chosen];
  const correct = q.options?.[q.correctIndex ?? -1] || q.sampleAnswer;
  return {
    title: q.topic || 'Seçili soru',
    text: [
      q.question,
      ...(q.options || []).map((o, i) => String.fromCharCode(65 + i) + ') ' + o),
      choice && 'Öğrencinin seçimi: ' + choice,
    ]
      .filter(Boolean)
      .join('\n'),
    locked: !show,
    hint: q.hints?.[0],
    explanation: show
      ? [correct && 'Yanıt: ' + correct, q.explanation].filter(Boolean).join('\n')
      : undefined,
  };
}

function context(m: CoachMaterial, focus?: Focus): StudyContentPayload {
  if (focus)
    return {
      overview: [focus.title, focus.text, focus.hint, !focus.locked && focus.explanation]
        .filter(Boolean)
        .join('\n')
        .slice(0, 11500),
    };
  const c = m.content;
  if (m.material_type === 'quiz')
    return {
      overview: 'Soruları çözmeden önce ipucu ver.',
      questions: c.questions
        ?.slice(0, 16)
        .map((q) => ({ type: q.type, question: q.question, options: q.options })),
    };
  return {
    overview: c.overview?.slice(0, 3500),
    keyPoints: c.keyPoints?.slice(0, 15),
    sections: c.sections
      ?.slice(0, 18)
      .map((s) => ({ heading: s.heading, content: s.content.slice(0, 1500) })),
    cards: c.cards?.slice(0, 20),
    videoScript: c.videoScript?.slice(0, 6500),
  };
}

function localTip(focus?: Focus) {
  if (focus?.locked)
    return (
      focus.hint ||
      'Önce sorudaki verilenleri ve istenen sonucu ayır. Hangi varsayım değişirse seçtiğin seçenek geçersiz olur?'
    );
  const passage = focus?.explanation || focus?.text;
  return passage
    ? 'İlgili bölüm\n\n' +
        passage.slice(0, 600) +
        '\n\nBu çıkarım hangi koşula dayanıyor? Koşulu değiştirip sonucun yönünü yeniden kontrol et.'
    : '';
}
export async function askFocusedCoach(
  material: CoachMaterial,
  focus: Focus | undefined,
  history: CoachTurn[],
  mode: CoachMode,
  onToken: (text: string) => void,
  signal: AbortSignal,
): Promise<CoachTurn> {
  let timer: ReturnType<typeof setTimeout>;
  const stop = () => {
    if (signal.aborted) throw new DOMException('İptal edildi', 'AbortError');
  };
  try {
    stop();
    const messages = history
      .slice(-10)
      .map(({ role, content }) => ({ role, content: content.slice(0, 7000) }));
    const last = messages[messages.length - 1];
    if (focus?.locked && last)
      last.content =
        'Henüz yanıtlanmamış soru. Doğru seçeneği veya sonucu söylemeden yalnızca bir ipucu ve bir yönlendirici soru ver.\n' +
        last.content;
    const res = await Promise.race([
      routedAskCoach({
        materialTitle: material.title.slice(0, 300),
        course: material.course?.slice(0, 160) || undefined,
        materialType: material.material_type,
        materialContent: context(material, focus),
        messages,
        coachMode: focus?.locked ? 'socratic' : mode,
        onToken: (s) => {
          if (!signal.aborted) onToken(s);
        },
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), 35000);
      }),
    ]);
    stop();
    if (
      !res.reply?.trim() ||
      res.reply.trim() === 'Yanıt üretilemedi.' ||
      ((res.model.includes('Pasaj Tarayıcı') || res.model === 'Yerel Gizlilik Modu') && focus)
    )
      throw new Error('empty');
    return { role: 'assistant', content: res.reply.trim(), meta: res.model };
  } catch {
    stop();
    const tip = localTip(focus);
    return {
      role: 'assistant',
      content: tip || 'Koça şu anda ulaşılamıyor. Bağlantını kontrol edip tekrar dene.',
      meta: tip ? 'AI bağlantısı yok · Yerel çalışma desteği' : 'Yanıt alınamadı',
    };
  } finally {
    clearTimeout(timer!);
  }
}
