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

describe('Dışarıdan eklenen notların bütünlüğü', () => {
  it('recovers scans past the twelfth page and preserves original page numbers', async () => {
    ocr.mockImplementation(async ([image]) => image.name + ' için güvenilir bir ders anlatımı.');
    const src = await extractUploadedSource(pdf(...Array(16).fill('')));
    expect(ocr).toHaveBeenCalledTimes(16);
    expect(src.text).toContain('--- Sayfa 16 ---\nSayfa 16 için');
    expect(src.recoveredPages).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
    expect(src.unreadablePages).toBeUndefined();
  });

  it('stops between OCR pages and releases the PDF on cancellation', async () => {
    const controller = new AbortController();
    const file = pdf('', '', '');
    const doc = await getDocument().promise;
    doc.destroy = vi.fn();
    ocr.mockImplementation(async () => { controller.abort(); return legal; });
    await expect(extractUploadedSource(file, undefined, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(ocr).toHaveBeenCalledTimes(1);
    expect(doc.destroy).toHaveBeenCalledTimes(1);
  });

  it('joins consecutive Turkish glyph runs without swallowing real spaces or short equations', async () => {
    const file = pdf('', 'Y = C + I + G');
    const doc = await getDocument().promise;
    const original = doc.getPage;
    const glyph = (str: string, x: number, width: number) => ({ str, width, transform: [12, 0, 0, 12, x, 100] });
    doc.getPage = (n: number) => n !== 1 ? original(n) : {
      getTextContent: async () => ({ items: [glyph('Tüke', 10, 22), glyph('tim', 32, 14), glyph('gelire bağlıdır.', 50, 90)] }),
    };
    const src = await extractUploadedSource(file);
    expect(src.text).toContain('Tüketim gelire bağlıdır.');
    expect(src.text).toContain('Y = C + I + G');
    expect(ocr).not.toHaveBeenCalled();
  });

  it('reads a UTF-16 Turkish file exported from a Windows editor', async () => {
    const bytes = new Uint16Array([...('\uFEFF' + legal)].map(c => c.charCodeAt(0)));
    const src = await extractUploadedSource(new File([bytes], 'Ders.txt'));
    expect(src.text).toBe(legal);
  });

  it('follows PowerPoint presentation order and the matching speaker note relationship', async () => {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    zip.file('ppt/presentation.xml', '<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId r:id="b"/><p:sldId r:id="a"/></p:sldIdLst></p:presentation>');
    zip.file('ppt/_rels/presentation.xml.rels', '<Relationships><Relationship Id="a" Target="slides/slide1.xml"/><Relationship Id="b" Target="slides/slide2.xml"/></Relationships>');
    const body = (s: string) => '<a:p xmlns:a="a"><a:r><a:t>' + s + '</a:t></a:r></a:p>';
    zip.file('ppt/slides/slide1.xml', body('Son bölümde para arzı'));
    zip.file('ppt/slides/slide2.xml', body('İlk bölümde enflasyon'));
    zip.file('ppt/slides/_rels/slide2.xml.rels', '<Relationships><Relationship Target="../notesSlides/notesSlide9.xml"/></Relationships>');
    zip.file('ppt/notesSlides/notesSlide9.xml', body('Enflasyonda fiyat endeksini ele al.'));
    const src = await extractUploadedSource(new File([await zip.generateAsync({ type: 'arraybuffer' })], 'Para.pptx'));
    expect(src.text).toContain('--- Slayt 1 ---\nİlk bölümde enflasyon');
    expect(src.text).toContain('--- Slayt 2 ---\nSon bölümde para arzı');
    expect(src.text).toContain('Enflasyonda fiyat endeksini ele al.');
  });
});

describe('Görsel olarak kaydedilmiş Office notları', () => {
  it.each(['docx', 'pptx'])('reads only referenced embedded images in %s', async extension => {
    ocr.mockResolvedValue(legal);
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    const word = extension === 'docx';
    const prefix = word ? 'word' : 'ppt';
    const path = word ? 'word/document.xml' : 'ppt/slides/slide1.xml';
    const relationPath = word ? 'word/_rels/document.xml.rels' : 'ppt/slides/_rels/slide1.xml.rels';
    const drawing = '<a:blip xmlns:a="a" xmlns:r="r" r:embed="scan"/>';
    zip.file(path, word ? '<w:body xmlns:w="w"><w:p>' + drawing + '</w:p></w:body>' : drawing);
    zip.file(relationPath, '<Relationships><Relationship Id="scan" Target="' + (word ? '' : '../') +
      'media/page.png"/><Relationship Id="unused" Target="media/other.png"/></Relationships>');
    zip.file(prefix + '/media/page.png', 'scan');
    zip.file(prefix + '/media/other.png', 'unused');
    const src = await extractUploadedSource(new File([await zip.generateAsync({ type: 'arraybuffer' })], 'Not.' + extension));
    expect(ocr).toHaveBeenCalledOnce();
    expect(src.text).toContain(legal);
    expect(src.isScannedOcr).toBe(true);
  });
});
