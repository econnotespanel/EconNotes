import { buildAccountTraceCode, type WatermarkIdentity } from './watermarkIdentity';

export type StampIdentity = Pick<WatermarkIdentity, 'displayLabel' | 'userId'>;
export const STAMP_WIDTH = 1000;
export const STAMP_HEIGHT = 420;
export const WATERMARK_OPACITY = 0.18;

export function getWatermarkTiles(width: number, height: number) {
  const w = Math.min(width * 0.45, height * 0.7);
  const h = w * STAMP_HEIGHT / STAMP_WIDTH;
  return [0.26, 0.74].map((x, i) => ({
    x: x * width - w / 2,
    y: (i ? 0.85 : 0.15) * height - h / 2,
    width: w,
    height: h,
  }));
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// displayLabel is the privacy-filtered profile name. Never embed the raw account ID.
export function buildDiagonalWatermarkSvgDataUri(
  identity: StampIdentity,
  tone: 'on-light' | 'on-dark' = 'on-light',
) {
  const name = identity.displayLabel;
  const size = Math.min(52, Math.floor(1140 / Math.max(1, name.length)));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${STAMP_WIDTH}" height="${STAMP_HEIGHT}" viewBox="0 0 1000 420">
    <g transform="translate(500 210) rotate(-12)" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" fill="${tone === 'on-light' ? '#193157' : '#e2efff'}">
      <text y="-5" font-size="${size}">${escapeXml(name)}</text>
      <text y="51" font-size="39" letter-spacing="3">${buildAccountTraceCode(identity.userId)}</text>
    </g>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
