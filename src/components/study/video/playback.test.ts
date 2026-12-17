import { afterEach, describe, expect, it, vi } from 'vitest';
import { isCreationRequest, parseStudyRequest } from '@/lib/studyRequest';
import { buildStudioContent, positionFromElapsed } from './sceneModel';
import { loadCursor, locateTime, saveCursor, sentenceTime, wordStart } from './playback';
import { playSceneConversationally, selectVoicesForSpeakers, WARM_NARRATOR } from './speechEngine';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));

const lines = ['Gelir arttığında tüketim değişir.', 'Harcanmayan gelir tasarrufa ayrılır.', 'Örnek bir hesaplama yapalım.'];
const [scene] = buildStudioContent({
  guideVideo: true, scenes: [{ title: 'Gelir', sentences: lines }],
}, 'Gelir', 'Makro').scenes;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  localStorage.removeItem('cursor');
});

describe('video timeline', () => {
  it('accepts the module name as a standalone request after upload', () => {
    for (const input of ['Videolu Çalışma', 'Videolu ders', 'Sesli anlatım']) {
      expect(isCreationRequest(input)).toBe(true);
      expect(parseStudyRequest(input).outputs).toEqual(['video']);
    }
  });

  it('does not fabricate content for an empty or damaged saved lesson', () => {
    for (const sentences of [[], ['aB~ bC~ cD~ eF~ dE~ fG~ gH~ hI~ iJ~ jK~ kL~']]) {
      const result = buildStudioContent({ guideVideo: true, scenes: [{ sentences }] }, 'Makro');
      expect(result.scenes).toHaveLength(0);
    }
  });

  it('retains the remainder across boundaries in either direction', () => {
    const offsets = [0, 3, 8, 12];
    expect(locateTime(offsets, 18, 1 + 10)).toEqual({ index: 2, time: 3 });
    expect(locateTime(offsets, 18, 16 - 10)).toEqual({ index: 1, time: 3 });
    expect(locateTime(offsets, 18, 8)).toEqual({ index: 2, time: 0 });
    expect(locateTime(offsets, 18, -2)).toEqual({ index: 0, time: 0 });
    expect(locateTime(offsets, 18, 30)).toEqual({ index: 3, time: 6 });
  });

  it('search, transcript and engine use the same sentence boundaries', () => {
    lines.forEach((line, i) => {
      for (const offset of [0, 3, line.length]) {
        const pos = positionFromElapsed(scene, sentenceTime(scene, i, offset));
        expect(pos.sentenceIndex).toBe(i);
        expect(pos.charInSentence).toBeCloseTo(offset);
      }
    });
    expect(wordStart(lines[1], 15)).toBe(lines[1].indexOf('gelir'));
  });

  it('resumes without saving the text and clears progress at lesson end', () => {
    saveCursor('cursor', 0, 2.5, false);
    expect(loadCursor('cursor', [scene])).toEqual({ index: 0, time: 2.5 });
    expect(localStorage.getItem('cursor')).not.toContain('Gelir');
    saveCursor('cursor', 0, scene.durationSec, true);
    expect(localStorage.getItem('cursor')).toBeNull();
    for (const bad of ['{', '{"index":0,"time":9999}', '{"index":-2,"time":3}']) {
      localStorage.setItem('cursor', bad);
      expect(loadCursor('cursor', [scene])).toEqual({ index: 0, time: 0 });
    }
  });
});

function play(muted = true) {
  const progress = vi.fn(), completed = vi.fn(), unavailable = vi.fn();
  const stop = playSceneConversationally({
    scene, muted, playbackSpeed: 1, volume: 1, startSentenceIndex: 2, startChar: 10,
    assignments: selectVoicesForSpeakers([], WARM_NARRATOR, undefined, true),
    onBoundaryProgress: progress, onBreathPause: vi.fn(), onComplete: completed, onVoiceUnavailable: unavailable,
  });
  return { progress, completed, stop, unavailable };
}

function fakeVoice(stalled = false) {
  const voice = { name: 'Yelda', voiceURI: 'Yelda', lang: 'tr-TR', localService: true };
  const speak = vi.fn(utter => { if (!stalled) utter.onstart(); });
  vi.stubGlobal('speechSynthesis', { speak, getVoices: () => [voice], cancel: vi.fn(), speaking: false });
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
  return speak;
}

describe('video voice and caption recovery', () => {
  it('a muted seek into the second sentence of a block starts there and completes once', async () => {
    vi.useFakeTimers();
    const { progress, completed, stop } = play();
    await vi.advanceTimersByTimeAsync(3500);
    expect(progress.mock.calls[0]).toEqual([2, 10, false]);
    expect(progress.mock.calls.every(([i, c]) => i === 2 && c >= 10)).toBe(true);
    expect(completed).toHaveBeenCalledTimes(1);
    expect(invoke).not.toHaveBeenCalled();
    stop();
  });

  it('does not replay the entire sentence or keep speaking after cancellation', async () => {
    vi.useFakeTimers();
    const speak = fakeVoice();
    const { stop, progress, completed } = play(false);
    await vi.advanceTimersByTimeAsync(500);
    const utter = speak.mock.calls[0][0];
    expect(utter.text).toBe('hesaplama yapalım.');
    expect(utter.voice.name).toBe('Yelda');
    expect(progress.mock.calls.at(-1)?.[1]).toBeGreaterThan(10);
    stop();
    const count = progress.mock.calls.length;
    utter.onend();
    await vi.advanceTimersByTimeAsync(10000);
    expect(progress).toHaveBeenCalledTimes(count);
    expect(completed).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('recovers when speech synthesis never sends start, end or error', async () => {
    vi.useFakeTimers();
    const speak = fakeVoice(true);
    const { stop, completed, unavailable } = play(false);
    await vi.advanceTimersByTimeAsync(8000);
    expect(unavailable).toHaveBeenCalledTimes(1);
    expect(completed).toHaveBeenCalledTimes(1);
    speak.mock.calls[0][0].onend();
    await vi.advanceTimersByTimeAsync(1500);
    expect(completed).toHaveBeenCalledTimes(1);
    expect(invoke).not.toHaveBeenCalled();
    stop();
  });
});
