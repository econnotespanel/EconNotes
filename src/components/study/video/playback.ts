import type { StudioScene } from './sceneModel';

export function locateTime(offsets: number[], duration: number, target: number) {
  const at = Math.max(0, Math.min(duration, Number.isFinite(target) ? target : 0));
  let index = Math.max(0, offsets.length - 1);
  while (index > 0 && offsets[index] > at) index--;
  return { index, time: at - (offsets[index] || 0) };
}

// Exact inverse of positionFromElapsed, including minimum durations and speaker pauses.
export function sentenceTime(scene: StudioScene, index: number, char = 0) {
  const offset = (scene.sentenceOffsets[index] || 0) + char;
  return scene.durationSec * Math.min(1, Math.max(0, offset / Math.max(1, scene.totalChars)));
}

export function wordStart(line: string, char: number) {
  let i = Math.max(0, Math.min(line.length - 1, Math.floor(char)));
  while (i > 0 && !/\s/.test(line[i - 1])) i--;
  return i;
}

export function loadCursor(key: string, scenes: StudioScene[]) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (saved && Number.isInteger(saved.index) && Number.isFinite(saved.time) &&
        saved.time >= 0 && saved.time < scenes[saved.index]?.durationSec) {
      return { index: saved.index as number, time: saved.time as number };
    }
  } catch { /* Private browsing may block storage. */ }
  return { index: 0, time: 0 };
}

export function saveCursor(key: string, index: number, time: number, finished: boolean) {
  try {
    if (finished || (!index && time < 0.5)) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify({ index, time }));
  } catch { /* Playback works without persistence. */ }
}
