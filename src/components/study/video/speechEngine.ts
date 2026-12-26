// EconNotes Türkçe ders seslendirmesi. Yalnızca kullanıcı sessiz modu seçerse
// zamanlayıcıyla ilerle. Ses kurulamazsa oynatıcıya yeniden deneme fırsatı ver.
import { parseLinearLesson, numberTr } from './linearLesson';
import { supabase } from '@/integrations/supabase/client';
import type { Speaker, StudioScene } from './sceneModel';
import {
  VITS_TURKISH_VOICES,
  synthesizeVitsTurkishTurn,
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

export interface SpeakerVoiceAssignment {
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
  let t = (raw || '').trim();
  if (!t) return '';
  const model = parseLinearLesson(t);
  if (model) {
    const { a, b, x, y } = model;
    const say = (v: number) => numberTr(v).replace('-', 'eksi ').replace(',0', ' virgül sıfır ').replace(',', ' virgül ');
    return y + ' eşittir ' + say(a) + (b < 0 ? ' eksi ' : ' artı ') + say(Math.abs(b)) + ' çarpı ' + x + '.';
  }

  // Sahne başı numaralandırma rozetlerini ("01 · Bağlam ve Durum") doğal konuşmaya çevir
  t = t.replace(/\b0?(\d)\s*·\s*/g, (_, d) => {
    const n = Number(d);
    return ORDINAL_TR[n] ? `${ORDINAL_TR[n]} aşama olan ` : '';
  });

  // Preserve signs and operation order in spoken formulas instead of reading "/" as "veya".
  t = t.replace(/(^|[\s(])[−-](?=\d)/g, '$1eksi ');
  if (/[=≤≥≈]|\d\s*[/×÷]\s*\d/.test(t)) {
    t = t.replace(/\(/g, ' parantez aç ').replace(/\)/g, ' parantez kapat ')
      .replace(/<=|≤/g, ' küçük eşit ').replace(/>=|≥/g, ' büyük eşit ')
      .replace(/=/g, ' eşittir ').replace(/≈/g, ' yaklaşık ')
      .replace(/\+/g, ' artı ').replace(/[−-]/g, ' eksi ')
      .replace(/[×*]/g, ' çarpı ').replace(/[/÷]/g, ' bölü ');
  }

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
  if (typeof window === 'undefined' || !window.speechSynthesis) {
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

// Keep local Turkish voices accessible even when online voices fail.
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

  if (typeof window === 'undefined' || !window.speechSynthesis) {
    return vitsOptions;
  }

  const all = window.speechSynthesis.getVoices() || [];
  const trVoices = all.filter(
    v => /^tr([-_]|$)/i.test(v.lang),
  );

  const browserOptions: VoiceOption[] = trVoices.map(v => {
    const n = v.name.toLowerCase();
    let score = /tolga|espeak|desktop|sapi/i.test(n) ? 45 : 62;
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
): Record<Speaker, SpeakerVoiceAssignment> {
  const pool = options.length > 0 ? options : discoverTurkishVoices();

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

  return {
    Deniz: withSpeakerTone(denizAssign, 'Deniz'),
    Barış: withSpeakerTone(barisAssign, 'Barış'),
  };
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
    const spoken = normalizeForTurkishSpeech(raw);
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
let cloudTtsFailures = 0;
let cloudTtsState: 'unknown' | 'available' | 'unavailable' = 'unknown';

function base64ToBlobUrl(b64: string, mimeType: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/mpeg' });
  return URL.createObjectURL(blob);
}

async function fetchStudioNeuralTts(spokenText: string, speaker: Speaker): Promise<string | null> {
  const cacheKey = `${speaker}::${spokenText}`;
  const cached = cloudAudioBlobCache.get(cacheKey);
  if (cached) return cached;
  if (cloudTtsState === 'unavailable') return null;

  const existing = cloudInflight.get(cacheKey);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const { data, error } = await supabase.functions.invoke('study-coach', {
        body: { mode: 'tts', text: spokenText, speaker },
      });

      if (error || !data || data.fallback || typeof data.audioBase64 !== 'string' || !data.audioBase64.trim()) {
        // Sunucu açıkça fallback döndürdüyse doğrudan yerel 22.05kHz VITS Neural motoruna kilitlen
        // Tek bir hata yüzünden kalıcı olarak robotik sese düşme; art arda 4 hatadan sonra bırak.
        cloudTtsFailures += 1;
        if (cloudTtsFailures >= 4) cloudTtsState = 'unavailable';
        return null;
      }

      cloudTtsState = 'available';
      cloudTtsFailures = 0;
      const url = base64ToBlobUrl(data.audioBase64, data.mimeType || 'audio/mpeg');
      if (cloudAudioBlobCache.size >= 64) {
        const firstKey = cloudAudioBlobCache.keys().next().value;
        if (firstKey) {
          URL.revokeObjectURL(cloudAudioBlobCache.get(firstKey)!);
          cloudAudioBlobCache.delete(firstKey);
        }
      }
      cloudAudioBlobCache.set(cacheKey, url);
      return url;
    } catch {
      cloudTtsFailures += 1;
      if (cloudTtsFailures >= 4) cloudTtsState = 'unavailable';
      return null;
    } finally {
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
  if (assign.engine === 'browser') return null;
  const joinedSpoken = turn.spokenSentences.join(' ');

  const local = () => assign.vitsVoiceId
    ? synthesizeVitsTurkishTurn(turn.spokenSentences, assign.vitsVoiceId, assign.lengthScale)
    : Promise.resolve(null);
  if (!preferCloudNeural || turn.speaker !== 'Deniz') return local();

  const cloud = fetchStudioNeuralTts(joinedSpoken, turn.speaker).then(blobUrl =>
    blobUrl ? { blobUrl, durationSec: Math.max(1.5, joinedSpoken.length / 13.5),
      envelope: [], sentenceEndSec: [] } : null);
  const quick = await withTimeout(cloud, 3500);
  if (quick) return quick;
  // A slow cloud response can still win while the local model is loading.
  const localClip = local();
  return (await Promise.race([cloud, localClip])) || (await localClip) || cloud;
}

/**
 * Ses ayarları menüsünden seçilen anlatıcı sesini anında test etmek için kısa önizleme oynatır.
 */
let activePreviewAudio: HTMLAudioElement | null = null;
let previewId = 0;
let previewUtterance: SpeechSynthesisUtterance | undefined;
export function stopVoicePreview() {
  previewId++;
  activePreviewAudio?.pause();
  activePreviewAudio = null;
  if (previewUtterance) {
    previewUtterance = undefined;
    window.speechSynthesis?.cancel();
  }
}

export async function previewSpeakerVoice(
  assignment: SpeakerVoiceAssignment,
  speaker: Speaker,
  volume = 1.0,
): Promise<void> {
  if (typeof window === 'undefined') return;
  stopVoicePreview();
  const id = previewId;

  const sampleText =
    speaker === 'Deniz'
      ? 'Merhaba arkadaşlar, bugün konumuzun temel kavramlarını ve sınavda öne çıkan noktalarını akıcı biçimde inceleyeceğiz.'
      : 'Hocam, bu mekanizmanın pratikteki etkisini somut bir vaka senaryosu üzerinden birlikte karşılaştırabilir miyiz?';

  if (assignment.engine === 'vits-neural' && assignment.vitsVoiceId) {
    const clip = await withTimeout(synthesizeVitsTurkishTurn(
      [normalizeForTurkishSpeech(sampleText)],
      assignment.vitsVoiceId,
      assignment.lengthScale,
    ), 8000);
    if (previewId !== id) return;
    if (clip) {
      const audio = new Audio(clip.blobUrl);
      activePreviewAudio = audio;
      audio.volume = Math.max(0.1, Math.min(1, volume));
      await audio.play();
      return;
    }
  }

  if (assignment.voice && window.speechSynthesis) {
    const utter = new SpeechSynthesisUtterance(sampleText);
    utter.lang = assignment.voice?.lang || 'tr-TR';
    if (assignment.voice) utter.voice = assignment.voice;
    utter.pitch = assignment.pitch;
    utter.rate = assignment.baseRate;
    utter.volume = Math.max(0.1, Math.min(1, volume));
    previewUtterance = utter;
    return new Promise<void>((resolve, reject) => {
      utter.onend = () => { if (id === previewId) previewUtterance = undefined; resolve(); };
      utter.onerror = () => id === previewId ? reject(new Error('Ses başlatılamadı')) : resolve();
      window.speechSynthesis.speak(utter);
    });
  }
  throw new Error('Ses hazırlanamadı');
}

export interface PlaySceneSpeechOptions {
  scene: StudioScene;
  assignments: Record<Speaker, SpeakerVoiceAssignment>;
  playbackSpeed: number;
  volume: number;
  getVolume?: () => number;
  muted: boolean;
  preferCloudNeural?: boolean;
  startSentenceIndex?: number;
  startChar?: number;
  localOnly?: boolean;
  onAudioUnavailable: () => void;
  onVoiceSource?: (source: 'clip' | 'browser' | 'muted') => void;
  onSpeakerChange?: (speaker: Speaker) => void;
  onBoundaryProgress: (sentenceIndex: number, charInSentence: number, boundaryHit: boolean) => void;
  onAudioEnergy?: (mouthOpen: number, viseme: Viseme) => void;
  onBreathPause: (paused: boolean) => void;
  /** Sıradaki konuşma bloğu sentezlenirken true; ses hazır olunca false (sahne saati bekletilir). */
  onBuffering?: (buffering: boolean) => void;
  onComplete: () => void;
}

/** Ses sentezi ağ/WASM nedeniyle takılırsa oynatıcının sonsuza dek beklememesi için üst sınır. */
const TURN_SYNTH_TIMEOUT_MS = 12000;

/**
 * Tüm ders boyunca tek bir paylaşımlı <audio> öğesi kullanılır. Oynat tıklamasında
 * kilidi açıldığı için (Safari/iOS dahil) ses hazırlığı uzun sürse bile otomatik oynatma engeline takılmaz.
 */
const SILENT_WAV = 'data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
let sharedStudioAudio: HTMLAudioElement | null = null;

function getStudioAudio(): HTMLAudioElement {
  if (!sharedStudioAudio) {
    sharedStudioAudio = new Audio();
    sharedStudioAudio.preload = 'auto';
  }
  return sharedStudioAudio;
}

// Capture only the studio clip channel. Browser speech synthesis does not expose a media track.
let mixer: { ctx: AudioContext; input: MediaElementAudioSourceNode } | undefined;
export function connectRecordingAudio(stream: MediaStream): (() => void) | undefined {
  if (typeof AudioContext === 'undefined') return;
  try {
    if (!mixer) {
      const ctx = new AudioContext();
      const input = ctx.createMediaElementSource(getStudioAudio());
      input.connect(ctx.destination);
      mixer = { ctx, input };
    }
    const { ctx, input } = mixer;
    void ctx.resume().catch(() => {});
    const output = ctx.createMediaStreamDestination();
    input.connect(output);
    output.stream.getAudioTracks().forEach(track => stream.addTrack(track));
    return () => {
      input.disconnect(output);
      output.stream.getTracks().forEach(track => track.stop());
    };
  } catch {
    return;
  }
}

function detachStudioAudio(audio: HTMLAudioElement) {
  audio.onplaying = null;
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
  if (mixer?.ctx.state === 'suspended') void mixer.ctx.resume().catch(() => {});
  if (typeof window === 'undefined') return;
  const audio = getStudioAudio();
  if (audio.src && audio.src !== SILENT_WAV && !audio.paused) return;
  try {
    detachStudioAudio(audio);
    audio.muted = false;
    audio.src = SILENT_WAV;
    const p = audio.play();
    const restore = () => {
      if (audio.src === SILENT_WAV) {
        try {
          audio.pause();
        } catch {
          // ignore
        }
        audio.muted = false;
      }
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

  const turns = buildSceneSpeakerTurns(scene, startSentenceIndex);
  if (!turns.length) {
    const done = window.setTimeout(onComplete, 0);
    return () => window.clearTimeout(done);
  }
  // Resume from a complete word. Keep offsets in display text even when speech
  // expands a token (e.g. GSYH) into multiple words.
  const first = turns[0];
  const line = first.displaySentences[0];
  let skip = Math.min(line.length - 1, Math.max(0, Math.floor(opts.startChar || 0)));
  while (skip > 0 && !/\s/.test(line[skip - 1])) skip--;
  if (skip && line.slice(skip).trim()) {
    first.displaySentences[0] = line.slice(skip);
    first.spokenSentences[0] = normalizeForTurkishSpeech(line.slice(skip));
  } else skip = 0;
  const report = (idx: number, char: number, boundary: boolean) =>
    onBoundaryProgress(idx, char + (idx === first.sentenceIndices[0] ? skip : 0), boundary);

  let cancelled = false;
  let pauseTimer: number | null = null;
  let cancelPending: (() => void) | undefined;
  let activeAudio: HTMLAudioElement | null = null;
  let rafEnergyId: number | null = null;

  const silent = muted || volume <= 0;
  const synth = !silent && typeof SpeechSynthesisUtterance !== 'undefined' ? window.speechSynthesis : null;
  const browserFallback = new Set<Speaker>();
  const browserVoices = () => discoverTurkishVoices()
    .filter(v => v.voice && (!opts.localOnly || v.voice.localService))
    .map(v => v.voice!);
  const unavailable = () => {
    if (cancelled) return;
    onBuffering?.(false);
    opts.onAudioUnavailable();
  };

  const prefetchTurn = (tIdx: number) => {
    if (cancelled || tIdx >= turns.length || browserFallback.has(turns[tIdx].speaker)) return;
    synthesizeTurnAudio(turns[tIdx], assignments, preferCloudNeural && !opts.localOnly).catch(() => {});
  };

  const scheduleNextTurn = (tIdx: number) => {
    if (cancelled) return;
    const finishedTurn = turns[tIdx];
    const lastPos = finishedTurn.sentenceIndices.length - 1;
    const lastSIdx = finishedTurn.sentenceIndices[lastPos];
    const lastDisplay = finishedTurn.displaySentences[lastPos] || '';

    report(lastSIdx, lastDisplay.length, true);
    onAudioEnergy?.(0.02, 'rest');

    if (tIdx + 1 >= turns.length) {
      onBreathPause(true);
      const endPause = Math.round(280 / Math.max(0.75, playbackSpeed));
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
    const handoffMs = nextTurn.speaker !== finishedTurn.speaker ? 210 : 140;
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
    const speakerBoost = turn.speaker === 'Barış' ? 1.08 : 1;
    audio.playbackRate = Math.max(0.7, Math.min(1.75, playbackSpeed * speakerBoost));
    audio.volume = Math.max(0, Math.min(1, opts.getVolume?.() ?? volume));

    // Eğer bulut sesi nedeniyle sentenceEndSec boşsa karakter ağırlıklı zaman sınırları üret
    const totalDispChars = Math.max(
      1,
      turn.displaySentences.reduce((acc, s) => acc + Math.max(1, s.length), 0),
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
          const prevEnd = (cumChars / totalDispChars) * dur;
          cumChars += Math.max(1, turn.displaySentences[k].length);
          const curEnd = (cumChars / totalDispChars) * dur;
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
      const charPos = Math.min(dispSent.length, localRatio * dispSent.length);
      report(activeSIdx, charPos, true);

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

    const cleanupAudio = () => {
      detachStudioAudio(audio);
      if (rafEnergyId !== null) {
        cancelAnimationFrame(rafEnergyId);
        rafEnergyId = null;
      }
      activeAudio = null;
    };

    return new Promise<boolean>(resolve => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        window.clearInterval(watch);
        cancelPending = undefined;
        cleanupAudio();
        if (ok && !cancelled) scheduleNextTurn(tIdx);
        resolve(ok);
      };
      let lastTime = 0;
      // A play() promise can remain pending, or playback may stall mid-clip.
      const watch = window.setInterval(() => {
        if (lastTime === audio.currentTime) finish(false);
        lastTime = audio.currentTime;
      }, 4000);
      cancelPending = () => finish(false);
      audio.onplaying = () => {
        if (settled || cancelled) return;
        if (rafEnergyId === null) prefetchTurn(tIdx + 1);
        opts.onVoiceSource?.('clip');
        onBuffering?.(false);
        if (rafEnergyId === null) rafEnergyId = requestAnimationFrame(syncLoop);
      };
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);
      try { audio.play().catch(() => finish(false)); } catch { finish(false); }
    });
  };

  // Timed captions are only used when explicitly muted.
  const readSilently = (turn: SpeakerTurn, tIdx: number) => {
    const start = performance.now();
    const lengths = turn.displaySentences.map(s => Math.max(1.6, s.length / 13.4));
    const tick = () => {
      if (cancelled) return;
      let elapsed = (performance.now() - start) * playbackSpeed / 1000;
      for (let j = 0; j < lengths.length; j++) {
        if (elapsed < lengths[j]) {
          const ratio = elapsed / lengths[j];
          report(turn.sentenceIndices[j], ratio * turn.displaySentences[j].length, false);
          rafEnergyId = requestAnimationFrame(tick);
          return;
        }
        elapsed -= lengths[j];
      }
      scheduleNextTurn(tIdx);
    };
    tick();
  };

  const speakTurnViaBrowserFallback = async (turn: SpeakerTurn, tIdx: number) => {
    if (cancelled) return;
    if (!synth) return unavailable();
    if (!synth.getVoices().length) await waitForBrowserVoicesReady(350);
    if (cancelled) return;

    const assignment = assignments[turn.speaker] || assignments.Deniz;
    const available = browserVoices();
    const selected = assignment.voice;
    const primary = selected && (!opts.localOnly || selected.localService) ? selected : available[0];
    // Try one distinct backup, preferring an installed voice if a network voice failed.
    const backup = available.find(v => v.localService && v !== primary) || available.find(v => v !== primary);
    const candidates = primary ? [primary, ...(backup ? [backup] : [])] : [];
    if (!candidates.length && (opts.localOnly || synth.getVoices().length)) return unavailable();

    const joinedSpoken = turn.spokenSentences.join(' ');
    // Birleşik metin üzerindeki karakter sınırlarını ilgili sahne cümlelerine eşle
    const spokenBounds: Array<{ start: number; end: number; sIdx: number; dispLen: number }> = [];
    let cursor = 0;
    for (let k = 0; k < turn.spokenSentences.length; k++) {
      const len = turn.spokenSentences[k].length;
      spokenBounds.push({
        start: cursor,
        end: cursor + len,
        sIdx: turn.sentenceIndices[k],
        dispLen: turn.displaySentences[k].length,
      });
      cursor += len + 1;
    }

    const attempt = (index: number) => {
      if (cancelled) return;
      const voice = candidates[index];
      const utter = new SpeechSynthesisUtterance(joinedSpoken);
      utter.lang = voice?.lang || 'tr-TR';
      if (voice) utter.voice = voice;
      utter.pitch = assignment.pitch;
      utter.rate = Math.max(0.75, Math.min(1.75, assignment.baseRate * playbackSpeed));
      utter.volume = Math.max(0, Math.min(1, opts.getVolume?.() ?? volume));
      let settled = false;
      let started = false;
      let timer: number;
      let anchor = 0;
      let since = 0;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        cancelPending = undefined;
        if (rafEnergyId !== null) cancelAnimationFrame(rafEnergyId);
        rafEnergyId = null;
        if (!ok) synth.cancel();
        if (cancelled) return;
        if (ok) scheduleNextTurn(tIdx);
        else if (candidates[index + 1] && !started) attempt(index + 1);
        else unavailable();
      };
      cancelPending = () => finish(false);
      const update = (pos: number, exact: boolean) => {
        const seg = spokenBounds.find(b => pos <= b.end) || spokenBounds[spokenBounds.length - 1];
        const ratio = Math.max(0, Math.min(1, (pos - seg.start) / Math.max(1, seg.end - seg.start)));
        report(seg.sIdx, ratio * seg.dispLen, exact);
      };
      // Some browser voices send no word events. Interpolate until the next
      // real boundary, but never complete a turn based on the estimate alone.
      const tick = () => {
        if (settled || cancelled) return;
        update(Math.min(joinedSpoken.length - 1, anchor + (performance.now() - since) * 0.0134 * utter.rate), false);
        rafEnergyId = requestAnimationFrame(tick);
      };
      const start = () => {
        if (started || settled || cancelled) return;
        started = true;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => finish(false), 8000 + joinedSpoken.length * 220 / utter.rate);
        browserFallback.add(turn.speaker);
        opts.onVoiceSource?.('browser');
        onBuffering?.(false);
        since = performance.now();
        tick();
      };
      utter.onstart = start;
      utter.onboundary = ev => {
        if (settled || cancelled || !Number.isFinite(ev.charIndex)) return;
        start();
        anchor = ev.charIndex;
        since = performance.now();
        update(anchor, true);
      };
      utter.onend = () => finish(started);
      utter.onerror = () => finish(false);
      timer = window.setTimeout(() => finish(false), 4000);
      try {
        if (synth.paused) synth.resume();
        synth.speak(utter);
      } catch { finish(false); }
    };
    attempt(0);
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
    report(turn.sentenceIndices[0], 0, false);

    if (silent) {
      opts.onVoiceSource?.('muted');
      readSilently(turn, tIdx);
      return;
    }

    onBuffering?.(true);
    if (assignments[turn.speaker].engine !== 'browser' && !browserFallback.has(turn.speaker)) {
      // Prioritize the current turn over speculative inference.
      const pending = synthesizeTurnAudio(turn, assignments, preferCloudNeural && !opts.localOnly);
      const clip = await withTimeout(pending, synth && browserVoices().length ? 4000 : TURN_SYNTH_TIMEOUT_MS);
      if (cancelled) return;
      if (clip && (!clip.envelope.length || clip.envelope.some(x => x > 0.001))) {
        const ok = await playTurnClipWithSync(clip, turn, tIdx).catch(() => false);
        if (ok || cancelled) return;
      }
    }
    await speakTurnViaBrowserFallback(turn, tIdx).catch(unavailable);
  };

  speakTurnAt(0);

  return () => {
    cancelled = true;
    if (pauseTimer !== null) window.clearTimeout(pauseTimer);
    cancelPending?.();
    if (rafEnergyId !== null) cancelAnimationFrame(rafEnergyId);
    if (activeAudio) {
      try {
        detachStudioAudio(activeAudio);
      } catch {
        // ignore
      }
      activeAudio = null;
    }
  };
}
