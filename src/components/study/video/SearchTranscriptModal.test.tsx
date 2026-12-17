import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { buildStudioContent, formatTime } from './sceneModel';
import { sentenceTime } from './playback';
import SearchTranscriptModal from './SearchTranscriptModal';

it('finds literal formula syntax once and seeks to the exact local sentence time', () => {
  const { scenes } = buildStudioContent({ guideVideo: true, scenes: [
    { title: 'Gelir', sentences: ['Tüketim gelire bağlıdır.'] },
    { title: 'Tüketim', sentences: ['Kullanılabilir gelir vergilerden sonra kalan gelirdir.', 'C = a + b(Y - T).'] },
  ] }, 'Makro');
  const jump = vi.fn();
  render(<SearchTranscriptModal scenes={scenes} onClose={vi.fn()} onJumpTo={jump} />);
  fireEvent.change(screen.getByLabelText('Ders metninde ara'), { target: { value: 'b(' } });
  const time = sentenceTime(scenes[1], 1);
  expect(screen.getByText(formatTime(scenes[0].durationSec + time))).toBeInTheDocument();
  fireEvent.click(screen.getByText('b('));
  expect(jump).toHaveBeenCalledWith(1, time);
});
