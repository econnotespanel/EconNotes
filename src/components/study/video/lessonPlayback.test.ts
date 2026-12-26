import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildStudioContent } from './sceneModel';
import { illustrationFor } from './lessonIllustration';
import { linearCheck, parseLinearLesson } from './linearLesson';
import {
  normalizeForTurkishSpeech,
  playSceneConversationally,
  selectVoicesForSpeakers,
  WARM_NARRATOR,
} from './speechEngine';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() } } }));
vi.mock('./vitsTurkishEngine', () => ({
  VITS_TURKISH_VOICES: [{ voiceId: 'tr_TR-eren-fluid', optionId: 'studio' }],
  synthesizeVitsTurkishTurn: async () => null,
}));

const guide = (sentences: string[]) =>
  buildStudioContent({ guideVideo: true, scenes: [{ title: 'Ders', sentences }] }, 'Ders').scenes[0];

describe('illustrated guide', () => {
  it('uses the actual signed slope and produces a unique two-stage solution', () => {
    const line = 'C = 80 + 0,75Y.';
    expect(illustrationFor(guide([line]), 0).kind).toBe('linear');
    expect(normalizeForTurkishSpeech(line)).toBe('ce eşittir 80 artı 0 virgül 75 çarpı ye.');
    const q = linearCheck(line, 2)!;
    expect(q.sceneIndex).toBe(2);
    const lesson = buildStudioContent({
      guideVideo: true, scenes: [{title: 'Tüketim', sentences: [line]}],
      examQuestions: [{question: 'Kayıtlı soru', options: ['A', 'B', 'C'], correctIndex: 1, hints: ['İpucu'], sceneIndex: 0}],
    }, 'Makro');
    expect(lesson.examQuestions[0].options).toContain('117,5 ve 22,5');
    expect(lesson.examQuestions[1].hints).toEqual(['İpucu']);
    expect(q.options[q.correctIndex]).toBe('117,5 ve 22,5');
    expect(new Set(q.options).size).toBe(4);
    expect(parseLinearLesson('Q = 200 − 2P')?.b).toBe(-2);
    expect(parseLinearLesson('Q = 200 − 2P + Z')).toBeNull();
    expect(parseLinearLesson('Q = 200 − 2P²')).toBeNull();
  });

  it('does not invent values or interpret a negative rate as a share', () => {
    const scene = guide(['Oran %12,5 olarak ölçüldü.', 'Getiri −%4 oldu.', 'Artış %140 oldu.']);
    expect(illustrationFor(scene, 0)).toMatchObject({ kind: 'ratio', value: 12.5 });
    expect(illustrationFor(scene, 1).kind).not.toBe('ratio');
    expect(illustrationFor(scene, 2).kind).not.toBe('ratio');
    expect(scene.diagram.nodes.every((n) => n.value === undefined)).toBe(true);
  });

  it('checks related claims against one chapter instead of mixing unrelated words', () => {
    const sentences = ['Gelir yükseldiğinde tüketim artar.', 'Gelir yükseldiğinde tasarruf artar.'];
    const studio = buildStudioContent(
      {
        guideVideo: true,
        scenes: [{ title: 'Gelir', sentences }],
        examQuestions: [
          {
            question: '_____ yükseldiğinde tüketim artar.',
            options: ['Gelir', 'Okyanus', 'Banka'],
            correctIndex: 0,
            sceneIndex: 0,
          },
        ],
      },
      'Makro',
    );
    expect(studio.examQuestions).toHaveLength(1);
    const q = studio.examQuestions[0];
    expect(q.explanation).toContain(sentences[0]);
    expect(q.explanation).toContain(sentences[1]);
    expect(q.options).not.toContain('Okyanus');
    expect(q.options[q.correctIndex]).toBe('Yalnız I');
  });

  it('distinguishes vertical monetary supply from a product market', () => {
    const money = guide(['Para arzı dikey, para talebi ise negatif eğimlidir.']);
    expect(illustrationFor(money, 0).kind).toBe('money');
    expect(illustrationFor(guide(['Arz ve talep kesişir.']), 0).kind).toBe('market');
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup(localOnly = false, muted = false) {
  vi.useFakeTimers();
  const onVoiceUnavailable = vi.fn();
  const onComplete = vi.fn();
  const onBoundaryProgress = vi.fn();
  const stop = playSceneConversationally({
    scene: guide(['Kısa örnek cümle.']),
    startChar: 8,
    playbackSpeed: 1,
    muted,
    volume: 1,
    pauseOnVoiceFailure: true,
    preferCloudNeural: false,
    assignments: selectVoicesForSpeakers([], WARM_NARRATOR, undefined, localOnly),
    onVoiceUnavailable,
    onComplete,
    onBoundaryProgress,
    onBreathPause: vi.fn(),
  });
  return { stop, onVoiceUnavailable, onComplete, onBoundaryProgress };
}

function stubVoices() {
  const speak = vi.fn();
  const cancel = vi.fn();
  const local = { name: 'Tolga Desktop', lang: 'tr-TR', localService: true, voiceURI: 'local' };
  const online = { name: 'Online', lang: 'tr-TR', localService: false, voiceURI: 'cloud' };
  vi.stubGlobal('speechSynthesis', { getVoices: () => [online, local], speak, cancel });
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      constructor(public text: string) {}
    },
  );
  return { speak, cancel, local };
}

describe('video narration', () => {
  it('pauses without silently completing when synthesis is unavailable', async () => {
    vi.stubGlobal('speechSynthesis', undefined);
    const p = setup();
    await vi.advanceTimersByTimeAsync(15000);
    expect(p.onVoiceUnavailable).toHaveBeenCalledTimes(1);
    expect(p.onComplete).not.toHaveBeenCalled();
    p.stop();
  });
  it('supports explicitly muted playback without any speech API', async () => {
    vi.stubGlobal('speechSynthesis', undefined);
    const p = setup(true, true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(p.onComplete).toHaveBeenCalledTimes(1);
    expect(p.onVoiceUnavailable).not.toHaveBeenCalled();
    p.stop();
  });
  it('resumes at the current word, advances without word events and respects local-only mode', async () => {
    const { speak, local } = stubVoices();
    const p = setup(true);
    await vi.advanceTimersByTimeAsync(1);
    const utter = speak.mock.calls[0][0];
    expect(utter.voice).toBe(local);
    expect(utter.text).toBe('örnek cümle.');
    utter.onstart();
    expect(p.onBoundaryProgress).toHaveBeenCalledWith(0, 5, false);
    await vi.advanceTimersByTimeAsync(300);
    expect(p.onBoundaryProgress.mock.lastCall![1]).toBeGreaterThan(5);
    utter.onend();
    await vi.advanceTimersByTimeAsync(500);
    expect(p.onComplete).toHaveBeenCalledTimes(1);
    p.stop();
  });
  it('retries with a local voice, then reports an unresponsive engine once', async () => {
    const { speak, local } = stubVoices();
    const p = setup();
    await vi.advanceTimersByTimeAsync(9000);
    expect(speak).toHaveBeenCalledTimes(2);
    expect(speak.mock.calls[1][0].voice).toBe(local);
    expect(p.onVoiceUnavailable).toHaveBeenCalledTimes(1);
    expect(p.onComplete).not.toHaveBeenCalled();
    p.stop();
  });
  it('ignores stale events after seeking or closing a lesson', async () => {
    const { speak, cancel } = stubVoices();
    const p = setup();
    await vi.advanceTimersByTimeAsync(1);
    p.stop();
    speak.mock.calls[0][0].onend();
    await vi.advanceTimersByTimeAsync(10000);
    expect(cancel).toHaveBeenCalledOnce();
    expect(p.onComplete).not.toHaveBeenCalled();
    expect(p.onVoiceUnavailable).not.toHaveBeenCalled();
  });
});
