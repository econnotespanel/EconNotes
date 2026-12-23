import { supabase } from '@/integrations/supabase/client';
import type { StudyMaterial } from '@/types/study';
import { sanitizeSummaryContent } from './academicTextSanitizer';
import { restoreStudyMaterial } from './studySavedText';
import { requestNoteFileUrl } from './storageUrl';
import { buildRecallCards } from './studyRehearsal';
import { cardsFromText } from './dailyRecall';
import { courseFor, type Source } from './studyDay';

export async function loadDailySource(
  user: string,
  kind: Source['kind'],
  id: string,
  signal: AbortSignal,
  progress: (text: string) => void,
) {
  const check = () => {
    if (signal.aborted) throw new DOMException('İptal edildi', 'AbortError');
  };
  if (kind === 'material') {
    const { data, error } = await supabase
      .from('study_materials')
      .select('*')
      .eq('user_id', user)
      .eq('id', id)
      .abortSignal(signal)
      .maybeSingle();
    check();
    if (error || !data)
      throw new Error('Bu çalışma materyali artık açılamıyor. Kaydı Çalışma Stüdyosu’nda kontrol et.');
    const mat = restoreStudyMaterial(data as unknown as StudyMaterial);
    const source: Source = { kind, id, title: mat.title, course: courseFor(mat) };
    const content = mat.content;
    const summary = sanitizeSummaryContent({
      overview: content.overview || '',
      keyPoints: content.keyPoints || [],
      sections: content.sections || [],
      practice: content.practice,
    });
    return { source, bank: buildRecallCards(summary) };
  }

  const { data, error } = await supabase
    .from('notes')
    .select('id, title, course, file_name, file_type')
    .eq('id', id)
    .eq('status', 'approved')
    .abortSignal(signal)
    .maybeSingle();
  check();
  if (error || !data)
    throw new Error('Bu not artık kullanılamıyor. Başka bir not seçebilir veya tekrar deneyebilirsin.');
  const source: Source = { kind, id, title: data.title, course: courseFor(data) };
  const signed = await requestNoteFileUrl(id, 'preview');
  check();
  if (!signed.signedUrl) throw new Error(signed.error || 'Bu nota erişimin doğrulanamadı.');
  progress('Notun okunuyor…');
  const response = await fetch(signed.signedUrl, { signal });
  if (!response.ok) throw new Error('Not okunamadı. Bağlantını kontrol edip tekrar dene.');
  const blob = await response.blob();
  check();
  const { extractFile, readStudyImage } = await import('./extractFile');
  const file = new File([blob], data.file_name || data.title + '.pdf', { type: data.file_type || blob.type });
  const extracted = await extractFile(file, (_, label) => progress(label), signal);
  check();
  const text =
    extracted.kind === 'text'
      ? extracted.text
      : extracted.kind === 'image'
        ? await readStudyImage(
            {
              data: extracted.data,
              mimeType: extracted.mime,
              pageLabel: file.name,
            },
            signal,
          )
        : '';
  check();
  return { source, bank: cardsFromText(source.title, text) };
}
