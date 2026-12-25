import { memo, useEffect, useRef } from 'react';
import type { StudioScene } from './sceneModel';
import { direction, renderArtwork } from './lessonArtwork';

export const LessonPreview = memo(function LessonPreview({ scene }: { scene: StudioScene }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.clearRect(0, 0, 228, 148);
    ctx.translate(21, 11);
    ctx.scale(0.19, 0.18);
    renderArtwork(ctx, { scene, poster: true, sentenceIndex: 0 }, direction(scene).kind, 0.8, 1);
    ctx.restore();
  }, [scene]);
  return (
    <canvas
      ref={canvas}
      aria-hidden
      width={228}
      height={148}
      className="w-[74px] shrink-0 rounded-lg bg-gradient-to-tr from-[#14295f] to-[#122044] ring-1 ring-inset ring-white/10"
    />
  );
});
