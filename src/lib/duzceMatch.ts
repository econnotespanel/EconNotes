import { findCourseProfileByName, type CourseDetectionResult } from './courseDetector';
import { curriculum, type Course } from './duzceCourses';
import { restoreTurkish } from './studyText';
import type { ExtractedSourceItem } from '@/types/study';

export function courseKey(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i')
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\b(ikt|econ|tdb|ing|aib|krp|ibspf|du) (\d{3})\b/g, '$1$2');
}

const catalog = curriculum.map(course => ({ course, key: courseKey(course.name), code: courseKey(course.code) }));
const findName = (name: string) => catalog.filter(x => x.key === courseKey(name)).map(x => x.course);

export function planCandidates(source: ExtractedSourceItem): Course[] {
  if (source.courseConfirmedByUser) {
    const possible = findName(source.course || '');
    const selected = possible.find(c => c.id === source.planCourseId);
    return selected ? [selected] : possible;
  }
  // Ignore bibliography, dates and week numbers. Only inspect explicit title fields.
  const filename = source.name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/\s*\(\d+\)\s*$/, '');
  const firstLine = restoreTurkish((source.text || '').slice(0, 450))
    .split('\n').map(l => l.trim()).find(l => l && !/^--- (Sayfa|Slayt) \d+ ---$/.test(l)) || '';
  const cover = restoreTurkish((source.text || '').slice(0, 700)).split('\n')
    .find(l => /^[\p{L} ]{3,56} [Iİ]{1,3} Ders Notları\s*$/iu.test(l.trim()));
  const labels = [filename, cover || '', firstLine.length < 110 ? firstLine : '', source.kind === 'note' ? source.course || '' : '']
    .map(s => courseKey(s).replace(/\b([12]) (?=hafta|ders|konu|donem|sinif)/g, ''))
    .map(s => s.replace(/ (1|2)(?= (?:notlar|notlari|ders notlari|vize|final)$|$)/, (_, n) => n === '1' ? ' i' : ' ii'));
  const codes = labels.flatMap(l => l.match(/\b(?:ikt|econ|tdb|ing|aib|krp|ibspf|du)\d{3}\b/g) || []);
  const byCode = catalog.filter(x => codes.includes(x.code));
  if (codes.length && !byCode.length) return [];
  const byName = labels.flatMap(label => {
    const title = label.replace(/^(?:ders adi |ders |(?:ikt|econ|tdb|ing|aib|krp|ibspf|du)\d{3} )/, '');
    const hits = catalog.filter(x => title === x.key || title.startsWith(x.key + ' '));
    const longest = Math.max(0, ...hits.map(x => x.key.length));
    return hits.filter(x => x.key.length === longest && (title === x.key ||
      /^(?:not|ders|vize|final|hafta|ara sinav|ozet|butunleme|\d)/.test(title.slice(longest + 1))));
  });
  const names = new Set([...byCode, ...byName].map(x => x.key));
  if (names.size !== 1) return [];
  return [...new Set((byCode.length ? byCode : byName).map(x => x.course))];
}

export function refineCourse(source: ExtractedSourceItem, detected: string | null) {
  const hits = planCandidates(source);
  const name = hits[0]?.name;
  if (!name || source.courseConfirmedByUser) return undefined;
  const base = (s: string) => courseKey(s).replace(/ (?:i{1,3}|[123])$/, '');
  const other = detected && base(detected) !== base(name);
  const expected = findCourseProfileByName(name);
  const actual = findCourseProfileByName(detected);
  const sameFamily = !!expected && actual?.id === expected.id;
  if (other && sameFamily && !/ i{1,3}$/.test(courseKey(name))) return undefined;
  const related = /^ekonometri /.test(courseKey(name)) && actual?.id === 'istatistik';
  const conflict = !!other && !sameFamily && !related;
  return { name, expected, conflict, codes: hits.map(h => h.code).join(' / ') };
}

// Exact course labels and codes distinguish adjacent quantitative courses.
export function alignCourse(source: ExtractedSourceItem, detection: CourseDetectionResult) {
  const match = refineCourse(source, detection.course);
  if (!match) return detection;
  const candidates = [...new Set([match.name, ...detection.candidates])];
  if (match.conflict) return { ...detection, needsConfirmation: true, candidates,
    evidence: ['Dosya adı ve içerik farklı derslere işaret ediyor. Dersi doğrula.', ...detection.evidence] };
  return { ...detection, course: match.name, candidates,
    discipline: match.expected?.disciplineLabel || match.name,
    domainMode: match.expected?.domainMode || detection.domainMode,
    examStyleHint: match.expected?.examStyleHint || detection.examStyleHint,
    confidence: 'high' as const, needsConfirmation: false,
    evidence: ['Düzce Üniversitesi İktisat · ' + match.codes, ...detection.evidence] };
}

export function termLabel(terms: number[]) {
  return terms.map(n => n + '. yarıyıl').join(' veya ') + ' · ' + Math.ceil(terms[0]/2) + '. sınıf' +
    (terms.length === 1 ? (terms[0] % 2 ? ' güz' : ' bahar') : '');
}
