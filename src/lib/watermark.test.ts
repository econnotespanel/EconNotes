import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { getWatermarkTiles, buildDiagonalWatermarkSvgDataUri } from './watermarkDesign';
import { addPersonalWatermarkToPresentation, getDownloadKind, prepareWatermarkedPreview } from './watermark';

describe('Personal watermark layout', () => {
  it.each([[595, 842], [1920, 1080], [420, 420], [2500, 330]])(
    'leaves the reading area clear on %d × %d pages', (width, height) => {
      const tiles = getWatermarkTiles(width, height);
      expect(tiles).toHaveLength(2);
      for (const tile of tiles) {
        expect(tile.x).toBeGreaterThanOrEqual(0);
        expect(tile.y).toBeGreaterThanOrEqual(0);
        expect(tile.x + tile.width).toBeLessThanOrEqual(width);
        expect(tile.y + tile.height).toBeLessThanOrEqual(height);
      }
      expect(tiles[0].y + tiles[0].height).toBeLessThan(height / 3);
      expect(tiles[1].y).toBeGreaterThan(height * 2 / 3);
    },
  );

  it('renders just two text lines and escapes special characters in names', () => {
    const uri = buildDiagonalWatermarkSvgDataUri({ displayLabel: 'İpek <Gül> & Ünal', userId: '1234abcd56' });
    const svg = new DOMParser().parseFromString(decodeURIComponent(uri.split(',')[1]), 'image/svg+xml');
    expect([...svg.querySelectorAll('text')].map(node => node.textContent))
      .toEqual(['İpek <Gül> & Ünal', 'ID:123456']);
    expect(svg.querySelector('image')).toBeNull();
  });
});

describe('PowerPoint personal watermarking', () => {
  it('places two separated personal stamps across every slide', async () => {
    const source = new JSZip();
    source.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>');
    source.file('ppt/presentation.xml', '<p:presentation><p:sldSz cx="9144000" cy="6858000"/></p:presentation>');

    for (const slideNumber of [1, 2]) {
      source.file(
        `ppt/slides/slide${slideNumber}.xml`,
        '<p:sld xmlns:p="p" xmlns:a="a" xmlns:r="r"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1"/></p:nvGrpSpPr></p:spTree></p:sld>',
      );
      source.file(
        `ppt/slides/_rels/slide${slideNumber}.xml.rels`,
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>',
      );
    }

    const input = await source.generateAsync({ type: 'arraybuffer' });
    const result = await addPersonalWatermarkToPresentation(input, new Uint8Array([137, 80, 78, 71]));
    const watermarked = await JSZip.loadAsync(result);

    for (const slideNumber of [1, 2]) {
      const slide = await watermarked.file(`ppt/slides/slide${slideNumber}.xml`)?.async('string');
      const relationships = await watermarked.file(`ppt/slides/_rels/slide${slideNumber}.xml.rels`)?.async('string');
      expect(slide).toContain('EconNotes kişisel filigranı');
      expect(slide).toContain('r:embed="rId1"');
      expect(slide).toContain('<a:alphaModFix amt="18000"/>');
      expect(slide).not.toContain('<a:alphaModFix amt="30000"/>');
      expect((slide?.match(/<p:pic>/g) ?? []).length).toBe(2);

      const positions = [...(slide?.matchAll(/<a:off x="(\d+)" y="(\d+)"\/>/g) ?? [])]
        .map((match) => ({ x: Number(match[1]), y: Number(match[2]) }));
      expect(positions).toHaveLength(2);
      expect(positions[0].x).toBeLessThan(positions[1].x);
      expect(positions[0].y).toBeLessThan(positions[1].y);
      expect(relationships).toContain('Target="../media/econnotes-personal-watermark.png"');
    }

    expect(await watermarked.file('ppt/media/econnotes-personal-watermark.png')?.async('uint8array'))
      .toEqual(new Uint8Array([137, 80, 78, 71]));
    expect(await watermarked.file('[Content_Types].xml')?.async('string')).toContain('Extension="png"');
  });

  it('correctly identifies document download and preview kinds', () => {
    expect(getDownloadKind('lecture_notes.pdf', 'application/pdf')).toBe('pdf');
    expect(getDownloadKind('scan.png', 'image/png')).toBe('image');
    expect(getDownloadKind('photo.jpg', 'image/jpeg')).toBe('image');
    expect(getDownloadKind('presentation.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation')).toBe('pptx');
    expect(getDownloadKind('archive.zip', 'application/zip')).toBeNull();
  });

  it('leaves unsupported preview types alone', async () => {
    const rawUrl = 'https://example.com/notes.zip';
    const result = await prepareWatermarkedPreview(rawUrl, 'notes.zip', 'application/zip', { displayLabel: 'Ali Yılmaz', userId: 'abc123' });
    expect(result).toBe(rawUrl);
  });
});
