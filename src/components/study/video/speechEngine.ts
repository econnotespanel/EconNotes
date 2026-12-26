import { speakMath } from './mathSpeech';
import { restoreTurkish } from '@/lib/studyText';
import { supabase } from '@/integrations/supabase/client';
import { wordStart } from './playback';
import type { Speaker, StudioScene } from './sceneModel';
import {
  VITS_TURKISH_VOICES,
  synthesizeVitsTurkishTurn,
  warmupVitsVoice,
  type SynthesizedSpeechClip,
  type VitsTurkishVoiceId,
} from './vitsTurkishEngine';

export type Viseme = 'rest' | 'closed' | 'round' | 'open' | 'wide';

export interface VoiceOption {
  id: string;
  name: string;
  cleanName: string;
  roleHint?: string;
  lang: string;
  gender: 'female' | 'male' | 'neutral';
  quality: 'neural' | 'cloud' | 'standard';
  engine: 'vits-neural' | 'browser';
  score: number;
  voice?: SpeechSynthesisVoice;
  vitsVoiceId?: VitsTurkishVoiceId;
  lengthScale?: number;
}

export const WARM_NARRATOR = 'studio:warm';

export interface SpeakerVoiceAssignment {
  narration?: 'warm' | 'manual';
  localOnly?: boolean;
  engine: 'vits-neural' | 'browser';
  voice: SpeechSynthesisVoice | null;
  vitsVoiceId?: VitsTurkishVoiceId;
  lengthScale?: number;
  pitch: number;
  baseRate: number;
  label: string;
  quality: VoiceOption['quality'] | 'neural';
}

export interface SpeakerTurn {
  speaker: Speaker;
  sentenceIndices: number[];
  displaySentences: string[];
  spokenSentences: string[];
}

const ORDINAL_TR: Record<number, string> = {
  1: 'birinci',
  2: 'ikinci',
  3: 'üçüncü',
  4: 'dördüncü',
  5: 'beşinci',
  6: 'altıncı',
  7: 'yedinci',
  8: 'sekizinci',
  9: 'dokuzuncu',
  10: 'onuncu',
  11: 'on birinci',
  12: 'on ikinci',
  13: 'on üçüncü',
  14: 'on dördüncü',
  15: 'on beşinci',
  16: 'on altıncı',
  17: 'on yedinci',
  18: 'on sekizinci',
  19: 'on dokuzuncu',
  20: 'yirminci',
  21: 'yirmi birinci',
};

const ROMAN_ORDINAL_TR: Record<string, string> = {
  I: 'Birinci',
  II: 'İkinci',
  III: 'Üçüncü',
  IV: 'Dördüncü',
  V: 'Beşinci',
  VI: 'Altıncı',
  VII: 'Yedinci',
  VIII: 'Sekizinci',
  IX: 'Dokuzuncu',
  X: 'Onuncu',
  XI: 'On birinci',
  XII: 'On ikinci',
  XIII: 'On üçüncü',
  XIV: 'On dördüncü',
  XV: 'On beşinci',
  XVI: 'On altıncı',
  XVII: 'On yedinci',
  XVIII: 'On sekizinci',
  XIX: 'On dokuzuncu',
  XX: 'Yirminci',
};

/**
 * Akademik yazılı Türkçe metni, derin sinir ağı ses sentezleyicisinin takılmadan,
 * kesme işaretlerinde teklemeden, akıcı bir üniversite hocası diksiyonuyla okuyacağı metne dönüştürür.
 */
export function normalizeForTurkishSpeech(raw: string): string {
  let t = restoreTurkish(raw || '').trim();
  if (!t) return '';

  // Sahne başı numaralandırma rozetlerini ("01 · Bağlam ve Durum") doğal konuşmaya çevir
  t = t.replace(/^0?(\d)\s*·\s*(?=\p{Lu}\p{Ll})/u, (_, d) => {
    const n = Number(d);
    return ORDINAL_TR[n] ? `${ORDINAL_TR[n]} aşama olan ` : '';
  });

  t = speakMath(t);

  // Parantez içi açıklamaları doğal virgül nefesine çevir
  t = t.replace(/\s*\(([^)]{2,140})\)/g, ', $1,');

  // Romen rakamlı yüzyıl ifadeleri (örn. XVI. yüzyıl -> on altıncı yüzyıl)
  t = t.replace(
    /\b(XX|XIX|XVIII|XVII|XVI|XV|XIV|XIII|XII|XI|IX|VIII|VII|VI|IV|III|II|X|V|I)\.\s*(?=yüzyıl|yy|asır)/gi,
    (_, rom: string) => {
      const val = ROMAN_ORDINAL_TR[rom.toUpperCase()];
      return val ? `${val.toLocaleLowerCase('tr-TR')} ` : `${rom} `;
    },
  );

  // Romen rakamlı hükümdar/dönem adları (örn. I. Keykubad, II. Kılıçarslan, III. Selim)
  t = t.replace(/\b(VIII|VII|VI|IV|III|II|V|I)\.\s+(?=[A-ZÇĞİÖŞÜ])/g, (_, rom: string) => {
    return `${ROMAN_ORDINAL_TR[rom] || rom} `;
  });

  // Sıra sayılı yüzyıl/hafta/dönem ifadeleri (örn. 13. yüzyılda -> on üçüncü yüzyılda)
  t = t.replace(/\b(\d{1,2})\.\s*(?=yüzyıl|yy|asır|hafta|bölüm|dönem|adım|aşama|halka|madde)/gi, (_, numStr) => {
    const n = Number(numStr);
    return ORDINAL_TR[n] ? `${ORDINAL_TR[n]} ` : `${numStr}. `;
  });

  // Yıl + kesme eki ifadelerini doğal akıcı Türkçe söyleyişe çevir (örn. 1243'te -> 1243 yılında)
  t = t
    .replace(/\b(\d{4})\s*['’`]\s*(?:te|ta|de|da)\b/gi, '$1 yılında')
    .replace(/\b(\d{4})\s*['’`]\s*(?:ten|tan|den|dan)\b/gi, '$1 yılından')
    .replace(/\b(\d{4})\s*['’`]\s*(?:e|a|ye|ya)\b/gi, '$1 yılına');

  // EconNotes marka adını ve çekim eklerini doğal Türkçe diksiyonla ("Ekon Nots") okunacak şekilde fonetikleştir
  t = t
    .replace(/\beconnotes['’`]?a\b/gi, 'Ekon Notsa')
    .replace(/\beconnotes['’`]?e\b/gi, 'Ekon Notse')
    .replace(/\beconnotes['’`]?u[n]?\b/gi, 'Ekon Notsun')
    .replace(/\beconnotes['’`]?i[n]?\b/gi, 'Ekon Notsun')
    .replace(/\beconnotes['’`]?u\b/gi, 'Ekon Notsu')
    .replace(/\beconnotes['’`]?ü\b/gi, 'Ekon Notsu')
    .replace(/\beconnotes['’`]?ı\b/gi, 'Ekon Notsu')
    .replace(/\beconnotes['’`]?i\b/gi, 'Ekon Notsu')
    .replace(/\beconnotes['’`]?ta\b/gi, 'Ekon Notsta')
    .replace(/\beconnotes['’`]?te\b/gi, 'Ekon Notste')
    .replace(/\beconnotes['’`]?da\b/gi, 'Ekon Notsta')
    .replace(/\beconnotes['’`]?de\b/gi, 'Ekon Notste')
    .replace(/\beconnotes['’`]?tan\b/gi, 'Ekon Notstan')
    .replace(/\beconnotes['’`]?ten\b/gi, 'Ekon Notsten')
    .replace(/\beconnotes['’`]?dan\b/gi, 'Ekon Notstan')
    .replace(/\beconnotes['’`]?den\b/gi, 'Ekon Notsten')
    .replace(/\beconnotes\b/gi, 'Ekon Nots');

  // Özel isim çekim eklerindeki kesme işaretlerini birleştir (Bizans'ın -> Bizansın, Anadolu’daki -> Anadoludaki)
  // Böylece hiçbir TTS motoru ekten önce yapay duraksama yapmaz.
  t = t.replace(/([A-Za-zÇĞİÖŞÜçğıöşüâîûÂÎÛ])['’`]([a-zçğıöşüâîû])/g, '$1$2');

  // İktisat, tarih ve hukuk kısaltmaları ile semboller
  t = t
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])GSYH(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'gayrisafi yurt içi hasıla')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])GSMH(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'gayrisafi milli hasıla')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])TCMB(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'Merkez Bankası')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])TÜFE(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'tüketici fiyat endeksi')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])ÜFE(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'üretici fiyat endeksi')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])KDV(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'katma değer vergisi')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])ÖTV(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'özel tüketim vergisi')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])IMF(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'Uluslararası Para Fonu')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])yy\.(?![A-Za-zÇĞİÖŞÜçğıöşü])/gi, 'yüzyıl')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])vb\.(?![A-Za-zÇĞİÖŞÜçğıöşü])/gi, 've benzeri')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])vs\.(?![A-Za-zÇĞİÖŞÜçğıöşü])/gi, 'vesaire')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])örn\.(?![A-Za-zÇĞİÖŞÜçğıöşü])/gi, 'örneğin')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])bkz\.(?![A-Za-zÇĞİÖŞÜçğıöşü])/gi, 'bakınız')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])yak\.(?![A-Za-zÇĞİÖŞÜçğıöşü])/gi, 'yaklaşık')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])Prof\.\s*Dr\./gi, 'Profesör Doktor')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])Doç\.\s*Dr\./gi, 'Doçent Doktor')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])Dr\.(?=\s+[A-ZÇĞİÖŞÜ])/g, 'Doktor')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])M\.?\s*Ö\.?(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'milattan önce')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])M\.?\s*S\.?(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'milattan sonra')
    .replace(/\bceteris\s+paribus\b/gi, 'keteris paribus diğer şartlar sabitken')
    .replace(/\bIS[\s/-]?LM\b/gi, 'Ay Es El Em')
    .replace(/\bAD[\s/-]?AS\b/gi, 'A De A Se')
    .replace(/\bR\s*[²2]\b|\bR-kare\b/gi, 'R kare belirleme katsayısı')
    .replace(/\bt-istatistiği\b/gi, 'te istatistiği')
    .replace(/\bp-değeri\b/gi, 'pe değeri')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])OLS(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'en küçük kareler')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])EKK(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'en küçük kareler')
    .replace(/\bPhillips\s+eğrisi\b/gi, 'Filips eğrisi')
    .replace(/\bCournot\b/gi, 'Kurno')
    .replace(/\bBertrand\b/gi, 'Bertran')
    .replace(/\bStackelberg\b/gi, 'Ştekelberg')
    .replace(/\bPareto\b/gi, 'Pareto')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])Düyun-ı\s*Umumiye(?![A-Za-zÇĞİÖŞÜçğıöşü])/gi, 'Düyunı Umumiye idaresi')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])Baltalimanı(?![A-Za-zÇĞİÖŞÜçğıöşü])/gi, 'Balta limanı')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])Malikâne(?![A-Za-zÇĞİÖŞÜçğıöşü])/gi, 'malikane')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])Tağşiş(?![A-Za-zÇĞİÖŞÜçğıöşü])/gi, 'tağşiş')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])M1(?=\s+para\s+arzı)/gi, 'Em bir')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])M2(?=\s+para\s+arzı)/gi, 'Em iki')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])M3(?=\s+para\s+arzı)/gi, 'Em üç')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])M1(?![A-Za-zÇĞİÖŞÜçğıöşü0-9])/g, 'Em bir para arzı')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])M2(?![A-Za-zÇĞİÖŞÜçğıöşü0-9])/g, 'Em iki para arzı')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])M3(?![A-Za-zÇĞİÖŞÜçğıöşü0-9])/g, 'Em üç para arzı')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])MRS(?=\s+oranı)/gi, 'marjinal ikame')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])MRTS(?=\s+oranı)/gi, 'marjinal teknik ikame')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])MRS(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'marjinal ikame oranı')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])MRTS(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'marjinal teknik ikame oranı')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])ATC(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'ortalama toplam maliyet')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])AVC(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'ortalama değişken maliyet')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])MC(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'marjinal maliyet')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])MR(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'marjinal gelir')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])H[₀0](?![A-Za-zÇĞİÖŞÜçğıöşü0-9])/g, 'sıfır hipotezi')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])H[₁1](?![A-Za-zÇĞİÖŞÜçğıöşü0-9])/g, 'alternatif hipotez')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])TBK(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'Türk Borçlar Kanunu')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])TMK(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'Türk Medeni Kanunu')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])TCK(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'Türk Ceza Kanunu')
    .replace(/(?<![A-Za-zÇĞİÖŞÜçğıöşü])AYM(?![A-Za-zÇĞİÖŞÜçğıöşü])/g, 'Anayasa Mahkemesi')
    .replace(/σ²/g, 'varyans sigma kare')
    .replace(/χ²/g, 'ki kare')
    .replace(/Δ/g, 'delta değişim ')
    .replace(/Σ/g, 'toplam ')
    .replace(/%\s*(\d+(?:[.,]\d+)?)/g, 'yüzde $1')
    .replace(/(\d+)\s*₺/g, '$1 Türk lirası')
    .replace(/→|->/g, ', ardından ')
    .replace(/\s*&\s*/g, ' ve ')
    .replace(/\s*\/\s*/g, ' veya ')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\.\.\.+/g, '.')
    .replace(/,\s*,+/g, ',')
    .replace(/\s+/g, ' ')
    .trim();

  return t;
}

/** Türkçe karaktere karşılık gelen anatomik dudak şekli (viseme) */
export function visemeFromTurkishChar(ch: string): { viseme: Viseme; open: number } {
  if (!ch || /[\s.,;!?—–\-:()"]/.test(ch)) {
    return { viseme: 'rest', open: 0.03 };
  }
  const c = ch.toLocaleLowerCase('tr-TR');
  if ('mbpfv'.includes(c)) return { viseme: 'closed', open: 0.02 };
  if ('oöuüû'.includes(c)) return { viseme: 'round', open: 0.62 };
  if ('aâ'.includes(c)) return { viseme: 'open', open: 0.84 };
  if ('eê'.includes(c)) return { viseme: 'wide', open: 0.64 };
  if ('iıîy'.includes(c)) return { viseme: 'wide', open: 0.44 };
  if ('sşzçcj'.includes(c)) return { viseme: 'wide', open: 0.26 };
  return { viseme: 'wide', open: 0.36 };
}

export function waitForBrowserVoicesReady(timeoutMs = 500): Promise<void> {
  if (typeof window === 'undefined' || !window.speechSynthesis?.getVoices) {
    return Promise.resolve();
  }
  const existing = window.speechSynthesis.getVoices() || [];
  if (existing.some(v => /^tr([-_]|$)/i.test(v.lang))) {
    return Promise.resolve();
  }
  return new Promise<void>(resolve => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
      resolve();
    };
    const onVoices = () => {
      const list = window.speechSynthesis.getVoices() || [];
      if (list.length > 0) finish();
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
    window.setTimeout(finish, timeoutMs);
  });
}

/**
 * 22.05 kHz VITS Derin Sinir Ağı Türkçe Stüdyo seslerini en üst öncelikle sunar;
 * masaüstü seslerini çevrimdışı kullanım için yedekte tutar.
 */
export function discoverTurkishVoices(): VoiceOption[] {
  const vitsOptions: VoiceOption[] = VITS_TURKISH_VOICES.map(v => ({
    id: v.optionId,
    name: v.cleanName,
    cleanName: v.cleanName,
    roleHint: v.roleHint,
    lang: 'tr-TR',
    gender: v.gender,
    quality: 'neural',
    engine: 'vits-neural',
    score: v.score,
    vitsVoiceId: v.voiceId,
    lengthScale: v.defaultLengthScale,
  }));

  if (typeof window === 'undefined' || !window.speechSynthesis?.getVoices) {
    return vitsOptions;
  }

  const all = window.speechSynthesis.getVoices() || [];
  const trVoices = all.filter(v =>
    /^tr([-_]|$)/i.test(v.lang) || /turkish|türkçe|emel|ahmet|yelda|cem|filiz/i.test(v.name),
  );

  const browserOptions: VoiceOption[] = trVoices.map(v => {
    const n = v.name.toLowerCase();
    let score = 62;
    let quality: VoiceOption['quality'] = 'standard';

    if (/natural|neural|online/.test(n)) {
      score = 96;
      quality = 'neural';
    } else if (/enhanced|premium|siri/.test(n)) {
      score = 92;
      quality = 'neural';
    } else if (/google/.test(n) || v.localService === false) {
      score = 72;
      quality = 'cloud';
    }

    if (/tolga|espeak|desktop|sapi/i.test(n)) score = 25;
    let gender: VoiceOption['gender'] = 'neutral';
    if (/emel|yelda|filiz|zeynep|seda|ayşe|female|kadın|google türkçe/.test(n)) {
      gender = 'female';
    } else if (/ahmet|cem|kerem|murat|male|erkek/.test(n)) {
      gender = 'male';
    }

    const cleanName = v.name
      .replace(/Microsoft\s+/i, '')
      .replace(/\s*Online\s*\(Natural\)\s*/i, ' · Doğal Bulut')
      .replace(/\s*-\s*Turkish\s*\(Turkey\)/i, '')
      .replace(/\s*\(tr-TR\)/i, '')
      .replace(/^Google\s+Türkçe$/i, 'Tarayıcı Bulut Türkçe (Alternatif)')
      .trim();

    return {
      id: v.voiceURI || v.name,
      name: v.name,
      cleanName,
      lang: v.lang || 'tr-TR',
      gender,
      quality,
      engine: 'browser',
      score,
      voice: v,
    };
  });

  const combined = [...vitsOptions, ...browserOptions];
  combined.sort((a, b) => b.score - a.score);
  return combined;
}

function withSpeakerTone(
  assignment: SpeakerVoiceAssignment,
  speaker: Speaker,
): SpeakerVoiceAssignment {
  return {
    ...assignment,
    pitch: 1.0,
    lengthScale: assignment.engine === 'vits-neural' ? 0.9 : assignment.lengthScale,
    baseRate: 1.05,
  };
}

function toAssignment(opt: VoiceOption, customLengthScale?: number): SpeakerVoiceAssignment {
  if (opt.engine === 'vits-neural' && opt.vitsVoiceId) {
    return {
      engine: 'vits-neural',
      voice: null,
      vitsVoiceId: opt.vitsVoiceId,
      lengthScale: customLengthScale ?? opt.lengthScale,
      pitch: 1.0,
      baseRate: 1.0,
      label: opt.cleanName,
      quality: 'neural',
    };
  }

  return {
    engine: 'browser',
    voice: opt.voice || null,
    pitch: 1.0,
    baseRate: 1.0,
    label: opt.cleanName,
    quality: opt.quality,
  };
}

/**
 * Dr. Deniz ve Barış için tarayıcının eski yerleşik seslerine bağımlı kalmadan,
 * doğrudan iki farklı 22.05 kHz VITS Derin Sinir Ağı Türkçe Stüdyo sesini seçer:
 * - Dr. Deniz (Kıdemli Akademik Anlatıcı): Eren · Akıcı Akademik Neural HD
 * - Barış (Genç Araştırmacı & Soru Soran): Fahrettin · Akıcı Stüdyo Neural HD
 */
export function selectVoicesForSpeakers(
  options: VoiceOption[],
  preferredDenizId?: string,
  preferredBarisId?: string,
  localOnly = false,
): Record<Speaker, SpeakerVoiceAssignment> {
  const pool = (options.length ? options : discoverTurkishVoices()).filter(
    option => !localOnly || option.engine !== 'browser' || option.voice?.localService,
  );

  const manualDeniz = preferredDenizId ? pool.find(o => o.id === preferredDenizId) : undefined;
  const manualBaris = preferredBarisId ? pool.find(o => o.id === preferredBarisId) : undefined;

  const erenNeural = pool.find(o => o.vitsVoiceId === 'tr_TR-eren-fluid');
  const fahrettinNeural = pool.find(o => o.vitsVoiceId === 'tr_TR-fahrettin-medium');
  const dfkiNeural = pool.find(o => o.vitsVoiceId === 'tr_TR-dfki-medium');
  const fettahNeural = pool.find(o => o.vitsVoiceId === 'tr_TR-fettah-medium');

  const denizPicked = manualDeniz || erenNeural || dfkiNeural || fettahNeural || pool[0];
  const barisPicked =
    manualBaris ||
    (dfkiNeural && dfkiNeural.id !== denizPicked?.id
      ? dfkiNeural
      : fettahNeural && fettahNeural.id !== denizPicked?.id
      ? fettahNeural
      : fahrettinNeural && fahrettinNeural.id !== denizPicked?.id
      ? fahrettinNeural
      : fahrettinNeural) ||
    pool.find(o => o.id !== denizPicked?.id) ||
    denizPicked;

  const denizAssign: SpeakerVoiceAssignment = denizPicked
    ? toAssignment(denizPicked)
    : {
        engine: 'vits-neural',
        voice: null,
        vitsVoiceId: 'tr_TR-eren-fluid',
        lengthScale: 0.88,
        pitch: 1.0,
        baseRate: 1.0,
        label: 'Eren · Akademik Anlatıcı',
        quality: 'neural',
      };

  const barisAssign: SpeakerVoiceAssignment = barisPicked
    ? toAssignment(barisPicked)
    : {
        engine: 'vits-neural',
        voice: null,
        vitsVoiceId: 'tr_TR-dfki-medium',
        lengthScale: 0.92,
        pitch: 1.0,
        baseRate: 1.0,
        label: 'Obadiah · Öğrenci Anlatıcı',
        quality: 'neural',
      };

  const Deniz = withSpeakerTone(denizAssign, 'Deniz');
  if (preferredDenizId === WARM_NARRATOR) {
    const available = pool.filter(v => v.engine === 'browser' && v.voice && (!localOnly || v.voice.localService));
    const preferred = available.find(v => v.gender === 'female') || available[0];
    return {
      Deniz: { engine: 'browser', narration: 'warm', localOnly, voice: preferred?.voice || null,
        pitch: 1.03, baseRate: 0.98, label: 'Deniz · Sıcak anlatım', quality: preferred?.quality || 'neural' },
      Barış: { ...withSpeakerTone(barisAssign, 'Barış'), localOnly },
    };
  }
  if (manualDeniz) Deniz.narration = 'manual';
  return { Deniz: { ...Deniz, localOnly }, Barış: { ...withSpeakerTone(barisAssign, 'Barış'), localOnly } };
}

/**
 * Her iki sunucunun 22.05 kHz VITS Neural Türkçe modellerini arka planda önceden ısıtır.
 */
export function preloadAssignedNeuralVoices(assignments: Record<Speaker, SpeakerVoiceAssignment>): void {
  if (typeof window === 'undefined') return;
  const ordered: VitsTurkishVoiceId[] = [];
  if (assignments.Deniz.engine === 'vits-neural' && assignments.Deniz.vitsVoiceId) {
    ordered.push(assignments.Deniz.vitsVoiceId);
  }
  if (
    assignments.Barış.engine === 'vits-neural' &&
    assignments.Barış.vitsVoiceId &&
    !ordered.includes(assignments.Barış.vitsVoiceId)
  ) {
    ordered.push(assignments.Barış.vitsVoiceId);
  }
  // Önce açılış konuşmacısını (Deniz), ardından Barış'ı sırayla ısıt ki ilk sahne en hızlı başlasın
  ordered.reduce<Promise<void>>(
    (chain, id) => chain.then(() => warmupVitsVoice(id).catch(() => {})),
    Promise.resolve(),
  );
}

const equationCue = /[=≤≥≠<>≈∑√]|\\(?:frac|sqrt)|\d\s*[×÷+/−]\s*\d/;
export function lessonPhrasing(line: string) {
  const formula = equationCue.test(line);
  const rate = formula ? 0.9 : /%\s*\d|\d[.,]\d|\d+\s*(?:TL|₺)/.test(line) ? 0.95 : 1;
  const pauseMs = /\?[”"’)]?\s*$/.test(line) ? 480 : formula ? 300
    : /[.!…][”"’)]?\s*$/.test(line) ? 175 : /[:;]/.test(line.slice(-1)) ? 115 : 65;
  return { rate, pauseMs };
}

/**
 * Sahnedeki cümleleri aynı konuşmacının ardışık sözlerinden oluşan akıcı diyalog bloklarına (Turn) ayırır.
 * Böylece her noktadan sonra ses kesilmez; doğal ve akışkan paragraf tonlaması korunur.
 */
export function buildSceneSpeakerTurns(
  scene: StudioScene,
  startSentenceIndex = 0,
): SpeakerTurn[] {
  const turns: SpeakerTurn[] = [];
  const startIdx = Math.max(0, Math.min(scene.sentences.length - 1, startSentenceIndex));

  for (let i = startIdx; i < scene.sentences.length; i++) {
    const raw = (scene.sentences[i] || '').trim();
    const normalized = normalizeForTurkishSpeech(raw);
    // A bare equation between spoken sentences needs a pause in the audio
    // even when its caption deliberately has no trailing punctuation.
    const spoken = normalized && /[=≤≥≠<>≈]/.test(raw) && !/[.!?,;:]$/.test(normalized)
      ? normalized + '.' : normalized;
    if (!spoken) continue;
    const spk: Speaker = scene.sentenceSpeakers?.[i] || scene.speaker;

    const prev = turns[turns.length - 1];
    const currentTurnChars = prev
      ? prev.spokenSentences.reduce((sum, s) => sum + s.length, 0)
      : 0;

    // İlk konuşma bloğunu (Turn 0) tek cümlede tutarak oynatmanın çok hızlı başlamasını sağla;
    // sonraki bloklarda en fazla 2 cümleyi (~280 karakter) akıcı biçimde birleştir.
    const maxSentencesInPrev = turns.length === 1 ? 1 : 2;
    if (
      prev &&
      prev.speaker === spk &&
      ![raw, prev.displaySentences[prev.displaySentences.length - 1]].some(
        text => text.includes('?') || equationCue.test(text),
      ) &&
      prev.sentenceIndices.length < maxSentencesInPrev &&
      currentTurnChars + spoken.length <= 280
    ) {
      prev.sentenceIndices.push(i);
      prev.displaySentences.push(raw);
      prev.spokenSentences.push(spoken);
    } else {
      turns.push({
        speaker: spk,
        sentenceIndices: [i],
        displaySentences: [raw],
        spokenSentences: [spoken],
      });
    }
  }

  return turns;
}

// ---------------------------------------------------------------- Bulut Gateway Neural TTS Önbelleği
const cloudAudioBlobCache = new Map<string, string>();
const cloudInflight = new Map<string, Promise<string | null>>();
let warmRetryAt = 0;
let cloudTtsFailures = 0;
let cloudRetryAt = 0;

function base64ToBlobUrl(b64: string, mimeType: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/mpeg' });
  return URL.createObjectURL(blob);
}

async function fetchStudioNeuralTts(spokenText: string, speaker: Speaker, warm = false): Promise<string | null> {
  const cacheKey = `${warm ? "warm" : "classic"}::${speaker}::${spokenText}`;
  const cached = cloudAudioBlobCache.get(cacheKey);
  if (cached) return cached;
  if (Date.now() < cloudRetryAt || (warm && Date.now() < warmRetryAt)) return null;

  const existing = cloudInflight.get(cacheKey);
  if (existing) return existing;

  const promise = (async () => {
    const abort = new AbortController();
    const timeout = window.setTimeout(() => {
      cloudRetryAt = Date.now() + 60000;
      abort.abort();
    }, 12000);
    try {
      const { data, error } = await supabase.functions.invoke('study-coach', {
        signal: abort.signal,
        body: { mode: 'tts', text: spokenText, speaker, narration: warm ? 'warm' : undefined },
      });

      // A previous study-coach can return a male default for an unknown option.
      if (warm && data?.audioBase64 && data.narration !== 'warm') {
        warmRetryAt = Date.now() + 5 * 60_000;
        return null;
      }
      if (error || !data || data.fallback || typeof data.audioBase64 !== 'string' || !data.audioBase64.trim()) {
        if (data?.fallback || ++cloudTtsFailures >= 2) cloudRetryAt = Date.now() + 60000;
        return null;
      }

      cloudRetryAt = 0;
      cloudTtsFailures = 0;
      const url = base64ToBlobUrl(data.audioBase64, data.mimeType || 'audio/mpeg');
      cloudAudioBlobCache.set(cacheKey, url);
      if (cloudAudioBlobCache.size > 64) {
        const oldest = cloudAudioBlobCache.keys().next().value;
        URL.revokeObjectURL(cloudAudioBlobCache.get(oldest)!);
        cloudAudioBlobCache.delete(oldest);
      }
      return url;
    } catch {
      cloudTtsFailures += 1;
      if (cloudTtsFailures >= 2) cloudRetryAt = Date.now() + 60000;
      return null;
    } finally {
      window.clearTimeout(timeout);
      cloudInflight.delete(cacheKey);
    }
  })();

  cloudInflight.set(cacheKey, promise);
  return promise;
}

async function synthesizeTurnAudio(
  turn: SpeakerTurn,
  assignments: Record<Speaker, SpeakerVoiceAssignment>,
  preferCloudNeural: boolean,
): Promise<SynthesizedSpeechClip | null> {
  const assign = assignments[turn.speaker] || assignments.Deniz;
  const joinedSpoken = turn.spokenSentences.join(' ');

  if (preferCloudNeural && !assign.localOnly && assign.narration !== 'manual' && turn.speaker === 'Deniz') {
    const cloudUrl = await fetchStudioNeuralTts(joinedSpoken, turn.speaker, assign.narration === 'warm');
    if (cloudUrl) {
      return {
        blobUrl: cloudUrl,
        durationSec: Math.max(1.5, joinedSpoken.length / 13.5),
        envelope: [],
        sentenceEndSec: [],
      };
    }
  }

  // Warm narration can run on machines without a system Turkish voice.
  // Do not start a model download in offline / data-saving mode.
  if (assign.narration === 'warm' && !assign.voice && !assign.localOnly && preferCloudNeural) {
    return synthesizeVitsTurkishTurn(turn.spokenSentences, 'tr_TR-eren-fluid');
  }
  if (assign.engine === 'vits-neural' && assign.vitsVoiceId) {
    return await synthesizeVitsTurkishTurn(
      turn.spokenSentences,
      assign.vitsVoiceId,
      assign.lengthScale,
    );
  }

  return null;
}

/**
 * Ses ayarları menüsünden seçilen anlatıcı sesini anında test etmek için kısa önizleme oynatır.
 */
let activePreviewAudio: HTMLAudioElement | null = null;
let previewId = 0;
let browserPreview = false;
export function stopVoicePreview() {
  previewId++;
  activePreviewAudio?.pause();
  activePreviewAudio = null;
  if (browserPreview) window.speechSynthesis?.cancel();
  browserPreview = false;
}

export async function previewSpeakerVoice(
  assignment: SpeakerVoiceAssignment,
  speaker: Speaker,
  volume = 1.0,
  allowCloud = true,
): Promise<void> {
  if (typeof window === 'undefined') return;
  stopVoicePreview();
  const id = previewId;

  const sampleText =
    assignment.narration === 'warm'
      ? 'Merhaba! Hazırsan birlikte başlayalım. Önce ana fikri bulalım, sonra şemadaki bağlantıları adım adım çözelim.'
      : speaker === 'Deniz'
      ? 'Merhaba arkadaşlar, bugün konumuzun temel kavramlarını ve sınavda öne çıkan noktalarını akıcı biçimde inceleyeceğiz.'
      : 'Hocam, bu mekanizmanın pratikteki etkisini somut bir vaka senaryosu üzerinden birlikte karşılaştırabilir miyiz?';

  if (assignment.narration === 'warm') {
    const url = allowCloud && !assignment.localOnly && await fetchStudioNeuralTts(sampleText, speaker, true);
    if (id !== previewId) return;
    if (url) {
      const audio = new Audio(url);
      activePreviewAudio = audio;
      audio.volume = volume;
      await audio.play();
      return;
    }
    if (!assignment.voice) throw new Error('Bu cihazda kullanılabilir Türkçe ses bulunamadı. Başka bir ses seçebilirsin.');
  }

  if (assignment.engine === 'vits-neural' && assignment.vitsVoiceId) {
    const clip = await synthesizeVitsTurkishTurn(
      [normalizeForTurkishSpeech(sampleText)],
      assignment.vitsVoiceId,
      assignment.lengthScale,
    );
    if (id !== previewId) return;
    if (clip) {
      const audio = new Audio(clip.blobUrl);
      activePreviewAudio = audio;
      audio.volume = Math.max(0.1, Math.min(1, volume));
      await audio.play();
      return;
    }
  }

  if (window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined' && (!assignment.localOnly || assignment.voice?.localService)) {
    browserPreview = true;
    const utter = new SpeechSynthesisUtterance(sampleText);
    utter.lang = assignment.voice?.lang || 'tr-TR';
    if (assignment.voice) utter.voice = assignment.voice;
    utter.pitch = assignment.pitch;
    utter.rate = assignment.baseRate;
    utter.volume = Math.max(0.1, Math.min(1, volume));
    window.speechSynthesis.speak(utter);
  } else throw new Error('Bu cihazda seçilen ses kullanılamıyor.');
}

export interface PlaySceneSpeechOptions {
  scene: StudioScene;
  nextScene?: StudioScene;
  assignments: Record<Speaker, SpeakerVoiceAssignment>;
  playbackSpeed: number;
  volume: number;
  muted: boolean;
  preferCloudNeural?: boolean;
  startSentenceIndex?: number;
  startChar?: number;
  currentVolume?: () => number;
  onVoiceUnavailable?: () => void;
  // A studio player can pause for a decision. Caption-only clients keep their default.
  pauseOnVoiceFailure?: boolean;
  onBrowserSpeech?: () => void;
  onSpeakerChange?: (speaker: Speaker) => void;
  onBoundaryProgress: (sentenceIndex: number, charInSentence: number, boundaryHit: boolean) => void;
  onAudioEnergy?: (mouthOpen: number, viseme: Viseme) => void;
  onBreathPause: (paused: boolean) => void;
  /** Sıradaki konuşma bloğu sentezlenirken true; ses hazır olunca false (sahne saati bekletilir). */
  onBuffering?: (buffering: boolean) => void;
  onComplete: () => void;
}

/** Ses sentezi ağ/WASM nedeniyle takılırsa oynatıcının sonsuza dek beklememesi için üst sınır. */
const TURN_SYNTH_TIMEOUT_MS = 14000;

/**
 * Tüm ders boyunca tek bir paylaşımlı <audio> öğesi kullanılır. Oynat tıklamasında
 * kilidi açıldığı için (Safari/iOS dahil) ses hazırlığı uzun sürse bile otomatik oynatma engeline takılmaz.
 */
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
let sharedStudioAudio: HTMLAudioElement | null = null;

function getStudioAudio(): HTMLAudioElement {
  if (!sharedStudioAudio) {
    sharedStudioAudio = new Audio();
    sharedStudioAudio.preload = 'auto';
  }
  return sharedStudioAudio;
}

// Capture only the studio clip channel. Browser speech synthesis does not expose a media track.
let studioContext: AudioContext | undefined;
let mixer: { ctx: AudioContext; output: AudioNode } | undefined;

// Keep playback and recordings on the same channel. Prepare the whole chain
// before attaching the element, which can only be routed once in a browser.
function attachVoiceChannel(ctx: AudioContext) {
  if (mixer) return mixer;
  const bass = ctx.createBiquadFilter();
  bass.type = 'highpass';
  bass.frequency.value = 70;
  bass.Q.value = 0.7;
  const clarity = ctx.createBiquadFilter();
  clarity.type = 'peaking';
  clarity.frequency.value = 2700;
  clarity.Q.value = 0.86;
  clarity.gain.value = 1.6;
  const level = ctx.createDynamicsCompressor();
  level.threshold.value = -18;
  level.knee.value = 16;
  level.ratio.value = 2.5;
  level.attack.value = 0.008;
  level.release.value = 0.22;
  const output = ctx.createGain();
  output.gain.value = 1.05;
  bass.connect(clarity);
  clarity.connect(level);
  level.connect(output);
  output.connect(ctx.destination);
  const input = ctx.createMediaElementSource(getStudioAudio());
  input.connect(bass);
  mixer = { ctx, output };
  return mixer;
}

function prepareVoiceChannel() {
  if (typeof AudioContext === 'undefined') return;
  try {
    const ctx = studioContext ??= new AudioContext();
    if (ctx.state === 'running') return attachVoiceChannel(ctx);
    // Keep native <audio> usable if the browser declines to resume Web Audio.
    void ctx.resume().then(() => {
      if (ctx.state === 'running') attachVoiceChannel(ctx);
    }).catch(() => {});
  } catch {
    // Audio processing is optional on older mobile engines.
  }
}

export function connectRecordingAudio(stream: MediaStream): (() => void) | undefined {
  if (typeof AudioContext === 'undefined') return;
  try {
    const channel = prepareVoiceChannel() ?? mixer;
    if (!channel) return;
    const capture = channel.ctx.createMediaStreamDestination();
    channel.output.connect(capture);
    capture.stream.getAudioTracks().forEach(track => stream.addTrack(track));
    return () => {
      channel.output.disconnect(capture);
      capture.stream.getTracks().forEach(track => track.stop());
    };
  } catch {
    return;
  }
}

function detachStudioAudio(audio: HTMLAudioElement) {
  audio.onloadedmetadata = null;
  audio.onplaying = null;
  audio.ontimeupdate = null;
  audio.onended = null;
  audio.onerror = null;
  try {
    audio.pause();
  } catch {
    // ignore
  }
}

export function setStudioMasterVolume(volume: number, muted: boolean): void {
  if (typeof window === 'undefined') return;
  if (sharedStudioAudio) {
    sharedStudioAudio.volume = muted ? 0 : Math.max(0, Math.min(1, volume));
  }
}

export function unlockStudioAudio(): void {
  if (typeof window === 'undefined') return;
  prepareVoiceChannel();
  const audio = getStudioAudio();
  if (audio.src && audio.src !== SILENT_WAV && !audio.paused) return;
  try {
    detachStudioAudio(audio);
    audio.muted = true;
    audio.src = SILENT_WAV;
    const p = audio.play();
    const restore = () => {
      if (audio.src === SILENT_WAV) {
        try {
          audio.pause();
        } catch {
          // ignore
        }
      }
      audio.muted = false;
    };
    if (p && typeof p.then === 'function') p.then(restore).catch(restore);
    else restore();
  } catch {
    audio.muted = false;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise(resolve => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, ms);
    promise
      .then(v => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(v);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(null);
        }
      });
  });
}

/**
 * Sahneyi konuşmacı diyalog blokları (Turn) halinde, sıfır arka plan uğultusuyla,
 * cümle aralarında kesilmeden akıcı Türkçe diksiyonla seslendirir.
 */
export function playSceneConversationally(opts: PlaySceneSpeechOptions): () => void {
  const {
    scene,
    assignments,
    playbackSpeed,
    volume,
    muted,
    preferCloudNeural = true,
    startSentenceIndex = 0,
    startChar = 0,
    onSpeakerChange,
    onBoundaryProgress,
    onAudioEnergy,
    onBreathPause,
    onBuffering,
    onComplete,
  } = opts;

  if (typeof window === 'undefined') {
    return () => {};
  }

  // Stable blocks let seeks and speed changes reuse the original clip.
  const turns = buildSceneSpeakerTurns(scene).filter(t =>
    t.sentenceIndices[t.sentenceIndices.length - 1] >= startSentenceIndex);
  if (!turns.length) {
    const timer = window.setTimeout(onComplete, 0);
    return () => window.clearTimeout(timer);
  }
  const first = turns[0];
  const firstPart = Math.max(0, first.sentenceIndices.indexOf(startSentenceIndex));
  const firstChar = first.sentenceIndices[firstPart] === startSentenceIndex
    ? Math.min(first.displaySentences[firstPart].length, Math.max(0, startChar)) : 0;
  const volumeNow = () => Math.max(0, Math.min(1, opts.currentVolume?.() ?? volume));

  let cancelled = false;
  let pauseTimer: number | null = null;
  let watchdog: number | undefined;
  let browserUnavailable = false;
  const armWatchdog = (cb: () => void, delay: number) => {
    window.clearTimeout(watchdog);
    watchdog = window.setTimeout(cb, delay);
  };
  let activeAudio: HTMLAudioElement | null = null;
  let rafEnergyId: number | null = null;

  const silent = muted || volume <= 0.01;
  const synth = !silent && 'speechSynthesis' in window ? window.speechSynthesis : null;
  stopVoicePreview();

  const prefetchTurn = (tIdx: number) => {
    if (cancelled) return;
    const next = turns[tIdx] || (opts.nextScene && buildSceneSpeakerTurns(opts.nextScene)[0]);
    if (next) synthesizeTurnAudio(next, assignments, preferCloudNeural).catch(() => {});
  };

  const scheduleNextTurn = (tIdx: number) => {
    if (cancelled) return;
    const finishedTurn = turns[tIdx];
    const lastPos = finishedTurn.sentenceIndices.length - 1;
    const lastSIdx = finishedTurn.sentenceIndices[lastPos];
    const lastDisplay = finishedTurn.displaySentences[lastPos] || '';

    onBoundaryProgress(lastSIdx, lastDisplay.length, true);
    onAudioEnergy?.(0.02, 'rest');

    if (tIdx + 1 >= turns.length) {
      onBreathPause(true);
      const endPause = Math.round(Math.max(280, lessonPhrasing(lastDisplay).pauseMs) / Math.max(0.75, playbackSpeed));
      pauseTimer = window.setTimeout(() => {
        if (!cancelled) {
          onBreathPause(false);
          onComplete();
        }
      }, endPause);
      return;
    }

    onBreathPause(true);
    const nextTurn = turns[tIdx + 1];
    const handoffMs = lessonPhrasing(lastDisplay).pauseMs + (nextTurn.speaker !== finishedTurn.speaker ? 75 : 0);
    const pauseMs = Math.round(handoffMs / Math.max(0.75, playbackSpeed));

    pauseTimer = window.setTimeout(() => {
      speakTurnAt(tIdx + 1);
    }, pauseMs);
  };

  const playTurnClipWithSync = async (
    clip: SynthesizedSpeechClip,
    turn: SpeakerTurn,
    tIdx: number,
  ): Promise<boolean> => {
    if (cancelled) return true;
    const audio = getStudioAudio();
    detachStudioAudio(audio);
    audio.muted = false;
    audio.src = clip.blobUrl;
    activeAudio = audio;
    const phrasing = lessonPhrasing(turn.displaySentences.join(' '));
    audio.preservesPitch = true;
    audio.playbackRate = Math.max(0.65, Math.min(2, playbackSpeed * phrasing.rate));
    audio.volume = volumeNow();

    // Eğer bulut sesi nedeniyle sentenceEndSec boşsa karakter ağırlıklı zaman sınırları üret
    // The spoken form of a short formula can take longer than an entire
    // caption. Use identical timing weights when playing and seeking a clip.
    const totalSpokenChars = Math.max(
      1,
      turn.spokenSentences.reduce((acc, s) => acc + Math.max(1, s.length), 0),
    );

    const syncLoop = () => {
      if (cancelled || !activeAudio) return;
      const dur = activeAudio.duration && Number.isFinite(activeAudio.duration)
        ? activeAudio.duration
        : clip.durationSec || 1;
      const cur = activeAudio.currentTime || 0;

      // O an konuşulan cümleyi ve cümle içi karakter indeksini örneklem-hassasiyetli bul
      let subIdx = 0;
      let segStartSec = 0;
      let segEndSec = dur;

      if (clip.sentenceEndSec.length === turn.sentenceIndices.length && clip.durationSec > 0) {
        const scale = dur / clip.durationSec;
        for (let k = 0; k < clip.sentenceEndSec.length; k++) {
          const endScaled = clip.sentenceEndSec[k] * scale;
          if (cur <= endScaled || k === clip.sentenceEndSec.length - 1) {
            subIdx = k;
            segStartSec = k === 0 ? 0 : clip.sentenceEndSec[k - 1] * scale;
            segEndSec = endScaled;
            break;
          }
        }
      } else {
        let cumChars = 0;
        for (let k = 0; k < turn.displaySentences.length; k++) {
          const prevEnd = (cumChars / totalSpokenChars) * dur;
          cumChars += Math.max(1, turn.spokenSentences[k].length);
          const curEnd = (cumChars / totalSpokenChars) * dur;
          if (cur <= curEnd || k === turn.displaySentences.length - 1) {
            subIdx = k;
            segStartSec = prevEnd;
            segEndSec = curEnd;
            break;
          }
        }
      }

      const activeSIdx = turn.sentenceIndices[subIdx];
      const dispSent = turn.displaySentences[subIdx] || '';
      const localRatio = Math.max(
        0,
        Math.min(1, (cur - segStartSec) / Math.max(0.12, segEndSec - segStartSec)),
      );
      const charPos = Math.min(dispSent.length, Math.floor(localRatio * dispSent.length));
      onBoundaryProgress(activeSIdx, charPos, true);

      const ch = dispSent.charAt(charPos);
      const v = visemeFromTurkishChar(ch);
      if (clip.envelope && clip.envelope.length > 0) {
        const envPos = clip.durationSec > 0 ? (cur / Math.max(0.15, dur)) * clip.durationSec : cur;
        const envIdx = Math.min(clip.envelope.length - 1, Math.max(0, Math.floor(envPos * 50)));
        const rmsEnergy = clip.envelope[envIdx] ?? 0;
        const blendedOpen = rmsEnergy < 0.035 ? 0.02 : Math.min(1, rmsEnergy * 0.72 + v.open * 0.38);
        onAudioEnergy?.(blendedOpen, rmsEnergy < 0.03 ? 'rest' : v.viseme);
      } else {
        onAudioEnergy?.(v.open, v.viseme);
      }

      rafEnergyId = requestAnimationFrame(syncLoop);
    };

    return new Promise<boolean>(resolve => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (cancelled || settled) return;
        settled = true;
        window.clearTimeout(watchdog);
        if (rafEnergyId !== null) cancelAnimationFrame(rafEnergyId);
        rafEnergyId = null;
        detachStudioAudio(audio);
        activeAudio = null;
        if (ok) scheduleNextTurn(tIdx);
        resolve(ok);
      };
      let previous = -1;
      const checkProgress = () => {
        if (cancelled || settled || previous === audio.currentTime) return;
        previous = audio.currentTime;
        armWatchdog(() => finish(false), 6500);
      };
      audio.onloadedmetadata = () => {
        if (cancelled || settled || tIdx || !Number.isFinite(audio.duration)) return;
        const ratio = firstChar / Math.max(1, turn.displaySentences[firstPart].length);
        const ends = clip.sentenceEndSec;
        if (ends.length === turn.sentenceIndices.length && clip.durationSec > 0) {
          const begin = ends[firstPart - 1] || 0;
          audio.currentTime = audio.duration * (begin + (ends[firstPart] - begin) * ratio) / clip.durationSec;
        } else {
          const before = turn.spokenSentences.slice(0, firstPart).join('').length;
          audio.currentTime = audio.duration * (before + ratio * turn.spokenSentences[firstPart].length) / totalSpokenChars;
        }
      };
      audio.ontimeupdate = checkProgress;
      audio.onplaying = () => {
        if (rafEnergyId === null) rafEnergyId = requestAnimationFrame(syncLoop);
        checkProgress();
      };
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);
      checkProgress();
      audio.play().catch(() => finish(false));
    });
  };

  // The same logical clock drives captions, diagrams, seeking and resume.
  const readSilently = (turn: SpeakerTurn, tIdx: number) => {
    const start = performance.now();
    const initial = tIdx === 0 ? firstPart : 0;
    const tick = () => {
      if (cancelled) return;
      let chars = (performance.now() - start) * playbackSpeed * scene.totalChars / (1000 * scene.durationSec)
        + (tIdx === 0 ? firstChar : 0);
      for (let j = initial; j < turn.sentenceIndices.length; j++) {
        const length = turn.displaySentences[j].length;
        if (chars < length) {
          onBoundaryProgress(turn.sentenceIndices[j], chars, false);
          rafEnergyId = requestAnimationFrame(tick);
          return;
        }
        chars -= length;
      }
      scheduleNextTurn(tIdx);
    };
    tick();
  };

  const captionsOnly = (turn: SpeakerTurn, tIdx: number) => {
    if (cancelled) return;
    browserUnavailable = true;
    opts.onVoiceUnavailable?.();
    if (!opts.pauseOnVoiceFailure && !cancelled) readSilently(turn, tIdx);
  };

  const speakTurnViaBrowserFallback = async (turn: SpeakerTurn, tIdx: number) => {
    if (cancelled) return;
    if (!synth || browserUnavailable || typeof SpeechSynthesisUtterance === 'undefined') return captionsOnly(turn, tIdx);
    await waitForBrowserVoicesReady(350);
    if (cancelled) return;

    const assignment = assignments[turn.speaker] || assignments.Deniz;
    const candidates = discoverTurkishVoices().filter(v => v.engine === 'browser' && v.voice
      && (!assignment.localOnly || v.voice.localService));
    const primary = (assignment.voice && (!assignment.localOnly || assignment.voice.localService)
      ? assignment.voice : null) || (assignment.narration === 'warm'
        ? candidates.find(v => v.gender === 'female')?.voice : undefined) || candidates[0]?.voice;
    if (!primary && (assignment.localOnly || synth.getVoices().length)) return captionsOnly(turn, tIdx);
    const other = candidates.filter(v => v.voice !== primary && (!primary?.voiceURI || v.voice?.voiceURI !== primary.voiceURI));
    const backup = (other.find(v => v.voice?.localService) || other[0])?.voice;

    // SpeechSynthesis cannot seek. Start at the containing word and keep the
    // original sentence coordinates for highlighting and subsequent seeks.
    const from = tIdx === 0 ? firstPart : 0;
    const skip = tIdx === 0 ? wordStart(turn.displaySentences[from], firstChar) : 0;
    const parts = turn.spokenSentences.slice(from);
    if (skip) parts[0] = normalizeForTurkishSpeech(turn.displaySentences[from].slice(skip));
    const joinedSpoken = parts.join(' ');
    const attempt = (chosenVoice?: SpeechSynthesisVoice) => {
      if (cancelled) return;
      const utter = new SpeechSynthesisUtterance(joinedSpoken);
      utter.lang = chosenVoice?.lang || 'tr-TR';
      if (chosenVoice) utter.voice = chosenVoice;
      utter.pitch = assignment.pitch;
      const phrasing = lessonPhrasing(turn.displaySentences.slice(from).join(' '));
      utter.rate = Math.max(0.65, Math.min(2, assignment.baseRate * playbackSpeed * phrasing.rate));
      utter.volume = volumeNow();

      let cursor = 0;
      const bounds = parts.map((part, i) => {
        const begin = cursor;
        cursor += part.length + 1;
        return { begin, length: part.length, index: turn.sentenceIndices[from + i],
          offset: i ? 0 : skip, display: turn.displaySentences[from + i].length };
      });
      let settled = false;
      let started = false;
      let anchor = 0;
      let anchorTime = 0;
      const emit = (position: number, boundary: boolean) => {
        const seg = bounds.find(b => position <= b.begin + b.length) || bounds[bounds.length - 1];
        const ratio = Math.min(1, Math.max(0, (position - seg.begin) / Math.max(1, seg.length)));
        onBoundaryProgress(seg.index, seg.offset + ratio * (seg.display - seg.offset), boundary);
      };
      const finish = (failed: boolean) => {
        if (settled || cancelled) return;
        settled = true;
        window.clearTimeout(watchdog);
        if (rafEnergyId !== null) cancelAnimationFrame(rafEnergyId);
        rafEnergyId = null;
        if (failed) {
          synth.cancel();
          if (!started && backup && chosenVoice !== backup) attempt(backup);
          else captionsOnly(turn, tIdx);
        } else scheduleNextTurn(tIdx);
      };
      // Some mobile engines never emit word boundaries, or fail without onerror.
      const start = () => {
        if (cancelled || settled || started) return;
        started = true;
        opts.onBrowserSpeech?.();
        anchorTime = performance.now();
        armWatchdog(() => finish(true), 5500 + joinedSpoken.length * 180 / utter.rate);
        const interpolate = () => {
          if (cancelled || settled) return;
          const estimated = anchor + (performance.now() - anchorTime) * 0.0134 * utter.rate;
          emit(Math.min(joinedSpoken.length - 1, estimated), false);
          rafEnergyId = requestAnimationFrame(interpolate);
        };
        interpolate();
      };
      utter.onstart = start;
      utter.onboundary = ev => {
        if (cancelled || settled || !Number.isFinite(ev.charIndex)) return;
        start();
        anchor = ev.charIndex;
        anchorTime = performance.now();
        emit(anchor, true);
      };
      utter.onend = () => finish(!started);
      utter.onerror = () => finish(true);
      armWatchdog(() => synth.speaking ? start() : finish(true), 3500);
      try { synth.speak(utter); } catch { finish(true); }
    };
    attempt(primary);
  };

  const speakTurnAt = async (tIdx: number) => {
    if (cancelled) return;
    if (tIdx >= turns.length) {
      onBreathPause(false);
      onComplete();
      return;
    }

    const turn = turns[tIdx];
    onSpeakerChange?.(turn.speaker);
    onBreathPause(false);
    onBoundaryProgress(turn.sentenceIndices[tIdx ? 0 : firstPart], tIdx ? 0 : firstChar, false);

    if (silent) {
      readSilently(turn, tIdx);
      return;
    }

    onBuffering?.(true);
    const clip = await withTimeout(
      synthesizeTurnAudio(turn, assignments, preferCloudNeural).catch(() => null),
      TURN_SYNTH_TIMEOUT_MS,
    );
    if (cancelled) return;
    onBuffering?.(false);

    if (clip) {
      prefetchTurn(tIdx + 1);
      const ok = await playTurnClipWithSync(clip, turn, tIdx).catch(() => false);
      if (ok) return;
    }

    // Yalnızca kullanıcı tarayıcı sesi seçtiyse veya WASM engellendiyse tarayıcı sesine düş
    await speakTurnViaBrowserFallback(turn, tIdx).catch(() => captionsOnly(turn, tIdx));
  };

  speakTurnAt(0);

  return () => {
    cancelled = true;
    if (pauseTimer !== null) window.clearTimeout(pauseTimer);
    window.clearTimeout(watchdog);
    if (rafEnergyId !== null) cancelAnimationFrame(rafEnergyId);
    if (activeAudio) {
      try {
        detachStudioAudio(activeAudio);
      } catch {
        // ignore
      }
      activeAudio = null;
    }
    try {
      synth?.cancel();
    } catch {
      // ignore
    }
  };
}
