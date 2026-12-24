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
      'Endeks 120’den 150’ye çıktığında nominal gelirin %20 artması alım gücünü korur mu?',
      'Fiyatlar %25 arttığı için 1,20 / 1,25 = 0,96 olur ve alım gücü %4 düşer.',
    ],
    [
      '3-key-concepts-and-summary',
      'Tavan fiyatta arz 65, talep 95 birimse piyasadaki açık ne kadardır?',
      'Talep fazlası 95 − 65 = 30 birimdir ve en çok 65 birim satılabilir.',
    ],
    [
      '5-1-price-elasticity-of-demand-and-price-elasticity-of-supply',
      'Fiyat %10 yükselir ve miktar %15 azalırsa hasılat nasıl değişir?',
      'Yeni hasılatın ilkine oranı 1,10 × 0,85 = 0,935 olduğundan hasılat %6,5 düşer.',
    ],
    [
      'd-the-expenditure-output-model',
      'Basit modelde toplam harcamanın eğimi 0,6 iken ek 20 birim yatırım geliri ne kadar artırır?',
      'Çarpan 1 / (1 − 0,6) = 2,5 ve toplam artış 20 × 2,5 = 50 birimdir.',
    ],
    [
      '12-3-the-regression-equation',
      'Tahmin doğrusu ŷ = 10 + 2X iken X = 4 ve gözlenen Y = 15 için artık kaçtır?',
      'Tahmin 18 olduğu için artık 15 − 18 = −3 çıkar ve gözlem doğrunun altında kalır.',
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
