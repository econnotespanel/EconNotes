import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import NeuralVideoStudio from '../neural/NeuralVideoStudio';
import { renderStage } from './renderStage';
import { buildStudioContent } from './sceneModel';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
vi.mock('../neural/NeuralCoachPanel', () => ({ CoachDrawer: () => null }));
vi.mock('@/lib/studyCoachFocus', () => ({ questionFocus: vi.fn() }));

const content = {
  guideVideo: true, guideLocal: true, guideVoice: 'warm',
  scenes: [{ title: 'Tüketim', sentences: ['C = 80 + 0,75Y.', 'Gelir yükseldiğinde tüketim artar.'] }],
};

function testCanvas(words: string[]) {
  return new Proxy({
    fillText: (s: string) => words.push(s),
    measureText: (s: string) => ({ width: s.length * 16 }),
    createLinearGradient: () => ({addColorStop: vi.fn()}),
    createRadialGradient: () => ({addColorStop: vi.fn()}),
  }, {get: (obj, key) => Reflect.get(obj, key) ?? (() => {})}) as unknown as CanvasRenderingContext2D;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it('switches to the worked board, pauses on failure and asks before advancing silently', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(testCanvas([]));
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.stubGlobal('speechSynthesis', undefined);
  render(<NeuralVideoStudio material={{
    id: 'check', material_type: 'video', title: 'Tüketim', course: 'İktisat', created_at: '', content,
  }} />);
  const board = screen.getByLabelText('Çözümlü tahta');
  fireEvent.click(board);
  expect(board).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByLabelText('Video Dersi Başlat'));
  expect(await screen.findByRole('alert')).toHaveTextContent('duraklatıldı');
  fireEvent.click(screen.getByText('Tekrar dene'));
  expect(await screen.findByRole('alert')).toHaveTextContent('duraklatıldı');
  const timeline = screen.getByLabelText('Video Zaman Çizelgesi') as HTMLInputElement;
  expect(timeline.valueAsNumber).toBeCloseTo(0, 5);
  fireEvent.click(screen.getByText('Altyazıyla devam et'));
  await waitFor(() => expect(timeline.valueAsNumber).toBeGreaterThan(0.1));
  expect(invoke).not.toHaveBeenCalled();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('draws the worked calculation and returns to the interactive chart', () => {
  const scene = buildStudioContent(content, 'Tüketim').scenes[0];
  const words: string[] = [];
  const ctx = testCanvas(words);
  for (const layoutMode of ['worked', 'standard', 'whiteboard', 'focus'] as const) {
    words.length = 0;
    renderStage(ctx, {
      scene, sceneIndex: 0, sceneCount: 1, progress: 0.4, overall: 0.4, sceneTime: 2,
      sentenceIndex: 0, charInSentence: 13, activeSpeaker: 'Deniz', playing: true, poster: false, now: 100,
      courseLabel: 'İktisat', showSubtitles: true, viseme: 'rest', mouthOpen: 0, inBreathPause: false, layoutMode,
    });
    if (layoutMode === 'worked') expect(words).toEqual(expect.arrayContaining(['C = 117,5', 'ΔC = 22,5']));
    if (layoutMode === 'standard') expect(words).toContain('C = 80 + 0,75Y');
  }
});
