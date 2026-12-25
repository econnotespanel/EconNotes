export const tracks = {
  rates: 'Yüzdeler ve reel değişim',
  market: 'Doğrusal denge ve vergi',
  slopes: 'Eğim ve regresyon',
  probability: 'Olasılık ve yoğunluk',
  variance: 'Ortalama ve varyans',
  elasticity: 'Esneklik ve hasılat',
  multiplier: 'Tüketim ve çarpan',
  trade: 'Fırsat maliyeti ve takas',
} as const;
export type Track = keyof typeof tracks;
export function trackFor(topic: string): Track | undefined {
  const s = topic.toLocaleLowerCase('tr');
  const exact = (Object.keys(tracks) as Track[]).find((k) => tracks[k] === topic);
  if (exact) return exact;
  if (/esnekli/.test(s)) return 'elasticity';
  if (/fırsat|maliyet|takas/.test(s)) return 'trade';
  if (/korelasyon|eğim|regresyon|ekonometri/.test(s)) return 'slopes';
  if (/yoğunluk|olasılık|bayes/.test(s)) return 'probability';
  if (/ortalama|varyans|istatistik|sapma/.test(s)) return 'variance';
  if (/tüketim|çarpan|keynes/.test(s)) return 'multiplier';
  if (/piyasa|denge|(?:^|[^\p{L}])arz|talep|vergi/u.test(s)) return 'market';
  if (/yüzde|enflasyon|faiz|finans|reel|fiyat|matematik/.test(s)) return 'rates';
}
export type Probe = { skill: string; prompt: string; answer: number; method: string };
const tr = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 4 });
const probe = (skill: string, prompt: string, answer: number, method: string): Probe => ({
  skill,
  prompt,
  answer,
  method,
});
export function probes(key: Track, variant: number): Probe[] {
  const n = 2 + (variant % 5),
    k = n * 10,
    x = 10 + n,
    tax = 5 * n;
  switch (key) {
    case 'rates':
      return [
        probe(
          'Karşılaştırma tabanı',
          'Fiyat ' + k + ' TL’den ' + (k + 2 * n) + ' TL’ye çıktı. Artış yüzde kaç?',
          10,
          'Farkı ilk fiyata böl. (Yeni − eski) / eski × 100.',
        ),
        probe(
          'Bileşik değişim',
          'Fiyat önce %' + k + ' artıyor, sonra %10 düşüyor. İlk fiyata göre değişim yüzde kaç?',
          k * 0.9 - 10,
          'Ardışık değişimlerde katsayıları çarp. (1 + ' + k + '/100) × 0,90 − 1.',
        ),
        probe(
          'Reel büyüme',
          'Nominal gelir %' + tr(10 + 1.1 * k) + ' artıyor. Enflasyon %10 ise reel gelir yüzde kaç arttı?',
          k,
          'Gelir katsayısını 1,10’a böl. Bir çıkarıp yüzdeye çevir.',
        ),
      ];
    case 'market':
      return [
        probe(
          'Denklem çözme',
          '5P + 10 = ' + (5 * x + 10) + '. P kaç?',
          x,
          'İki taraftan 10 çıkar, sonra iki tarafı da 5’e böl.',
        ),
        probe(
          'Denge koşulu',
          'Talep ' + 5 * x + ' − 2P ve arz 3P. Denge fiyatı kaç?',
          x,
          'İstenen ve sunulan miktarları eşitle. ' + 5 * x + ' = 5P.',
        ),
        probe(
          'Vergi farkı',
          'Talep ' +
            5 * x +
            ' − 2P ve arz 3P. Satıcıdan birim başına ' +
            tax +
            ' TL vergi alınırsa alıcı kaç TL öder?',
          x + 3 * n,
          'Alıcı fiyatına P dersen arz 3(P − ' + tax + ') olur. Bunu talebe eşitle.',
        ),
      ];
    case 'slopes':
      return [
        probe(
          'Eğim',
          'X iki birim artarken Y ' + 2 * n + ' artıyor. Doğrunun eğimi kaç?',
          n,
          'Dikey farkı yatay farka böl.',
        ),
        probe(
          'Tahmin',
          'ŷ = ' + n + ' + 3X. X = ' + x + ' iken tahmin kaç?',
          n + 3 * x,
          'Önce X’i 3 ile çarp, ardından sabit terimi ekle.',
        ),
        probe(
          'Artık işareti',
          'ŷ = ' + n + ' + 3X. X = ' + x + ' ve gözlem ' + 3 * x + ' ise artık kaç?',
          -n,
          'Artık = gözlenen değer − tahmin. Gözlem doğrunun altındaysa işaret negatiftir.',
        ),
      ];
    case 'probability':
      return [
        probe(
          'Olasılık toplamı',
          'A ve B ayrık ve tüm uzayı kapsıyor. P(A) = ' + tr(n / 10) + '. P(B) kaç?',
          1 - n / 10,
          'Ayrık ve tüm uzayı kapsayan olayların olasılıkları toplamı 1’dir.',
        ),
        probe(
          'Normalleştirme',
          '[0, ' +
            k +
            '] aralığında sabit, dışında sıfır olan yoğunluğun yüksekliği kaç? Kesir yazabilirsin.',
          1 / k,
          'Yoğunluğun tüm alanı 1 olmalı. Taban × yükseklik = 1.',
        ),
        probe(
          'Koşullu olasılık',
          'X, [0, ' +
            k +
            '] üzerinde düzgün dağılıyor. X > ' +
            2 * n +
            ' bilindiğinde X < ' +
            6 * n +
            ' olasılığı kaç?',
          0.5,
          'Koşul aralığı ' +
            2 * n +
            ' ile ' +
            k +
            ' arasına daraltır. İstenen uzunluğu bu aralığın uzunluğuna böl.',
        ),
      ];
    case 'variance':
      return [
        probe(
          'Merkez',
          '' + [x - n, x, x + n].join(', ') + ' sayılarının aritmetik ortalaması kaç?',
          x,
          'Toplamı gözlem sayısına böl.',
        ),
        probe(
          'Kareli sapma',
          'Gözlemler ' + [x - n, x, x + n].join(', ') + '. Ortalamadan sapmaların kareleri toplamı kaç?',
          2 * n * n,
          'Sapmalar −' + n + ', 0 ve ' + n + '. Her birinin karesini al, sonra topla.',
        ),
        probe(
          'Örneklem düzeltmesi',
          'Üç gözlemde kareli sapmalar toplamı ' + 2 * n * n + '. Yansız örneklem varyansı kaç?',
          n * n,
          'Yansız örneklem varyansı için n yerine n − 1 paydasını kullan.',
        ),
      ];
    case 'elasticity':
      return [
        probe(
          'Yüzde değişim',
          'Bir ürünün fiyatı ' + k + ' TL’den ' + (k + n) + ' TL’ye çıkıyor. Artış yüzde kaç?',
          10,
          'Fiyat farkını başlangıç fiyatına böl, 100 ile çarp.',
        ),
        probe(
          'Duyarlılık',
          'Fiyat %10 artarken miktar %' +
            k +
            ' azalıyor. Başlangıç tabanıyla talep esnekliğinin mutlak değeri kaç?',
          n,
          'Miktardaki yüzde değişimin mutlak değerini fiyatın yüzde değişimine böl.',
        ),
        probe(
          'Hasılat',
          'Fiyat %10 artıp satış miktarı %' + k + ' düşerse hasılat yüzde kaç azalır?',
          1.1 * k - 10,
          'Hasılat fiyatla miktarın çarpımıdır. 1 − 1,1 × (1 − ' + k + '/100) farkını yüzdeye çevir.',
        ),
      ];
    case 'multiplier':
      return [
        probe(
          'Marjinal eğilim',
          'Harcanabilir gelir 100, tüketim ' + k + ' birim artıyor. Marjinal tüketim eğilimi kaç?',
          n / 10,
          'Tüketim değişimini harcanabilir gelir değişimine böl.',
        ),
        probe(
          'Çarpan',
          'Sabit fiyatlı kapalı modelde harcama eğimi ' + tr(n / 10) + '. Çarpan kaç? Kesir yazabilirsin.',
          10 / (10 - n),
          'Çarpan = 1 / (1 − harcama eğimi).',
        ),
        probe(
          'Sızıntılar',
          'Tüketim eğimi ' +
            tr(n / 10) +
            ', ithalat eğimi 0,1. Diğer kalemler sabitken otonom harcama ' +
            (11 - n) +
            ' artarsa gelir ne kadar yükselir?',
          10,
          'Önce ithalat eğimini tüketim eğiminden çıkar. Harcama artışını 1 − net eğime böl.',
        ),
      ];
    case 'trade':
      return [
        probe(
          'Birim maliyet',
          'Aynı kaynakla ' +
            k +
            ' kitap veya 10 defter üretilebiliyor. Doğrusal sınırda bir defterin fırsat maliyeti kaç kitap?',
          n,
          'Vazgeçilen kitap sayısını kazanılan defter sayısına böl.',
        ),
        probe(
          'Karşılaştırmalı üstünlük',
          'A’da bir defter ' +
            n +
            ', B’de ' +
            (n + 2) +
            ' kitap maliyetli. A, B yerine 5 defter üretirse toplam kaç kitaplık kaynak tasarrufu olur?',
          10,
          'Birim fırsat maliyetleri farkını üretim miktarıyla çarp.',
        ),
        probe(
          'Takas oranı',
          'A’da bir defter ' +
            n +
            ', B’de ' +
            (n + 2) +
            ' kitap maliyetli. İki tarafın da kesin kazandığı tek tam sayı takas oranı kaç kitap/defter?',
          n + 1,
          'Takas oranı iki fırsat maliyetinin tam arasında olmalı. Sınırda bir taraf kayıtsız kalır.',
        ),
      ];
  }
}

// A bounded parser for arithmetic only. No JavaScript expressions or identifiers.
export function scalar(input: string): number | null {
  const s = input.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '.').trim();
  if (!s || s.length > 150) return null;
  let i = 0;
  function space() {
    while (/\s/.test(s[i] || '')) i++;
  }
  function atom(): number {
    space();
    if (s[i] === '-' || s[i] === '+') {
      const sign = s[i++];
      return (sign === '-' ? -1 : 1) * atom();
    }
    if (s[i] === '(') {
      i++;
      const value = sum();
      space();
      if (s[i++] !== ')') return NaN;
      return value;
    }
    const token = s.slice(i).match(/^(?:\d+(?:\.\d+)?|\.\d+)/)?.[0];
    if (!token) return NaN;
    i += token.length;
    return Number(token);
  }
  function product() {
    let a = atom();
    space();
    while (s[i] === '*' || s[i] === '/') {
      const op = s[i++],
        b = atom();
      a = op === '*' ? a * b : a / b;
      space();
    }
    return a;
  }
  function sum() {
    let a = product();
    space();
    while (s[i] === '+' || s[i] === '-') {
      const op = s[i++],
        b = product();
      a = op === '+' ? a + b : a - b;
      space();
    }
    return a;
  }
  const result = sum();
  return i === s.length && Number.isFinite(result) && Math.abs(result) <= 1e12 ? result : null;
}
export function checkLine(line: string) {
  const terms = line.split('=').map(scalar);
  if (terms.length < 2 || terms.some((t) => t === null))
    return { ok: null, detail: 'Sayısal eşitliği tamamla. Örnek: (50 − 40) / 40 = 0,25' };
  const numbers = terms as number[];
  const offset = numbers.findIndex((n) => Math.abs(n - numbers[0]) > 1e-8);
  if (offset < 0) return { ok: true, detail: 'Eşitlik doğru. Sonuç ' + tr(numbers[0]) };
  return {
    ok: false,
    detail:
      offset +
      '. eşitliği kontrol et. Sol taraf ' +
      tr(numbers[offset - 1]) +
      ', sağ taraf ' +
      tr(numbers[offset]) +
      '.',
  };
}
