import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractUploadedSource } from '@/lib/studySourceProcessor';
import { buildGuideTopics } from '@/lib/studyGuide';
import { garbledText } from '@/lib/sourceReadability';
import { extractFile } from '@/lib/extractFile';

const { ocr, getDocument } = vi.hoisted(() => ({ ocr: vi.fn(), getDocument: vi.fn() }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, getDocument }));
vi.mock('@/lib/imageMathOcr', () => ({ extractMathTextFromImages: ocr }));

const broken = String.raw`Topl"mi> •>'oMi 0\1:\lna CtG= QÔQ jO;?hC«ri Po,l~\f, 1-NK.al = 1'Ilc.l!JU~:\e dao ii!k
K.icoHoca ®ic -'i'oz;li ijIzIs,- V:~l:ri ::.. .;_l ~vaihel, =A3iris~ evli i~ bc;it:os.i i~ el\eoe.mtısio-
~ llllii 9loh o- bokfomk _IPzQS 1 ~Cl ODCC Y=cs&`;
const legal = 'Hukuk kuralları toplumsal ilişkileri düzenler. Özel hukuk kişiler arasındaki ilişkileri düzenler.';
const other = 'Anayasa devletin temel organlarını belirler.';
function pdf(...pages: string[]) {
  getDocument.mockReturnValue({ promise: Promise.resolve({
    numPages: pages.length,
    getPage: async (n: number) => ({
      getTextContent: async () => ({ items: [{ str: pages[n - 1] }] }),
      getViewport: () => ({ width: 600, height: 800 }),
      render: () => ({ promise: Promise.resolve() }),
    }),
  }) });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,AAAA');
  return new File(['%PDF'], 'Hukuk.pdf', { type: 'application/pdf' });
}
afterEach(() => {
  vi.restoreAllMocks();
  ocr.mockReset();
});

describe('Çalışma Stüdyosu dosya okuma', () => {
  it('keeps readable pages, legal citations, Turkish headings and maths intact', async () => {
    expect(garbledText('MADDE 12 – HERKESİN HUKUK ÖNÜNDE EŞİT OLMASI ESASTIR. TBMM, m. 10/2.')).toBe(false);
    expect(garbledText('C = 80 + 0,75Y | Y = C + I + G | ΔY = ΔG / (1 − c) | Y > 0')).toBe(false);
    const note = await extractUploadedSource(pdf(legal, other));
    expect(note.text).toContain(other);
    expect(ocr).not.toHaveBeenCalled();
  });
  it('replaces only the bad text layer and preserves the source page for questions', async () => {
    expect(garbledText(broken)).toBe(true);
    ocr.mockResolvedValue(legal);
    const src = await extractUploadedSource(pdf(other, broken));
    expect(ocr).toHaveBeenCalledTimes(1);
    expect(ocr.mock.calls[0][0][0]).toMatchObject({ name: 'Sayfa 2', previewUrl: 'data:image/jpeg;base64,AAAA', base64Data: 'AAAA' });
    expect(src.text).toBe('--- Sayfa 1 ---\n' + other + '\n\n--- Sayfa 2 ---\n' + legal);
    expect(src.unreadablePages).toBeUndefined();
    const { topics } = buildGuideTopics([src], 'comprehensive');
    expect(topics.some(t => t.ref.includes('Sayfa 2') && t.evidence.join(' ').includes('Özel hukuk'))).toBe(true);
    expect(() => buildGuideTopics([{ ...src, text: broken }], 'comprehensive')).toThrow(/yeniden yükle/);
  });
  it('does not mix results from different images and PDFs with the same page number', async () => {
    ocr.mockResolvedValueOnce(legal).mockResolvedValueOnce(other);
    const first = await extractUploadedSource(pdf(''));
    const second = await extractUploadedSource(new File(['test'], 'note.png', { type: 'image/png' }));
    expect(ocr.mock.calls[0][0][0].id).not.toBe(ocr.mock.calls[1][0][0].id);
    expect(first.text).toContain(legal);
    expect(second.text).toBe(other);
  });
  it('rejects unusable recognition and explicitly reports partially missing pages', async () => {
    ocr.mockResolvedValue(broken);
    const src = await extractUploadedSource(pdf(broken, legal));
    expect(src.unreadablePages).toEqual([1]);
    expect(src.text).toContain('Sayfa 2');
    expect(src.text).not.toContain('bokfomk');
    await expect(extractUploadedSource(pdf(broken))).rejects.toThrow(/yeniden yükle/);
    ocr.mockRejectedValue(new Error('offline'));
    await expect(extractFile(pdf(broken))).rejects.toThrow(/okunamadı/);
  });
  it('reads a Turkish Windows-1254 text file without discarding letters', async () => {
    const result = await extractFile(new File([new Uint8Array([0xdd, 0xfe, 32, 0x67, 0xfc, 0xe7])], 'not.txt'));
    expect(result).toMatchObject({ kind: 'text', text: 'İş güç' });
  });
});
