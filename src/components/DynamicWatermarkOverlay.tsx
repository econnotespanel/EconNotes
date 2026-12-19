import React, { useMemo } from 'react';
import { buildDiagonalWatermarkSvgDataUri, WATERMARK_OPACITY } from '@/lib/watermarkDesign';
import { cn } from '@/lib/utils';
import type { WatermarkIdentity } from '@/lib/watermarkIdentity';

interface DynamicWatermarkOverlayProps {
  identity: WatermarkIdentity | null | undefined;
  /** Light surface (white PDF pages / slides) vs dark surface (slate backdrop) */
  tone?: 'on-light' | 'on-dark';
  className?: string;
}

// Only for content without an embedded stamp, such as HTML slides.
export const DynamicWatermarkOverlay: React.FC<DynamicWatermarkOverlayProps> = ({
  identity,
  tone = 'on-light',
  className,
}) => {
  const stampUrl = useMemo(() => {
    if (!identity) return '';
    return buildDiagonalWatermarkSvgDataUri(identity, tone);
  }, [identity, tone]);

  if (!identity || !stampUrl) return null;

  return (
    <div
      aria-hidden="true"
      data-econnotes-dynamic-watermark="true"
      style={{ opacity: WATERMARK_OPACITY }}
      className={cn(
        'pointer-events-none absolute inset-0 z-20 select-none overflow-hidden',
        className,
      )}
    >
      <img alt="" className="absolute left-[26%] top-[15%] max-h-[30%] w-[45%] -translate-x-1/2 -translate-y-1/2 object-contain" src={stampUrl} />
      <img alt="" className="absolute left-[74%] top-[85%] max-h-[30%] w-[45%] -translate-x-1/2 -translate-y-1/2 object-contain" src={stampUrl} />
    </div>
  );
};

export default DynamicWatermarkOverlay;
