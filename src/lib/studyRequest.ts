import type { GuideFormat, StudyOutput, StudyRequest, StudioGenerationSettings, SummaryDepth } from '@/types/study';

export const outputLabels: Record<StudyOutput, string> = {
  notes: 'Ders notu', summary: 'Özet', questions: 'Sorular', video: 'Video özeti',
};

const normalise = (text: string) => text.toLocaleLowerCase('tr-TR').normalize('NFC')
  .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ü/g, 'u')
  .replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/\s+/g, ' ').trim();

const rehearsal = /\b(?:akilli prova|sinav provasi|beni sina|kendimi sinamak istiyorum|beni sinava hazirla)\b/;
export function isCreationRequest(input: string) {
  const s = normalise(input);
  return !/^(?:bu )?soruyu (coz|anlat)|(?:nedir|nasil|neden|ne demek)\??$/.test(s)
    && (rehearsal.test(s) || /^(?:(?:kisa|orta|uzun|ayrintili|detayli|kapsamli|bir) )*(?:ozet|ders notu|test|video(?: ozeti|lu (?:calisma|ders|ozet))?|sesli anlatim|calisma paketi|soru(?:lar)?)$/.test(s)
      || /\b(ozetle|not cikar|soru sor|ozetler misin|ozetleyebilir misin)\b/.test(s) ||
      (/\b(video|ozet|soru|test|notu|not |quiz|sinav|ders not|calisma paketi|sesli anlatim|bosluk doldur|dogru.yanlis)/.test(s)
      && /\b(hazirla|olustur|uret|cikar|yap|yaz|istiyorum|duzenle|ver|anlat)/.test(s)) ||
      /\d+ (?:adet )?(?:test |klasik )?soru/.test(s));
}

function depthOf(text: string, fallback: SummaryDepth): SummaryDepth {
  if (/detay|ayrint|derin|kapsamli|uzun|genis/.test(text)) return 'comprehensive';
  if (/kisa|ozlu|hizli tekrar/.test(text)) return 'short';
  return /orta/.test(text) ? 'standard' : fallback;
}

// The text remains available to the model. Only explicit choices affect the local job.
export function parseStudyRequest(text: string): StudyRequest {
  const instruction = text.trim().slice(0, 500);
  const s = normalise(instruction);
  const prose = s.replace(/(?:kisa |uzun |ayrintili |detayli )?(?:bir )?(?:video(?:lu)?(?: ozet\w*)?|sesli anlatim\w*)/g, ' ');
  const outputs: StudyOutput[] = [];
  if (/\bders notu\b|(?:ayrintili|detayli|kapsamli) anlat|ders notlar[i]? (?:hazirla|olustur|cikar)|not (?:cikar|hazirla|olustur)|konu anlat|calisma not/.test(prose)) outputs.push('notes');
  if (/ozet|ana fikir|hizli tekrar/.test(prose) && !/ozet (?:istemi|ekleme|olmasin)/.test(prose)) outputs.push('summary');
  if (/\b(?:soru|test\b|quiz|deneme|bosluk doldur|dogru.{0,6}yanlis)/.test(s) && !/soru(?:lar)? (?:istemi|ekleme|olmasin)/.test(s)) outputs.push('questions');
  if (/video|sesli anlatim/.test(s) && !/video (?:istemi|ekleme|olmasin)/.test(s)) outputs.push('video');
  if (rehearsal.test(s) && !outputs.includes('questions') && !/soru(?:lar)? (?:istemi|ekleme|olmasin)/.test(s)) {
    outputs.push('questions');
  }
  if (!outputs.length) outputs.push('notes', 'summary');
  if (/hepsini|tumunu|calisma paketi|hepsi bir/.test(s) && !/istemi|ekleme|olmasin/.test(s)) outputs.splice(0, outputs.length, 'notes', 'summary', 'questions', 'video');
  const formats: GuideFormat[] = [];
  if (/\btest\b|coktan secmeli|sikli|quiz/.test(s)) formats.push('test');
  if (/klasik|acik uclu|yazili/.test(s)) formats.push('written');
  if (/dogru.{0,6}yanlis/.test(s)) formats.push('boolean');
  if (/bosluk/.test(s)) formats.push('gap');
  const quantity = s.match(/(\d{1,3})\s*(?:(?:tane|adet|karisik|zor|kolay|test|klasik|acik uclu|coktan secmeli|dogru.yanlis|bosluk doldurma)\s+)*(?:soru|test|quiz|klasik)/)?.[1];
  const namedTopic = instruction.match(/^(?:(?:bana|lütfen)\s+)?([^,.;\n]{2,62}?)\s+(?:konusu(?:nda|nu)?|hakkında|üzerine|ile ilgili)(?=\s|$)/iu)?.[1];
  const target = instruction.match(/[“"]([^"”]{2,90})[”"]/u)?.[1] ||
    instruction.match(/(?:sadece|yalnızca|özellikle|odak\s*:)\s+(.{2,78}?)(?=\s+(?:konusu|hakkında|üzerine|kısmı|özetle|anlat|açıkla|ile ilgili|için|ayrıntılı|detaylı|kapsamlı|kısa|hazırla|ve \d|\d+ (?:soru|test))|[,.;\n]|$)/iu)?.[1] || namedTopic;
  const focus = target?.trim() && !/^(?:\d|sayfa|slayt|bir |test|soru|ozet|video|kisa|ayrintili|detayli|kapsamli|sesli|karisik|ders not|notlar|notu|kaynak|yukledi|bu |verdig|metin|secili|pdf|belge|notta|dosya|klasik)/.test(normalise(target)) ? target.trim() : undefined;
  return {
    instruction, outputs, formats: formats.length ? formats : /karisik|her tur/.test(s)
      ? ['test', 'written', 'boolean', 'gap'] : ['test'],
    questionCount: Math.min(50, Math.max(1, Number(quantity || (rehearsal.test(s) ? 6 : 10)))),
    depth: depthOf(prose, 'comprehensive'),
    videoDepth: depthOf(s.match(/(?:kisa|uzun|detayli|ayrintili|orta) (?:bir )?video/)?.[0] || '', 'standard'),
    style: /basit|anlasilir|sade\b|sifirdan/.test(s) ? 'feynman' : /sinav|vize|final/.test(s) ? 'exam_blitz' : 'academic_rigor',
    voice: /erkek sesi|erkek anlat|klasik ses/.test(s) ? 'classic' : 'warm',
    pace: /yavas|sakin/.test(s) ? 'calm' : /hizli (?:oku|anlat|konus)/.test(s) ? 'brisk' : 'normal',
    focus, exclusive: Boolean(focus && !/\bozellikle\b/.test(s)),
  };
}

export function matchesStudyFocus(text: string, focus: string) {
  const tokens = normalise(text).match(/[a-z0-9]+/g) || [];
  const subjects = normalise(focus).split(/\s+ve(?:ya)?\s+|,/);
  return subjects.some(subject => {
    const keys = (subject.match(/[a-z0-9]+/g) || []).filter(k => !['bir','ile','ve','da','de'].includes(k));
    return keys.length && keys.every(k => tokens.some(t => t === k ||
      (k.length >= 5 && t.startsWith(k.slice(0, Math.max(5, k.length - 4))))));
  });
}

export function withStudyRequest(settings: StudioGenerationSettings, request: StudyRequest): StudioGenerationSettings {
  return {
    ...settings,
    difficulty: /\b(kolay|temel duzey|temel seviye)\b/.test(normalise(request.instruction)) ? 'easy'
      : /\b(zor|ileri|derin)\b/.test(normalise(request.instruction)) ? 'hard'
      : /\b(orta seviye|orta zorlukta)\b/.test(normalise(request.instruction)) ? 'medium' : settings.difficulty,
    summaryDepth: settings.materialType === 'video' ? request.videoDepth : request.depth,
    customPrompt: request.instruction, deepResearch: false, pedagogicalStyle: request.style,
    questionCount: request.questionCount, examFocus: request.focus || '',
    guide: { localOnly: !!settings.guide?.localOnly, request,
      formats: request.outputs.includes('questions') ? request.formats : [] },
  };
}
