// The script, illustration and interactive example share the same topic decision.
// Only use spoken material and the section heading, never the filename or course name.
export type Motif =
  | 'market'
  | 'prices'
  | 'density'
  | 'fit'
  | 'choice'
  | 'flow'
  | 'law'
  | 'history'
  | 'linear'
  | 'formula'
  | 'book';
export function readLine(s: string) {
  const m = s
    .trim()
    .match(
      /^([A-Za-z])\s*=\s*([−-]?\d{1,6}(?:,\d+)?)\s*([+−-])\s*(\d{1,6}(?:,\d+)?)\s*[×*]?\s*([A-Za-z])\.?$/,
    );
  if (!m || m[1] === m[5]) return;
  const a = Number(m[2].replace('−', '-').replace(',', '.')),
    b = Number(m[4].replace(',', '.')) * (m[3] === '+' ? 1 : -1);
  if (!b) return;
  return { x: m[5], y: m[1], a, b, text: s.trim().replace(/\.$/, '') };
}
export function motifFor(title: string, lines: string[]): Motif {
  if (lines.some(readLine)) return 'linear';
  const s = (title + ' ' + lines.join(' ')).toLocaleLowerCase('tr');
  if (/para arzı|para talebi|likidite tercihi|dikey arz|yatay arz|giffen|toplam arz|toplam talep/.test(s))
    return 'book';
  if (/(?:^|\s)arz/.test(s) && /talep/.test(s) && /denge|piyasa|fiyat/.test(s)) return 'market';
  if (
    !/üstel dağılım|düzgün dağılım|tekdüze dağılım|çarpık dağılım/.test(s) &&
    /yoğunluk fonksiyonu|olasılık yoğunluğu|normal dağılım|yoğunluk eğrisi/.test(s)
  )
    return 'density';
  if (
    /doğrusal regresyon|regresyon doğrusu|en küçük kareler|tahmin doğrusu/.test(s) &&
    !/sıfır|koşullu beklenen|negatif eğim|ters yönlü|negatif ilişki|azalan doğru/.test(s)
  )
    return 'fit';
  if (/enflasyon|satın alma gücü|fiyat endeksi|tüfe|reel ücret/.test(s)) return 'prices';
  if (/fırsat maliyeti|karşılaştırmalı üstünlük/.test(s)) return 'choice';
  if (/harcama çarpanı|tüketim eğilimi|keynesyen çarpan/.test(s)) return 'flow';
  if (lines.some((l) => /[=≤≥≈]/.test(l) && l.length < 100)) return 'formula';
  if (/hukuk|anayasa|yasama|mahkeme|yargı|kanun/.test(s)) return 'law';
  if (/osmanlı|tarih|yüzyıl|medeniyet|imparatorluk/.test(s)) return 'history';
  return 'book';
}
export const artworkNames: Record<Motif, string> = {
  market: 'Piyasa dengesi',
  prices: 'Satın alma gücü',
  density: 'Olasılık alanı',
  fit: 'Gözlem ve tahmin',
  choice: 'İki seçenek',
  flow: 'Harcama döngüsü',
  law: 'Hukuk',
  history: 'Tarih',
  linear: 'Doğrusal ilişki',
  formula: 'Bağıntı',
  book: 'Konu anlatımı',
};
export const controls: Partial<Record<Motif, string>> = {
  market: 'Fiyatı değiştir',
  density: 'Üst sınırı değiştir',
  fit: 'Gözlem seç',
  linear: 'Girdiyi değiştir',
};
// Symmetric residuals sum to zero and are orthogonal to the equally spaced x values.
export const residuals = [-24, 78, -48, -80, 116, -84, 116, -80, -48, 78, -24];
// A fixed, explicitly labelled example. Integrate the same curve we draw, in z units.
export function normalExample(value: number) {
  const lo = -1.5,
    hi = lo + (4.5 * value) / 100;
  // Composite Simpson rule on 64 intervals over [-1.5, 3].
  const step = (hi - lo) / 64;
  let sum = 0;
  for (let i = 0; i <= 64; i++) {
    const z = lo + i * step;
    sum += (i === 0 || i === 64 ? 1 : i % 2 ? 4 : 2) * Math.exp(-0.5 * z * z);
  }
  const area = (sum * step) / (3 * Math.sqrt(2 * Math.PI));
  return { lo, hi, area };
}
export function exampleState(kind: Motif, value: number, fn?: ReturnType<typeof readLine>) {
  if (kind === 'market')
    return value === 50 ? 'Piyasa dengede' : value < 50 ? 'Talep fazlası' : 'Arz fazlası';
  if (kind === 'density') {
    const { hi, area } = normalExample(value);
    return (
      'P(−1,5 ≤ Z ≤ ' +
      hi.toLocaleString('tr-TR', { maximumFractionDigits: 3 }) +
      ') ≈ ' +
      area.toLocaleString('tr-TR', { style: 'percent', maximumFractionDigits: 2 })
    );
  }
  if (kind === 'fit')
    return (
      Math.round(value / 10) +
      1 +
      '. gözlem · ' +
      (residuals[Math.round(value / 10)] > 0
        ? 'Tahmin düşük, artık pozitif.'
        : 'Tahmin yüksek, artık negatif.')
    );
  if (kind === 'linear' && fn) {
    const x = value / 10;
    return (
      fn.x +
      ' = ' +
      x.toLocaleString('tr-TR') +
      '  →  ' +
      fn.y +
      ' = ' +
      (fn.a + fn.b * x).toLocaleString('tr-TR', { maximumSignificantDigits: 7 })
    );
  }
  return 'Girdi ve çıktı';
}
export function guideBridge(heading: string, lines: string[]) {
  const s = lines.join(' ').toLocaleLowerCase('tr');
  if (lines.length < 2 || lines.every((l) => /[=≈<>]/.test(l))) return;
  switch (motifFor(heading, lines)) {
    case 'market':
      if (/talep/.test(s) && /arz/.test(s) && /denge/.test(s))
        return {
          open: 'Alıcılarla satıcıların aynı miktarda anlaştığı fiyatı nasıl bulursun?',
          demo: 'Denge fiyatının altındaki çizgiye bak. İki eğriyi kestiği noktalardan aşağı in. Alıcılar, satıcıların sunduğundan fazlasını istiyor.',
          resolve:
            'Denge fiyatında iki miktar çakışır. Bu yüzden kesişimin yüksekliği fiyatı, yatay konumu miktarı verir.',
          question: 'Bir fiyatın denge fiyatı olduğunu grafikten nasıl doğrularsın?',
          answer:
            'O fiyatta talep edilen miktarla arz edilen miktarı karşılaştır. Fark sıfırsa dengeyi buldun.',
        };
      break;
    case 'density':
      if (/aralı[kğ]|alan/.test(s) && /olasılı[kğ]/.test(s))
        return {
          open: 'Bir olasılığı grafikten okurken yüksekliğe mi bakarsın, alana mı?',
          demo: 'Standart normal dağılım örneğinde soldaki sınırı sabit tut. Sağ sınırı biraz daha sağa taşıdığında yeni bir alan eklenir.',
          resolve: 'Bu yüzden eğri alçalsa bile aralığın olasılığı artabilir.',
          question: 'Sağ sınır büyürken yoğunluk düşüyorsa aralığın olasılığı azalır mı?',
          answer: 'Sol sınır sabitse azalmaz. Eklenen bölgenin alanı negatife düşemez.',
        };
      break;
    case 'fit':
      if (/artık/.test(s) && /tahmin/.test(s))
        return {
          open: 'Bir modelin hangi gözlemde yanıldığını grafikten bulabilir misin?',
          demo: 'Örnekte işaretli noktadan dikey olarak doğruya git. Aynı girdi için iki farklı yükseklik görüyorsun.',
          resolve:
            'Nokta doğrunun üstündeyse model düşük tahmin yapmış demektir. Gözlemden tahmini çıkarınca pozitif bir artık bulursun.',
          question: 'Bir nokta doğrunun altında kalıyorsa artığın işareti nedir?',
          answer: 'Negatif. Gözlenen değer, modelin aynı girdi için tahmin ettiğinden küçük.',
        };
      break;
    case 'prices':
      if (/gelir|ücret|satın alma|alım gücü/.test(s) && /enflasyon|fiyat/.test(s))
        return {
          open: 'Maaşına zam geldiği hâlde neden eskisinden daha az ürün alabilirsin?',
          demo: 'Bir örnek düşün. Gelirin yüzde on artarken aynı sepetin fiyatı yüzde yirmi artsın.',
          resolve:
            'Yeni geliri yeni sepet fiyatına oranla. Yüz on bölü yüz yirmi, yaklaşık sıfır virgül doksan iki. Alım gücün yaklaşık yüzde sekiz düştü.',
          question: 'İki yüzdeyi doğrudan çıkarmak neden yaklaşık bir sonuç verir?',
          answer:
            'Sepet fiyatı değiştiğinde karşılaştırmanın paydası da değişir. Gelir katsayısını fiyat katsayısına bölersin. 1,10 / 1,20 ≈ 0,917.',
        };
      break;
    case 'choice':
      if (/vazgeç|alternatif|seçenek/.test(s))
        return {
          open: 'Seçmediğin seçeneklerden hangisi kararının gerçek maliyetini belirler?',
          demo: 'Bir saatini ders çalışmaya ayırdığını düşün. Aynı saatte ya çalışıp ücret alabilir ya da dinlenebilirdin.',
          resolve:
            'Ücreti ve dinlenmenin değerini toplama. İki seçenekten hangisi senin için daha değerliyse, maliyetin odur.',
          question: 'Aynı anda yapılamayan iki alternatifin değerlerini toplar mısın?',
          answer: 'En iyi vazgeçilen alternatifin değeri fırsat maliyetini verir.',
        };
      break;
    case 'flow':
      if (/tüketim eğilimi/.test(s))
        return {
          open: 'Bir kişinin harcaması nasıl bir başkasının gelirine dönüşür?',
          demo: 'Vergi ve ithalat olmayan basit bir örnekte, her yüz liralık ek gelirin seksen lirası harcansın.',
          resolve:
            'İkinci kişi eline geçen seksen liranın aynı payını harcar. Bir sonraki turda altmış dört lira el değiştirir.',
          question: 'Ek gelirin daha küçük bir payı harcanırsa sonraki turlar nasıl etkilenir?',
          answer: 'Her turda daha az ek harcama yapılır. Diğer koşullar sabitken çarpan küçülür.',
        };
      break;
  }
}
