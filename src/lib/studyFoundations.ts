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
export type Probe = {
  skill: string;
  prompt: string;
  answer: number;
  method: string;
  trap: number;
  correction: string;
};
const tr = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 5 });
function probe(
  skill: string,
  prompt: string,
  answer: number,
  method: string,
  trap: number,
  correction: string,
): Probe {
  return { skill, prompt, answer, method, trap, correction };
}
export function assessProbe(q: Probe, input: string) {
  const raw = input.trim();
  const percent = raw.startsWith('%') || raw.endsWith('%');
  if (percent && (!q.prompt.includes('yüzde kaç') || raw.split('%').length !== 2)) return null;
  const value = scalar(percent ? raw.replace(/^%|%$/, '') : raw);
  if (value === null) return null;
  const close = (v: number) => Math.abs(value - v) <= 0.000500001;
  return { right: close(q.answer), correction: !close(q.answer) && close(q.trap) ? q.correction : '' };
}
// Each question is self-contained. A mistake at one stage must not determine the next score.
export function probes(key: Track, variant: number): Probe[] {
  const n = 2 + (variant % 5),
    k = 10 * n,
    x = 10 + n;
  switch (key) {
    case 'rates': {
      const gain = (1 + n / 100) / (1 - k / 100) - 1;
      const nominal = (1 + n / 10) * 1.1 - 1;
      return [
        probe(
          'Sepet ağırlıkları',
          `Geçen yıl hane bütçesinin %60’ı kiraya, kalanı gıdaya gidiyordu. Aynı miktarlar için kira %${k} arttı, gıda %5 ucuzladı. Sabit sepetin maliyeti yüzde kaç arttı?`,
          0.6 * k - 2,
          `İlk sepeti 100 TL al. Kira ${tr(60 * (1 + k / 100))} TL, gıda 38 TL olur. Toplamdan 100 çıkar.`,
          (k - 5) / 2,
          'İki değişimin ortalaması, iki harcama payı eşit olsaydı geçerli olurdu.',
        ),
        probe(
          'Bileşik getiri',
          `Bir fon ilk yıl %${k} kaybetti. İki yılın sonunda ilk yatırımın %${n} üzerinde olmak için ikinci yıl yüzde kaç getiri gerekir?`,
          100 * gain,
          `Başlangıç 100 TL ise elinde ${100 - k} TL kaldı. Hedef ${100 + n} TL. Gereken getiri (${100 + n} / ${100 - k} − 1) × 100.`,
          k + n,
          'İkinci yılın kazancını ilk yatırım üzerinden hesaplamış olabilirsin.',
        ),
        probe(
          'Reel büyüme',
          `Bir çalışanın brüt ücreti %${tr(nominal * 100)} arttı. Kesinti oranı %10’dan %19’a çıktı, fiyat endeksi 120’den 132’ye yükseldi. Net ücretin satın alma gücü yüzde kaç arttı?`,
          (1 + k / 100) * 90 - 100,
          `Net ücret katsayısı ${tr(1 + nominal)} × 0,81 / 0,90. Bunu fiyat katsayısı 132/120’ye böl, 1 çıkar ve yüzdeye çevir.`,
          k,
          'Bu oran brüt ücretin reel artışı. Kesinti oranındaki farkı da hesaba kat.',
        ),
      ];
    }
    case 'market': {
      const intercept = 5 * x + 35,
        p = x + 13,
        qty = 3 * p - 30,
        tax = 5 * n;
      return [
        probe(
          'Bağlayıcı tavan',
          `Talep Qd = ${intercept} − 2P, arz Qs = 3P − 30. Fiyat tavanı ${p - n} TL olduğunda, tüm arz satılıyorsa serbest dengeye göre satış hacmi kaç birim düşer?`,
          3 * n,
          `Arzı talebe eşitle. Denge fiyatı ${p}, miktarı ${qty}. Tavan fiyatta satış miktarını arz sınırlar. Satış ${qty - 3 * n} birim.`,
          5 * n,
          'Tavandaki talep fazlasını buldun. Satış kaybı için eski ve yeni işlem miktarlarını karşılaştır.',
        ),
        probe(
          'Vergi yükü',
          `Qd = ${intercept} − 2P ve Qs = 3P − 30. Satıcı her birim için ${tax} TL vergi ödüyor. Alıcının ödediği fiyat kaç TL yükselir?`,
          3 * n,
          `Vergisiz fiyat ${p}. Yeni arz 3(P − ${tax}) − 30. Talebe eşitleyince alıcı fiyatı ${p + 3 * n} TL olur.`,
          2 * n,
          'Bu tutar satıcının net fiyatındaki düşüşe karşılık geliyor.',
        ),
        probe(
          'Refah kaybı',
          `Dışsallık bulunmayan rekabetçi piyasada ters talep P = ${tr(intercept / 2)} − Q/2 ve ters arz P = 10 + Q/3. Birim başına ${tax} TL verginin neden olduğu net toplumsal kayıp kaç TL?`,
          15 * n * n,
          `Vergi, talep ve arz fiyatları arasına ${tax} TL fark koyar. Miktar ${tax} / (1/2 + 1/3) = ${6 * n} azalır. Kayıp üçgeni ${tax} × ${6 * n} / 2.`,
          tax * (qty - 6 * n),
          'Vergi geliri bir transferdir. Kaybı gerçekleşmeyen işlemler üzerinden hesapla.',
        ),
      ];
    }
    case 'slopes':
      return [
        probe(
          'Kısmi etki',
          `Ücret modeli ŷ = a + bX + 2Z. İki gözlem arasında X 4 arttı, Z 3 azaldı ve tahmin ${4 * n - 6} yükseldi. X’in kısmi eğimi b kaçtır?`,
          n,
          `Sabit terim fark alınınca silinir. 4b − 6 = ${4 * n - 6}. İkinci değişkenin etkisini ayır.`,
          n - 1.5,
          'Z de değiştiği için tahmindeki farkı doğrudan X farkına bölemezsin.',
        ),
        probe(
          'Artık değişimi',
          `ŷ = 12 + 1,5X − 0,5Z. İlk gözlemde artık −${n}. X 6, Z 4 artarken gözlenen Y 8 yükseliyor. İkinci gözlemde artık kaçtır?`,
          1 - n,
          `Tahmin 1,5 × 6 − 0,5 × 4 = 7 artar. Artıktaki değişim 8 − 7. Bunu ilk artık olan −${n} ile topla.`,
          1,
          'Bir birim, artığın değişimidir. Yeni düzeyi bulmak için ilk artığı da kullan.',
        ),
        probe(
          'Dışlanan değişken',
          `Gerçek model Y = 5 + ${n}X + 3Z + u. Hata her iki değişkene dışsal. Cov(X,Z) = −${x}, Var(X) = 4. Z dışarıda kalırsa basit regresyondaki X katsayısının anakütle değeri kaç olur?`,
          n - (3 * x) / 4,
          `Z’nin X üzerindeki eğimi −${x}/4. Bunun 3 katı kadar sapmayı gerçek eğime ekle.`,
          (-3 * x) / 4,
          'Bu değer yalnızca dışlama sapması. Başlangıç katsayısını ekle.',
        ),
      ];
    case 'probability':
      return [
        probe(
          'Toplam olasılık',
          `Gönderilerin %${k}’si A hattından, kalanı B’den geliyor. Zamanında teslim olasılığı A’da 0,9 ve B’de 0,7. Rastgele bir gönderinin gecikme olasılığı kaç?`,
          0.3 - 0.02 * n,
          `İki hattın gecikme olasılıkları 0,1 ve 0,3. Hat paylarıyla ağırlıklandır. ${tr(n / 10)} × 0,1 + ${tr(1 - n / 10)} × 0,3.`,
          0.7 + 0.02 * n,
          'Zamanında teslim olasılığını buldun. Gecikme onun tümleyenidir.',
        ),
        probe(
          'Normalleştirme',
          `Bekleme süresinin yoğunluğu 0 ≤ t ≤ ${n} için ct, ${n} < t ≤ ${n + 3} için ${n}c, diğer yerlerde sıfır. c sabitinin değeri kaçtır?`,
          2 / (n * n + 6 * n),
          `İlk parça üçgen, ikinci parça dikdörtgen. Alanların toplamı (${n * n}/2 + ${3 * n})c = 1 olmalı.`,
          1 / (n * (n + 3)),
          'İlk aralıkta yoğunluk doğrusal artıyor. O bölgenin alanı dikdörtgenin yarısıdır.',
        ),
        probe(
          'Koşullu olasılık',
          `Bir bekleme süresinin yoğunluğu (0, ${x}) aralığında t ile doğru orantılı, dışında sıfır. ${n} dakika geçtiğine göre toplam sürenin ${n + 4} dakikayı aşma olasılığı kaçtır?`,
          (x * x - (n + 4) ** 2) / (x * x - n * n),
          `Yoğunluk ct olduğundan aralık kütlesi uç noktaların kareleri farkıyla orantılıdır. (${x}² − ${n + 4}²) / (${x}² − ${n}²).`,
          0.6,
          'Aralık uzunluklarını oranlamak sabit yoğunluk varsayar. Burada her dakikanın ağırlığı farklı.',
        ),
      ];
    case 'variance': {
      const ss = 12 * n * n;
      return [
        probe(
          'Ağırlıklı ortalama',
          `İki şubenin toplam 100 çalışanı var. İlk şubedeki ${k} kişinin ortalama primi 80 TL. Şirket ortalaması 92 TL ise ikinci şubede ortalama prim kaç TL?`,
          (9200 - k * 80) / (100 - k),
          `Toplam prim 9.200 TL. İlk şubenin ${k * 80} TL’lik payını çıkarıp ikinci şubedeki ${100 - k} kişiye böl.`,
          92 - k * 0.8,
          'İkinci şubenin toplam prime katkısını tüm çalışanlara böldün. Yalnızca ikinci şubenin çalışan sayısını kullan.',
        ),
        probe(
          'Kareli sapma',
          `Altı gözlemde ortalama 10, kareler toplamı ${600 + ss}. Her gözlem Y = 2X − 5 ile dönüştürülürse Y’nin kendi ortalamasından kareli sapmalar toplamı kaç olur?`,
          ss * 4,
          `Önce ΣX² − 6 × 10² = ${ss}. Sabit kaydırma sapmayı etkilemez. Ölçeğin karesi olan 4 ile çarp.`,
          2 * ss,
          'Gözlem ikiyle çarpıldığında kareli sapma dört katına çıkar.',
        ),
        probe(
          'Birleşik varyans',
          `İlk grupta 4, ikinci grupta 6 gözlem var. Grup ortalamaları 10 ve ${10 + 5 * n}, yansız örneklem varyansları 4 ve 9. On gözlem birlikte ele alındığında yansız örneklem varyansı kaçtır?`,
          (57 + 60 * n * n) / 9,
          `Grup içi kareler toplamı 3 × 4 + 5 × 9 = 57. Genel ortalama ${10 + 3 * n}. Gruplar arası katkı 4 × ${3 * n}² + 6 × ${2 * n}². İkisini topla ve 9’a böl.`,
          57 / 9,
          'Grup içi değişimi hesaba kattın. Grup ortalamalarının farkı da toplam değişimi artırır.',
        ),
      ];
    }
    case 'elasticity': {
      const mid = ((1 + n / 20) * 0.5) / (1 - n / 40);
      return [
        probe(
          'Nokta esnekliği',
          `Aylık talep Q = ${120 + 2 * k} − 2P. Firma ${k} TL fiyat uyguluyor. Bu noktada talebin fiyat esnekliğinin mutlak değeri kaçtır?`,
          k / 60,
          `Fiyatı talebe yazınca Q = 120. Eğim −2. Esnekliğin büyüklüğü 2 × ${k} / 120.`,
          2,
          'Bu, talep eğrisinin mutlak eğimi. Birimsiz esneklik için fiyat ve miktarın oranı gerekir.',
        ),
        probe(
          'Yay esnekliği',
          `Fiyat 100 TL’den ${100 + k} TL’ye çıkınca satış 200’den ${200 - k} adede iniyor. Orta nokta yöntemiyle talep esnekliğinin mutlak değeri kaçtır?`,
          mid,
          `Farkları ortalamalara böl. Miktarda ${k}/${200 - k / 2}, fiyatta ${k}/${100 + k / 2} bulursun. İlk oranı ikinciye böl.`,
          0.5,
          'İlk dönemin değerlerini taban almış olabilirsin. Her iki dönemi simetrik ağırlıklandır.',
        ),
        probe(
          'Kâr eşiği',
          `Birim maliyet 60 TL ve sabit giderler değişmiyor. Fiyat 100 TL’den ${100 + k} TL’ye yükseltiliyor. Toplam kârın azalmaması için satış hacmi en fazla yüzde kaç düşebilir?`,
          (100 * k) / (40 + k),
          `Eski birim katkı 40 TL, yenisi ${40 + k} TL. Hacmin en az 40/${40 + k} kadarı korunmalı. Kalan payı yüzdeye çevir.`,
          (100 * k) / (100 + k),
          'Bu oran hasılatı korur. Kârı korumak için birim maliyeti de düşmelisin.',
        ),
      ];
    }
    case 'multiplier': {
      const slope = 0.8 * (1 - n / 10);
      return [
        probe(
          'Vergi etkisi',
          `Brüt gelir 200 birim arttığında, ek gelire %${k} vergi uygulanıyor ve tüketim ${160 - 16 * n} artıyor. Aynı tüketim eğilimiyle vergi oranı %${5 * n} olsaydı her 1 birim ek brüt gelir tüketimi ne kadar artırırdı?`,
          0.8 * (1 - 0.05 * n),
          `Önce ${160 - 16 * n} / ${200 - 20 * n} = 0,8 ile harcanabilir gelirden tüketime giden payı bul. Yeni brüt gelir etkisi 0,8 × ${tr(1 - 0.05 * n)}.`,
          0.8,
          'Bu harcanabilir gelir başına tüketim eğilimi. Yeni vergi sonrası kalan payı da kullan.',
        ),
        probe(
          'Net çarpan',
          `C = 40 + 0,8(Y − T), T = ${tr(n / 10)}Y, ithalat 0,1Y. Fiyatlar ve diğer kalemler sabitken kamu alımlarındaki bir birim artış denge gelirini kaç birim artırır?`,
          1 / (1.1 - slope),
          `Vergi sonrası tüketim eğimi ${tr(slope)}. İthalatı çıkar. Çarpan 1 / (1 − ${tr(slope)} + 0,1).`,
          1 / (1 - slope),
          'İthalat artışı yurt içi talebin bir bölümünü dışarı taşır.',
        ),
        probe(
          'Politika bileşimi',
          `Kapalı ekonomide C = 50 + 0,75(Y − T). Yatırım ${k} birim düşüyor, götürü vergiler 8 birim azalıyor. Geliri eski düzeyinde tutmak için kamu alımları kaç birim artırılmalı?`,
          k - 6,
          `Vergi indirimi tüketimi 0,75 × 8 = 6 artırır. Gelir sabit hedeflendiğinden otonom harcamadaki net değişimi sıfırla. ΔG + 6 − ${k} = 0.`,
          k - 8,
          'Vergi indiriminin tamamı tüketime dönmez. Tasarrufa giden payı ayır.',
        ),
      ];
    }
    case 'trade':
      return [
        probe(
          'Fırsat maliyeti',
          `Bir atölye aynı kaynaklarla 60 defter ve 20 kitap ya da 40 defter ve ${20 + 5 * n} kitap basabiliyor. Sınır doğrusal. 8 ek defter için kaç kitaptan vazgeçilir?`,
          2 * n,
          `20 defterlik fark ${5 * n} kitaba denk gelir. Bir defterin maliyetini ${5 * n}/20 olarak bul ve 8 ile çarp.`,
          5 * n,
          'Bu iki üretim noktası arasındaki toplam kitap farkı. 8 defterin fırsat maliyetini bu oranla bul.',
        ),
        probe(
          'Uzmanlaşma',
          `A aynı sürede 30 defter veya ${30 * n} kitap, B ise 20 defter veya ${20 * (n + 2)} kitap üretiyor. Üretim sınırları doğrusal. B’nin ${n + 4} defterlik üretimini A üstlenirse toplam kitap üretimi kaç adet artabilir?`,
          2 * (n + 4),
          `B, ${n + 4} × ${n + 2} kitaplık kaynak boşaltır. A, defterler için ${n + 4} × ${n} kitaptan vazgeçer. Net artış iki tutarın farkıdır.`,
          (n + 4) * (n + 2),
          'Bu yalnızca B’nin ek üretimi. A’nın vazgeçtiği kitaplar da hesaba girer.',
        ),
        probe(
          'Takas sınırı',
          `Bir defterin fırsat maliyeti A’da ${n}, B’de ${n + 3} kitap. A, B’ye 10 defter satacak. A taşıma için toplam 6 kitap ödüyor. Her iki taraf da en az 8 kitap kazansın. B, A’ya en fazla kaç tam kitap verebilir?`,
          10 * (n + 3) - 8,
          `A’nın alt sınırı 10 × ${n} + 6 + 8 = ${10 * n + 14}. B’nin üst sınırı 10 × ${n + 3} − 8 = ${10 * n + 22}. Üst sınır alt sınırdan büyük, dolayısıyla takas mümkün.`,
          10 * n + 14,
          'Bu, A’nın kabul edeceği en düşük ödeme. Üst sınırı B’nin kazanç koşulu belirler.',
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
