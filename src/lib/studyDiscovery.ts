import type { ExtractedSourceItem } from '@/types/study';
import { garbledText } from './sourceReadability';

export type Reading = {
  title: string;
  url: string;
  body: string;
  origin: 'local' | 'tr' | 'en';
};
export type Goal = 'Kavrama' | 'Sınav' | 'İleri analiz';
type Language = 'tr' | 'en';
const root = 'https://openstax.org/books/principles-economics-3e/pages/';
const books: [string, string, string, string][] = [
  [
    'Enflasyon ve satın alma gücü',
    'makroekonomi tüfe fiyat endeksi reel ücret',
    '22-1-tracking-inflation',
    'Enflasyon, genel fiyat düzeyindeki artış oranıdır. Bir malın pahalanması tek başına genel fiyat düzeyinin arttığını göstermez. Sabit bir tüketim sepetinin bugünkü maliyetini temel dönem maliyetine bölüp 100 ile çarparak fiyat endeksi oluşturabilirsin.\n\nİki dönem arasındaki enflasyon için endeks farkını ilk dönemin endeksine böl. Enflasyon pozitif kaldığı sürece yavaşlaması fiyatların hâlâ arttığı anlamına gelir. Satın alma gücünü karşılaştırırken nominal gelirin değişim katsayısını fiyatların değişim katsayısına böl.',
  ],
  [
    'Arz ve talep dengesi',
    'mikroekonomi piyasa tavan fiyat vergi',
    '3-key-concepts-and-summary',
    'Rekabetçi bir piyasada arz ve talep eğrilerinin kesiştiği fiyat, alıcıların istediği miktarla satıcıların sunduğu miktarı eşitler. Malın kendi fiyatının değişmesi eğri üzerinde harekete yol açar. Gelir, maliyet ve beklenti gibi etkenler ise eğrilerin yerini değiştirebilir.\n\nDenge fiyatının altındaki bağlayıcı tavan fiyat talep fazlası yaratır. Kıtlığı bulmak için talep edilen miktardan arz edilen miktarı çıkar. Gerçekleşen satış miktarını bulurken iki taraftan hangisinin işlemleri sınırladığına bak.',
  ],
  [
    'Talebin fiyat esnekliği',
    'mikroekonomi hasılat talep esnekliği',
    '5-1-price-elasticity-of-demand-and-price-elasticity-of-supply',
    'Talebin fiyat esnekliği, diğer etkenler sabitken talep edilen miktardaki yüzde değişimin fiyattaki yüzde değişime oranıdır. Talebin fiyata duyarlılığı karşılaştırılırken çoğu zaman oranın mutlak değeri kullanılır.\n\nOrta nokta yönteminde değişimleri iki gözlemin ortalamasına bölersin. Bu tercih, aynı iki nokta arasında ters yönde hesaplarken farklı bir esneklik bulma sorununu giderir. Toplam hasılatı kontrol etmek için her gözlemde fiyatla miktarı çarp ve iki sonucu karşılaştır.',
  ],
  [
    'Keynesyen harcama çarpanı',
    'makroekonomi marjinal tüketim eğilimi gelir',
    'd-the-expenditure-output-model',
    'Marjinal tüketim eğilimi, harcanabilir gelirdeki ek bir birimin ne kadarının tüketime ayrıldığını gösterir. Birinin harcaması bir başkasının geliri olur. Her turda gelirin bir bölümü yeniden harcandığı için ilk talep artışının toplam gelir üzerindeki etkisi büyüyebilir.\n\nSabit fiyatlı basit modelde harcama doğrusunun eğimini hesapla. Birden küçük pozitif eğim için çarpan, bir ile bu eğim arasındaki farkın tersidir. Gelirle artan vergi ve ithalat, yurt içi harcamanın eğimini azaltabilir.',
  ],
  [
    'Doğrusal regresyon ve artıklar',
    'istatistik ekonometri en küçük kareler',
    'https://openstax.org/books/introductory-statistics/pages/12-3-the-regression-equation',
    'Doğrusal regresyon, açıklayıcı değişkenle sonuç değişkeni arasındaki ilişkiyi bir doğru ile özetler. Eğim, açıklayıcı değişken bir birim arttığında tahminin ne kadar değiştiğini verir. Sabit terim, açıklayıcı değişken sıfır iken modelin ürettiği tahmindir.\n\nArtık, gözlenen değerden model tahmininin çıkarılmasıyla bulunur. Pozitif artık gözlemin doğrunun üzerinde olduğunu gösterir. En küçük kareler yöntemi artıkların kareleri toplamını en aza indirir. Güçlü bir uyum tek başına nedensellik kanıtı değildir.',
  ],
];
const normalize = (s: string) =>
  s.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i');
export function findBooks(query: string): Reading[] {
  const keys =
    normalize(query)
      .match(/[\p{L}\d]{3,}/gu)
      ?.filter((k) => !['icin', 'ders', 'notu', 'dersi', 'konusu', 'notlari'].includes(k)) || [];
  if (!keys.length) return [];
  return books.flatMap(([title, tags, path, body]) => {
    const words = normalize(title + ' ' + tags).split(/\s+/);
    return keys.every((k) => words.some((w) => w.startsWith(k.slice(0, 7))))
      ? [{ title, url: path.startsWith('https:') ? path : root + path, body, origin: 'local' as const }]
      : [];
  });
}

export async function searchReadings(
  query: string,
  language: Language,
  signal: AbortSignal,
): Promise<Reading[]> {
  const term = query.trim().replace(/\s+/g, ' ').slice(0, 96);
  if (term.length < 3) return [];
  const host = language === 'en' ? 'https://en.wikipedia.org' : 'https://tr.wikipedia.org';
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    origin: '*',
    generator: 'search',
    gsrsearch: term,
    gsrnamespace: '0',
    gsrlimit: '5',
    prop: 'extracts',
    exintro: '1',
    explaintext: '1',
    exlimit: '5',
    exsentences: '8',
    redirects: '1',
  });
  const response = await fetch(host + '/w/api.php?' + params.toString(), {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal,
  });
  if (!response.ok) throw new Error('unavailable');
  const json = await response.json();
  if (json?.error) throw new Error('unavailable');
  const pages: unknown[] = Array.isArray(json?.query?.pages) ? json.query.pages : [];
  const results: Reading[] = [];
  for (const page of pages) {
    const p = page as { pageid: number; title: string; extract: string };
    if (
      !Number.isSafeInteger(p?.pageid) ||
      p.pageid < 1 ||
      typeof p.title !== 'string' ||
      typeof p.extract !== 'string'
    )
      continue;
    const body = p.extract.replace(/\s+/g, ' ').trim().slice(0, 4500);
    if (
      body.length < 160 ||
      garbledText(body) ||
      /<[^>]+>|https?:\/\/|şunları ifade edebilir|may refer to/iu.test(body)
    )
      continue;
    results.push({
      title: p.title.slice(0, 150),
      url: host + '/?curid=' + p.pageid,
      body,
      origin: language,
    });
  }
  return results;
}

export const licenseLink = 'https://creativecommons.org/licenses/by-sa/4.0/';
export function contributorsLink(source: Reading) {
  const url = new URL(source.url);
  url.pathname = '/w/index.php';
  url.searchParams.set('action', 'history');
  return url.href;
}

export function personalReading(source: Reading, goal: Goal): ExtractedSourceItem {
  // Worked examples deliberately use different numbers from the independent exam.
  const worked = [
    [
      '22-1-tracking-inflation',
      'Endeks 120’den 150’ye yükselirken nominal gelir %20 arttı. Alım gücü nasıl değişti? Başlangıçtaki alım gücüne dönmek için yeni gelire ek yüzde kaç zam gerekir?',
      'Fiyat katsayısı 150/120 = 1,25. Reel gelir katsayısı 1,20/1,25 = 0,96. Kayıp %4, fakat eski düzeye dönüş için 1/0,96 − 1 ≈ %4,17 zam gerekir.',
    ],
    [
      '3-key-concepts-and-summary',
      'Qd = 140 − 2P ve Qs = 3P − 10. Tavan fiyat 25 TL ise arz edilen her birim satıldığında karşılanamayan talep ile serbest dengeye göre satış kaybı nasıl farklılaşır?',
      'Serbest dengede fiyat 30, miktar 80. Tavanda talep 90, arz 65. Karşılanamayan talep 25 iken satış kaybı 80 − 65 = 15 birimdir.',
    ],
    [
      '5-1-price-elasticity-of-demand-and-price-elasticity-of-supply',
      'Fiyat %10 yükselir ve miktar %15 azalırsa hasılat nasıl değişir? İlk hasılatı koruyacak en yüksek miktar düşüşü nedir?',
      'Yeni hasılatın ilkine oranı 1,10 × 0,85 = 0,935 olduğundan hasılat %6,5 düşer. Hasılatı korumak için satış oranı 1/1,10 olmalı. En yüksek düşüş yaklaşık %9,09.',
    ],
    [
      'd-the-expenditure-output-model',
      'Ek yatırım 20 birim. Harcama eğimi 0,6 iken ve ithalat sızıntısı yüzünden eğim 0,5’e indiğinde gelir artışını karşılaştır. İkinci durumda aynı artış için kaç birim ek yatırım gerekir?',
      'İlk çarpan 1/(1 − 0,6) = 2,5 ile gelir artışı 50. İkinci çarpan 2 ile artış 40. Hedef 50 için toplam yatırım artışı 25 olmalı, yani 5 birim daha gerekir.',
    ],
    [
      '12-3-the-regression-equation',
      'İki gözlem (4, 15) ve (6, 25). ŷ = 10 + 2X ve ŷ = 6 + 3X modellerini kareli hata toplamıyla karşılaştır. Kazanan modelin eksiksiz olduğunu söyleyebilir misin?',
      'İlk modelde tahminler 18 ve 22, artıklar −3 ve 3. Kareler toplamı 18. İkincide tahminler 18 ve 24, artıklar −3 ve 1. Toplam 10. İkinci model bu iki gözleme daha iyi uyuyor. Yeni veride ayrıca sınanmalı.',
    ],
  ].find(([page]) => source.origin === 'local' && source.url.endsWith('/' + page));
  const prompt =
    goal === 'İleri analiz'
      ? 'Ana savın geçerli olduğu koşulları belirle. Bir koşul değiştiğinde sonucun nasıl farklılaşacağını bir karşı örnekle tartış.'
      : goal === 'Sınav'
        ? 'Notu kapat. Ana kavramı tanımla ve en sık karıştırılabilecek iki durumu bir örnekle ayır.'
        : 'Ana fikri ilk kez duyan birine kendi sözlerinle anlat. Günlük hayattan bir örnekle anlamını sınayabilirsin.';
  const study = worked && goal !== 'Kavrama' ? ['Örnek olay · ' + worked[1], 'Çözüm · ' + worked[2]] : [];
  const attribution =
    source.origin === 'local'
      ? 'Kaynakça · İleri okuma'
      : 'Kaynakça · ' +
        source.title +
        ' · Katkıda bulunanlar ve sürüm geçmişi\n' +
        contributorsLink(source) +
        '\nGiriş bölümünden düzenlenmiş alıntı · CC BY-SA 4.0 ' +
        licenseLink;
  // Turn a longer reading into a retrieval task without inventing extra facts.
  const passages = source.body
    .split(/(?<=[.!?])\s+/u)
    .filter((line) => line.length >= 32 && line.length < 240);
  const review =
    passages.length >= 2
      ? goal === 'Kavrama'
        ? 'Kendi cümlelerinle açıkla · “' + passages[0] + '”'
        : goal === 'Sınav'
          ? 'Kendini sına · “' +
            passages[passages.length - 1] +
            '” ifadesini hangi varsayımla kullanabilirsin?'
          : 'Bağlantı kur · “' +
            passages[0] +
            '” ile “' +
            passages[passages.length - 1] +
            '” arasındaki ilişkiyi bir örnekle sınayabilir misin?'
      : '';
  const text = [
    source.title,
    source.body,
    ...study,
    goal + ' çalışması',
    prompt,
    review,
    attribution,
    source.url,
  ].join('\n\n');
  return {
    id: crypto.randomUUID(),
    kind: 'pasted',
    name: source.title + ' · ' + goal,
    course: null,
    text,
    wordCount: text.split(/\s+/g).length,
    charCount: text.length,
    pagesOrSlides: 1,
  };
}
