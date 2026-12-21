import { straightenSlide } from './studySlide';
import { checkReadingCancelled } from './sourceReadability';
import { AssistantImageItem } from '@/lib/assistantAttachments';

import { assessReading, type ConfidenceLine, type ConfidenceWord } from './studyOcrQuality';

type OcrWord = ConfidenceWord & { bbox?: { x0: number; y0: number; x1: number; y1: number } };
type TesseractWorkerInstance = {
  recognize: (image: string, options?: { tessedit_pageseg_mode: string }) => Promise<{ data?: { text?: string; confidence?: number; lines?: ConfidenceLine[]; words?: OcrWord[] } }>;
  terminate: () => Promise<void>;
};

declare global {
  interface Window {
    Tesseract?: {
      createWorker: (
        langs?: string | string[],
        oem?: number,
        options?: { logger?: (m: { status?: string; progress?: number }) => void },
      ) => Promise<TesseractWorkerInstance>;
    };
  }
}

export type OcrProgressHandler = (pct: number, statusText: string) => void;

const TESSERACT_CDN_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

let tesseractScriptPromise: Promise<void> | null = null;
let sharedWorkerPromise: Promise<TesseractWorkerInstance> | null = null;
let activeProgressListener: ((m: { status?: string; progress?: number }) => void) | null = null;
let workerQueue: Promise<unknown> = Promise.resolve();

const ocrCache = new Map<string, Promise<string>>();

function isHeadlessTestEnv(): boolean {
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
}

function loadTesseractScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined' || isHeadlessTestEnv()) {
    return Promise.reject(new Error('Tarayıcı ortamı bulunamadı.'));
  }
  if (window.Tesseract) {
    return Promise.resolve();
  }
  if (tesseractScriptPromise) {
    return tesseractScriptPromise;
  }

  tesseractScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${TESSERACT_CDN_URL}"]`,
    );
    if (existing && window.Tesseract) {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.src = TESSERACT_CDN_URL;
    script.async = true;
    script.crossOrigin = 'anonymous';

    const timer = window.setTimeout(() => {
      tesseractScriptPromise = null;
      reject(new Error('Görsel okuma motoru yükleme zaman aşımına uğradı.'));
    }, 15_000);

    script.onload = () => {
      window.clearTimeout(timer);
      if (window.Tesseract) {
        resolve();
      } else {
        tesseractScriptPromise = null;
        reject(new Error('Görsel okuma motoru başlatılamadı.'));
      }
    };

    script.onerror = () => {
      window.clearTimeout(timer);
      tesseractScriptPromise = null;
      reject(new Error('Görsel okuma kütüphanesi yüklenemedi.'));
    };

    document.head.appendChild(script);
  });

  return tesseractScriptPromise;
}

/**
 * Returns a persistent singleton Tesseract worker loaded ONLY with `'tur'` (2.1 MB on jsDelivr,
 * already includes Turkish + Latin A-Z + numbers + math operators), avoiding 404/duplicate packs
 * and giving 0ms startup on all subsequent images.
 */
async function getSharedOcrWorker(onProgress?: OcrProgressHandler): Promise<TesseractWorkerInstance> {
  if (!sharedWorkerPromise) {
    sharedWorkerPromise = (async () => {
      onProgress?.(12, 'Görsel okuma motoru başlatılıyor...');
      await loadTesseractScript();
      if (!window.Tesseract) {
        throw new Error('Görsel okuma motoru hazır değil.');
      }
      const worker = await window.Tesseract.createWorker('tur', 1, {
        logger: (m) => {
          activeProgressListener?.(m);
        },
      });
      return worker;
    })().catch((err) => {
      sharedWorkerPromise = null;
      throw err;
    });
  }
  return sharedWorkerPromise;
}

/**
 * Fast canvas contrast optimization capped at 1180px JPEG (0.88) so Tesseract scans
 * full textbook pages in ~2-3 seconds instead of 15-20 seconds.
 */
async function prepareFastHighContrastJpeg(srcUrl: string, maxSize = 1180, contrast = true, onReady?: (ctx: CanvasRenderingContext2D) => void): Promise<string> {
  if (typeof document === 'undefined' || isHeadlessTestEnv()) {
    return srcUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => resolve(srcUrl), 3000);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const rawW = img.naturalWidth || img.width;
        const rawH = img.naturalHeight || img.height;
        if (!rawW || !rawH) {
          resolve(srcUrl);
          return;
        }

        const maxDim = Math.max(rawW, rawH);
        const scale = maxDim > maxSize ? maxSize / maxDim : maxDim < 760 ? Math.min(1.6, 980 / maxDim) : 1;
        const pad = 16;
        const targetW = Math.max(1, Math.round(rawW * scale));
        const targetH = Math.max(1, Math.round(rawH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW + pad * 2;
        canvas.height = targetH + pad * 2;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(srcUrl);
          return;
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, pad, pad, targetW, targetH);
        if (onReady) straightenSlide(ctx, maxSize);
        if (!contrast) {
          onReady?.(ctx);
          resolve(canvas.toDataURL('image/jpeg', 0.94));
          return;
        }

        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const px = imageData.data;

        let minLum = 255;
        let maxLum = 0;
        let lumSum = 0;
        let samples = 0;
        for (let i = 0; i < px.length; i += 32) {
          const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
          if (lum < minLum) minLum = lum;
          if (lum > maxLum) maxLum = lum;
          lumSum += lum;
          samples++;
        }

        const avgLum = samples > 0 ? lumSum / samples : 200;
        const isDarkTheme = avgLum < 95;
        const range = Math.max(45, maxLum - minLum);

        for (let i = 0; i < px.length; i += 4) {
          let lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
          if (isDarkTheme) lum = 255 - lum;
          let norm = ((lum - (isDarkTheme ? 255 - maxLum : minLum)) / range) * 255;
          norm = norm < 142 ? Math.max(0, norm * 0.76) : Math.min(255, norm * 1.08 + 14);
          const v = norm < 0 ? 0 : norm > 255 ? 255 : norm | 0;
          px[i] = v;
          px[i + 1] = v;
          px[i + 2] = v;
        }

        ctx.putImageData(imageData, 0, 0);
        onReady?.(ctx);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      } catch {
        resolve(srcUrl);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(srcUrl);
    };

    img.src = srcUrl;
  });
}

// Turkish OCR sometimes returns an em dash for a standalone equals sign.
// Require two solid horizontal strokes separated by whitespace in that exact
// glyph's original bounding box. Never infer an operator from the course.
function verifyOperators(raw: string, words?: OcrWord[], ctx?: CanvasRenderingContext2D) {
  if (!ctx || !words?.length || !/\s[-—–−]\s/.test(raw)) return raw;
  let from = 0;
  for (const word of words) {
    if (!word.text) continue;
    const start = raw.indexOf(word.text, from);
    if (start < 0) return raw;
    from = start + word.text.length;
    if (!word.bbox || !/^[-—–−]$/.test(word.text) || !/\s/.test(raw[start - 1] || '') ||
        !/\s/.test(raw[from] || '')) continue;
    const { x0, y0, x1, y1 } = word.bbox;
    const width = x1 - x0, height = y1 - y0;
    if (width < 7 || height < 3 || height > width * 0.85 || width > 140) continue;
    const pixels = ctx.getImageData(x0, y0, width, height).data;
    let strokes = 0, inStroke = false, ambiguous = false;
    for (let y = 0; y < height; y++) {
      let ink = 0;
      for (let x = 0; x < width; x++) if (pixels[(y * width + x) * 4] < 145) ink++;
      const solid = ink >= width * 0.72;
      if (solid && !inStroke) strokes++;
      if (!solid && ink > width * 0.22) ambiguous = true;
      inStroke = solid;
    }
    if (strokes === 2 && !ambiguous) raw = raw.slice(0, start) + '=' + raw.slice(from);
  }
  return raw;
}

function cleanOcrMathText(raw: string, studyPage: boolean): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/[—–]/g, '-')
    .replace(/[×✕]/g, studyPage ? '×' : '*')
    .replace(/÷/g, studyPage ? '÷' : '/')
    .replace(/[“”]/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function recognizeSingleImageCached(
  img: AssistantImageItem,
  onProgress?: OcrProgressHandler,
  signal?: AbortSignal,
): Promise<string> {
  const studyPage = img.id.startsWith('study-page-');
  const existing = ocrCache.get(img.id);
  if (existing) {
    onProgress?.(55, `Görsel metni tamamlanıyor (${img.name})...`);
    return existing;
  }

  const task = new Promise<string>((resolve, reject) => {
    workerQueue = workerQueue.then(async () => {
      try {
        activeProgressListener = (m) => {
          if (typeof m.progress === 'number') {
            if (m.status?.includes('loading') || m.status?.includes('initializing')) {
              const p = 15 + Math.round(m.progress * 20);
              onProgress?.(p, `Görsel okuma dil paketi hazırlanıyor (%${p})...`);
            } else if (m.status === 'recognizing text') {
              const p = 35 + Math.round(m.progress * 60);
              onProgress?.(p, `Görseldeki soru, tablo ve denklemler okunuyor (%${p})...`);
            }
          }
        };

        checkReadingCancelled(signal);
        const worker = await getSharedOcrWorker(onProgress);
        let pageCanvas: CanvasRenderingContext2D | undefined;
        const keepCanvas = studyPage ? (ctx: CanvasRenderingContext2D) => { pageCanvas = ctx; } : undefined;
        const enhancedUrl = await prepareFastHighContrastJpeg(img.previewUrl, studyPage ? 2100 : 1180, true, keepCanvas);
        onProgress?.(38, `Görseldeki soru ve sayılar taranıyor (${img.name})...`);
        checkReadingCancelled(signal);
        // Let Tesseract find columns, tables and rotated blocks instead of reading
        // a two-column slide as one long sentence. Options apply to this job only.
        const result = await worker.recognize(enhancedUrl, studyPage ? { tessedit_pageseg_mode: '3' } : undefined);
        const read = (data: typeof result.data) => {
          const text = cleanOcrMathText(verifyOperators(data?.text || '', data?.words, pageCanvas), studyPage);
          const confidence = data?.confidence ?? 55;
          return studyPage ? assessReading(text, confidence, data?.lines, data?.words)
            : { text, confidence, usable: !!text, score: 0, flagged: 0 };
        };
        let best = read(result.data);
        // Faint strokes and coloured slides sometimes disappear under strong contrast.
        if (studyPage && (!best.usable || best.confidence < 68 || best.flagged > 0)) {
          checkReadingCancelled(signal);
          pageCanvas = undefined;
          const normal = await prepareFastHighContrastJpeg(img.previewUrl, 2100, false, keepCanvas);
          checkReadingCancelled(signal);
          if (normal !== enhancedUrl) {
            const retry = await worker.recognize(normal, { tessedit_pageseg_mode: '3' }).catch(() => undefined);
            const second = read(retry?.data);
            if (second.usable && (!best.usable || second.score > best.score || (second.score === best.score && second.flagged < best.flagged))) best = second;
          }
        }
        onProgress?.(96, 'Görsel okuma tamamlandı.');
        resolve(studyPage && !best.usable ? '' : best.text);
      } catch (err) {
        ocrCache.delete(img.id);
        reject(err);
      } finally {
        activeProgressListener = null;
      }
    });
  });

  if (!studyPage) ocrCache.set(img.id, task);
  return task;
}

/**
 * Starts OCR immediately in the background as soon as the user selects a gallery image,
 * so by the time they press Send, the question text is already extracted or nearly done!
 */
export function prewarmAndCacheImageOcr(images: AssistantImageItem[]): void {
  if (!images.length || isHeadlessTestEnv()) return;
  for (const img of images) {
    void recognizeSingleImageCached(img).catch(() => {
      // Ignore background prewarm failures; foreground call will handle if needed
    });
  }
}

/**
 * Extracts Turkish + Mathematical text from 1..N attached gallery PNG/JPG images,
 * reusing any background pre-OCR already started when the user selected the file.
 */
export async function extractMathTextFromImages(
  images: AssistantImageItem[],
  onProgress?: OcrProgressHandler,
  signal?: AbortSignal,
): Promise<string> {
  if (!images.length || isHeadlessTestEnv()) return '';

  const extractedParts: string[] = [];

  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    const cleaned = await recognizeSingleImageCached(img, (pct, label) => {
      const scaledPct = Math.round(((i + pct / 100) / images.length) * 100);
      onProgress?.(
        Math.min(99, Math.max(8, scaledPct)),
        images.length > 1 ? `[Görsel ${i + 1}/${images.length}] ${label}` : label,
      );
    }, signal);

    if (cleaned) {
      extractedParts.push(
        images.length > 1 ? `[Görsel ${i + 1} - ${img.name}]:\n${cleaned}` : cleaned,
      );
    }
  }

  return extractedParts.join('\n\n').trim();
}
