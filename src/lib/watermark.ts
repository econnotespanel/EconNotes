import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import { toast } from 'sonner';
import {
  buildDiagonalWatermarkSvgDataUri, getWatermarkTiles, STAMP_WIDTH, STAMP_HEIGHT,
  WATERMARK_OPACITY, type StampIdentity,
} from './watermarkDesign';

const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

async function loadStamp(identity: StampIdentity) {
  const image = new Image();
  image.src = buildDiagonalWatermarkSvgDataUri(identity);
  await image.decode();
  return image;
}

export const createAttributionStamp = async (
  identity: StampIdentity,
): Promise<Uint8Array> => {
  const canvas = document.createElement('canvas');
  canvas.width = STAMP_WIDTH;
  canvas.height = STAMP_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Filigran görseli oluşturulamadı.');

  context.drawImage(await loadStamp(identity), 0, 0);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error('Kişiye özel filigran dışa aktarılamadı.'));
    }, 'image/png');
  });
  return new Uint8Array(await blob.arrayBuffer());
};

export async function addWatermarkToPdf(
  pdfUrl: string,
  identity: StampIdentity,
): Promise<Blob> {
  const response = await fetch(pdfUrl);
  if (!response.ok) throw new Error(`PDF indirilemedi (${response.status}).`);

  const pdfDoc = await PDFDocument.load(await response.arrayBuffer(), { ignoreEncryption: true });
  const pages = pdfDoc.getPages();
  const attributionStamp = await createAttributionStamp(identity);
  const stamp = await pdfDoc.embedPng(attributionStamp);

  for (const page of pages) {
    const { x, y, width, height } = page.getCropBox();
    for (const tile of getWatermarkTiles(width, height)) {
      page.drawImage(stamp, {
        ...tile,
        x: x + tile.x,
        y: y + height - tile.y - tile.height,
        opacity: WATERMARK_OPACITY,
      });
    }
  }

  const watermarkedBytes = await pdfDoc.save();
  return new Blob([new Uint8Array(watermarkedBytes)], { type: 'application/pdf' });
}

export async function addWatermarkToImage(
  imageUrl: string,
  identity: StampIdentity,
): Promise<Blob> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Görsel notu yüklenemedi; filigransız indirme yapılmadı.'));
    img.src = imageUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Görsel filigranı oluşturulamadı.');

  ctx.drawImage(img, 0, 0);

  const stamp = await loadStamp(identity);
  ctx.globalAlpha = WATERMARK_OPACITY;
  for (const tile of getWatermarkTiles(canvas.width, canvas.height)) {
    ctx.drawImage(stamp, tile.x, tile.y, tile.width, tile.height);
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Filigranlı görsel oluşturulamadı.'));
    }, 'image/png');
  });
}

export const addPersonalWatermarkToPresentation = async (
  pptxBytes: ArrayBuffer,
  stamp: Uint8Array,
): Promise<Blob> => {
  const zip = await JSZip.loadAsync(pptxBytes);
  const presentationXml = await zip.file('ppt/presentation.xml')?.async('string');
  if (!presentationXml) throw new Error('PowerPoint sunum bilgileri okunamadı.');
  const sizeTag = presentationXml.match(/<p:sldSz\b[^>]*>/)?.[0];
  const slideWidth = Number(sizeTag?.match(/\bcx="(\d+)"/)?.[1]);
  const slideHeight = Number(sizeTag?.match(/\bcy="(\d+)"/)?.[1]);
  if (!slideWidth || !slideHeight) throw new Error('PowerPoint sayfa boyutları okunamadı.');

  const slidePaths = Object.keys(zip.files)
    .filter((path) => /^ppt\/slides\/slide\d+\.xml$/.test(path))
    .sort((a, b) => Number(a.match(/slide(\d+)/)?.[1]) - Number(b.match(/slide(\d+)/)?.[1]));
  if (slidePaths.length === 0) throw new Error('PowerPoint içinde filigranlanacak slayt bulunamadı.');

  const mediaPath = 'ppt/media/econnotes-personal-watermark.png';
  zip.file(mediaPath, stamp);
  const contentTypes = await zip.file('[Content_Types].xml')?.async('string');
  if (!contentTypes) throw new Error('PowerPoint dosya türleri okunamadı.');
  if (!/<Default\b[^>]*Extension="png"/i.test(contentTypes)) {
    zip.file(
      '[Content_Types].xml',
      contentTypes.replace('</Types>', '<Default Extension="png" ContentType="image/png"/></Types>'),
    );
  }

  for (const slidePath of slidePaths) {
    const slideXml = await zip.file(slidePath)?.async('string');
    if (!slideXml || !slideXml.includes('</p:spTree>')) {
      throw new Error(`Slayt filigranlanamadı: ${slidePath}`);
    }

    const relationPath = slidePath.replace('slides/', 'slides/_rels/') + '.rels';
    const existingRelations =
      (await zip.file(relationPath)?.async('string')) ??
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    const relationIds = [...existingRelations.matchAll(/\bId="rId(\d+)"/g)].map((match) =>
      Number(match[1]),
    );
    const relationId = `rId${Math.max(0, ...relationIds) + 1}`;
    zip.file(
      relationPath,
      existingRelations.replace(
        '</Relationships>',
        `<Relationship Id="${relationId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/econnotes-personal-watermark.png"/></Relationships>`,
      ),
    );

    const shapeIds = [...slideXml.matchAll(/<p:cNvPr\b[^>]*\bid="(\d+)"/g)].map((match) =>
      Number(match[1]),
    );
    let shapeId = Math.max(0, ...shapeIds) + 1;
    const pictures: string[] = [];
    for (const tile of getWatermarkTiles(slideWidth, slideHeight)) {
      pictures.push(
        createPptxWatermarkPicture(
          shapeId++,
          relationId,
          Math.round(tile.x),
          Math.round(tile.y),
          Math.round(tile.width),
          Math.round(tile.height),
          Math.round(WATERMARK_OPACITY * 100_000),
        ),
      );
    }
    zip.file(slidePath, slideXml.replace('</p:spTree>', `${pictures.join('')}</p:spTree>`));
  }

  return zip.generateAsync({ type: 'blob', mimeType: PPTX_MIME });
};

const createPptxWatermarkPicture = (
  shapeId: number,
  relationId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  opacity: number,
) =>
  `<p:pic><p:nvPicPr><p:cNvPr id="${shapeId}" name="EconNotes kişisel filigranı"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${relationId}"><a:alphaModFix amt="${opacity}"/></a:blip><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${width}" cy="${height}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;

export const getDownloadKind = (fileName: string, fileType: string | null | undefined) => {
  const type = String(fileType || '')
    .trim()
    .toLowerCase()
    .split(';', 1)[0];
  const extension = fileName.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || '';

  if (type === 'application/pdf' || type === 'pdf' || extension === 'pdf') return 'pdf';
  if (type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(extension)) return 'image';
  if (type === PPTX_MIME || type === 'pptx' || extension === 'pptx') return 'pptx';
  return null;
};

export async function prepareWatermarkedPreview(
  fileUrl: string,
  fileName: string,
  fileType: string | null | undefined,
  identity: StampIdentity,
): Promise<string> {
  const kind = getDownloadKind(fileName, fileType);
  try {
    if (kind === 'pdf') {
      const blob = await addWatermarkToPdf(fileUrl, identity);
      return URL.createObjectURL(blob);
    } else if (kind === 'image') {
      const blob = await addWatermarkToImage(fileUrl, identity);
      return URL.createObjectURL(blob);
    }
  } catch (error) {
    // SECURITY: Fail closed — never silently serve raw unwatermarked PDF/image URLs when watermarking fails
    console.error('Önizleme filigranlama başarısız oldu:', error);
    throw new Error('Güvenli filigranlı önizleme hazırlanamadı. Lütfen tekrar deneyin.');
  }
  return fileUrl;
}

export async function downloadWithWatermark(
  fileUrl: string,
  fileName: string,
  fileType: string | null | undefined,
  identity: StampIdentity,
): Promise<boolean> {
  const toastId = toast.loading('Not indiriliyor, lütfen bekleyiniz...');
  try {
    let blob: Blob;
    let downloadName = fileName || 'download';
    const downloadKind = getDownloadKind(downloadName, fileType);

    if (downloadKind === 'pdf') {
      blob = await addWatermarkToPdf(fileUrl, identity);
    } else if (downloadKind === 'image') {
      blob = await addWatermarkToImage(fileUrl, identity);
      downloadName = downloadName.replace(/\.[^/.]+$/, '') + '.png';
    } else if (downloadKind === 'pptx') {
      const response = await fetch(fileUrl);
      if (!response.ok) throw new Error(`PowerPoint indirilemedi (${response.status}).`);
      const stamp = await createAttributionStamp(identity);
      blob = await addPersonalWatermarkToPresentation(await response.arrayBuffer(), stamp);
    } else {
      throw new Error('Bu dosya biçimine kişisel filigran eklenemiyor; filigransız indirme engellendi.');
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = downloadName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success('Not indirildi.', { id: toastId });
    return true;
  } catch (error) {
    console.error('Watermark error:', error);
    toast.error(
      error instanceof Error ? error.message : 'Filigran eklenemedi; dosya güvenli biçimde indirilmedi.',
      { id: toastId },
    );
    return false;
  }
}
