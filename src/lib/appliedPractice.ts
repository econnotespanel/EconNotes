import type { DifficultyLevel, GuideFormat, GuideQuestion, QuizQuestion } from '@/types/study';
import type { Topic } from './studyGuide';
import { uncertainLine, garbledText } from './sourceReadability';
import { reviewHint } from './studyText';

// The source identifies the concept. The numbers below belong to independent practice cases.
type Case = [
  prompt: string,
  answer: string,
  distractors: string[],
  hint: string,
  next: string,
  solution: string,
];
const cases: [RegExp, Case[]][] = [
  [
    /enflasyon|tüfe|fiyat (?:düzeyi|endeksi)|inflation\b/,
    [
      [
        'Bir ekonomide yıl sonu fiyat endeksi sırasıyla 200, 250 ve 275. Son yıl nominal ücret %21 artıyor. Son yıldaki enflasyonu ve reel ücret değişimini birlikte yorumla.',
        'Enflasyon %10, reel ücret %10 arttı.',
        [
          'Enflasyon %10, reel ücret %11 arttı.',
          'Enflasyon %37,5, reel ücret %12 azaldı.',
          'Enflasyon %25, reel ücret %3,2 azaldı.',
        ],
        'Son yılın başlangıcında endeks kaçtı?',
        'Ücretin artış katsayısını fiyatların artış katsayısına böl.',
        'Son yıl fiyat katsayısı 275 / 250 = 1,10. Ücret katsayısı 1,21. Reel katsayı 1,21 / 1,10 = 1,10. Yüzdeleri doğrudan çıkarmak yalnızca yaklaşık sonuç verir.',
      ],
      [
        'Birikimin ilk yıl %20, ikinci yıl %10 nominal getiri sağlıyor. Fiyatlar her iki yılda da %15 artıyor. İki yıl sonunda alım gücün başlangıca göre nasıl değişir?',
        'Yaklaşık %0,19 azalır.',
        ['Değişmez.', 'Yaklaşık %0,25 artar.', 'Yaklaşık %1,89 azalır.'],
        'Yıllık oranların ortalaması bileşik getiriyi verir mi?',
        'Bir liranın ulaştığı tutarı aynı mal sepetinin yeni fiyatına böl.',
        'Birikim 1,20 × 1,10 = 1,32 katına, sepet 1,15² = 1,3225 katına çıkar. 1,32 / 1,3225 − 1 ≈ −0,00189. Aynı aritmetik ortalama alım gücünü korumadı.',
      ],
      [
        'Sabit sepetin ilk yılki maliyetinin %60’ı gıda, kalanı ulaşımdır. Gıda %30 pahalanıyor, ulaşım %10 ucuzluyor. Gelir %14 artarsa aynı gelirle alınabilen sepet sayısı nasıl değişir?',
        'Değişmez.',
        ['Yaklaşık %4 artar.', 'Yaklaşık %6 azalır.', 'Yaklaşık %3,5 azalır.'],
        'Önce sepetin başlangıç maliyetini 100 kabul et.',
        'Miktarları sabit tutarak iki kalemi ayrı ayrı yeniden fiyatla.',
        'Gıda 60 × 1,30 = 78, ulaşım 40 × 0,90 = 36 olur. Sepet 114’e, gelir de aynı oranda yükselir. Ağırlıksız ortalama burada yanıltıcıdır.',
      ],
    ],
  ],
  [
    /talep esnekli|fiyat esnekli|elasticity of demand/,
    [
      [
        'Fiyat 80’den 100’e çıkınca satış 120’den 90’a düşüyor. Orta nokta yöntemiyle talebin mutlak fiyat esnekliğini ve toplam hasıladaki değişimi bul.',
        '9/7 ve %6,25 azalış',
        ['1 ve değişim yok', '7/9 ve %6,25 azalış', '9/7 ve %6,67 azalış'],
        'Her yüzde değişimde hangi payda kullanılıyor?',
        'Esneklikte ortalamaları, hasılat değişiminde ilk hasılatı kullan.',
        'Miktar değişimi −30/105, fiyat değişimi 20/90. Mutlak oran 9/7. Hasılat 9.600’den 9.000’e iner. 600 / 9.600 = %6,25.',
      ],
      [
        'Talep Q = 240 − 3P. Firma fiyatı 50’den 40’a indiriyor. Başlangıçtaki nokta esnekliğinin mutlak değeri ve yeni hasılatın durumu nedir?',
        '5/3, hasılat maksimumda',
        ['3/5, hasılat maksimumda', '5/3, hasılat azaldı', '1, hasılat değişmedi'],
        'Eğim sabitken esneklik de sabit kalır mı?',
        'Başlangıçta |dQ/dP| × P/Q hesapla. Ardından P × Q parabolünün tepesini bul.',
        'İlk miktar 90. Esneklik 3 × 50 / 90 = 5/3. Hasılat 240P − 3P², türevi 240 − 6P. P = 40’ta tepe değer 4.800, önceki hasılat 4.500.',
      ],
    ],
  ],
  [
    /arz ve talep|arz[ıa]? (?:eğrisi|fonksiyonu)|piyasa dengesi|supply and demand/,
    [
      [
        'Rekabetçi piyasada Qd = 120 − 2P ve Qs = 3P − 30. Satıcıdan birim başına 10 TL vergi alınıyor. Yeni satış miktarı ve alıcının yüklendiği vergi payı nedir?',
        '48 birim ve %60',
        ['48 birim ve %40', '40 birim ve %100', '54 birim ve %60'],
        'Önce vergisiz denge fiyatını bul.',
        'Alıcının ödediği fiyat satıcının net fiyatından 10 TL fazladır.',
        'Vergisiz fiyat 30. Yeni dengede 120 − 2P = 3(P − 10) − 30. Alıcı 36 öder, satıcıya 26 kalır, miktar 48 olur. Alıcının ek ödemesi 6 TL, yükün %60’ıdır.',
      ],
      [
        'Qd = 150 − 3P, Qs = 2P. Devlet fiyatı en fazla 24 olarak belirliyor. Karaborsa yok ve arz edilen her birim satılıyor. Kıtlık ve işlem hacmindeki azalma sırasıyla kaç birimdir?',
        '30 ve 12',
        ['30 ve 30', '18 ve 12', '12 ve 30'],
        'Tavan fiyat dengeyi etkiliyor mu?',
        'Talep fazlasını, önceki işleme göre kayıptan ayır.',
        'Denge fiyatı 30 ve miktarı 60. Tavanda talep 78, arz 48. Kıtlık 78 − 48 = 30 fakat satış kaybı 60 − 48 = 12.',
      ],
    ],
  ],
  [
    /regresyon|en küçük kareler|linear regression/,
    [
      [
        'Tahmin modeli ŷ = 20 + 1,8X − 0,25Z. İki gözlem arasında X 5, Z 8 artıyor. İlk artık −2, ikinci gözlenen Y ilkinden 10 fazla. İkinci artık kaçtır?',
        '+1',
        ['+3', '−5', '−1'],
        'Artık, gözlemden tahmini çıkarınca kalan farktır.',
        'Tahmindeki değişimi bul. Artık değişimini ilk artığa ekle.',
        'Tahmin 1,8 × 5 − 0,25 × 8 = 7 artar. Gözlem 10 arttığı için artık 3 yükselir. İkinci artık −2 + 3 = 1.',
      ],
      [
        'Ücret regresyonunda eğitimin gerçek katsayısı 4, yeteneğin katsayısı 3. Yeteneğin eğitim üzerine basit regresyon eğimi 0,5. Diğer dışsallık varsayımları sağlanıyor. Yeteneği dışarıda bırakırsak eğitim katsayısının anakütle değeri ve sapmanın yönü nedir?',
        '5,5 ve yukarı',
        ['2,5 ve aşağı', '4 ve sapmasız', '7 ve yukarı'],
        'Eğitimle birlikte değişen hangi etki eğitim katsayısına taşınır?',
        'Dışlanan değişkenin etki katsayısını yardımcı regresyonun eğimiyle çarp.',
        'Sapma 3 × 0,5 = 1,5. Kısa regresyonda katsayı 4 + 1,5 = 5,5 olur. Bu fark eğitimin ek nedensel etkisi sayılamaz.',
      ],
    ],
  ],
  [
    /harcama çarpanı|keynesyen çarpan|marjinal tüketim eğilimi|expenditure multiplier/,
    [
      [
        'C = 40 + 0,8(Y − T), T = 0,25Y ve ithalat M = 0,1Y. Diğer harcamalar sabit. Kamu alımları 30 artarsa denge geliri ve ithalat ne kadar artar?',
        '60 ve 6',
        ['150 ve 15', '75 ve 7,5', '45 ve 4,5'],
        'Harcamanın gelire bağlı kısmında vergiyi nerede kullanırsın?',
        'Tüketim eğiliminden ithalat sızıntısını da çıkarıp 1 / (1 − eğim) uygula.',
        'Tüketim eğimi 0,8 × 0,75 = 0,6. Net harcama eğimi 0,6 − 0,1 = 0,5. Çarpan 2 olduğu için gelir 60, ithalat 6 artar.',
      ],
      [
        'Kapalı ekonomide C = 20 + 0,75(Y − T). Yatırım sabit. Kamu alımları ve götürü vergiler aynı anda 40 artınca denge geliri ile özel tüketimdeki değişim nedir?',
        '+40 ve 0',
        ['0 ve −30', '+160 ve +90', '+10 ve −22,5'],
        'Vergi artışı tüketimi ilk turda ne kadar azaltır?',
        'Önce net otonom talep değişimini çarpanla genişlet, sonra harcanabilir gelire dön.',
        'İlk etki 40 − 0,75 × 40 = 10. Çarpan 4, gelir artışı 40. Vergi de 40 arttığından harcanabilir gelir ve özel tüketim değişmez.',
      ],
    ],
  ],
  [
    /fırsat maliyeti|karşılaştırmalı üstünlük|opportunity cost/,
    [
      [
        'A ülkesi aynı kaynakla 12 ton buğday veya 6 ton pamuk, B ise 8 ton buğday veya 2 ton pamuk üretiyor. Üretim sınırları doğrusal. Her ikisinin de kesin kazandığı takas hangisi?',
        'A, 1 ton pamuğu 3 ton buğdaya satar.',
        [
          'B, 1 ton pamuğu 3 ton buğdaya satar.',
          'A, 1 ton pamuğu 4 ton buğdaya satar.',
          'A, 1 ton pamuğu 2 ton buğdaya satar.',
        ],
        'Her ülkede bir ton pamuk için vazgeçilen buğdayı bul.',
        'İki tarafın da kazanması için takas oranı iki maliyetin tam arasında olmalı.',
        'Pamuk maliyeti A’da 2, B’de 4 ton buğday. Oran 3 iken A kendi maliyetinden fazla alır, B kendi üretim maliyetinden az öder. Sınırdaki oranlarda bir ülke kayıtsız kalır.',
      ],
    ],
  ],
];

const usable = (line: string) =>
  line.length >= 24 &&
  line.length <= 500 &&
  !reviewHint(line) &&
  !uncertainLine(line) &&
  !garbledText(line) &&
  !line.includes('://') &&
  !/^(?:Örnek olay ·|Çözüm ·|Kendi cümlelerinle açıkla ·|Kendini sına ·|Bağlantı kur ·|EconNotes tarafından|Kaynakça ·|Ana savın geçerli|Notu kapat\.|Ana fikri ilk kez|Vikipedi katkıda|Wikipedia katkıda)/.test(
    line,
  );
function arrange(answer: string, wrong: string[], key: string) {
  const choices = wrong.slice();
  const index = Array.from(key).reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 0) % 4;
  choices.splice(index, 0, answer);
  return choices;
}
export function caseQuestions(topics: Topic[]): GuideQuestion[] {
  const rows = topics.flatMap((topic) =>
    topic.evidence.flatMap((line, i) =>
      usable(line)
        ? [{ topic, line, ref: topic.evidenceRefs?.[i] || topic.ref, lower: line.toLocaleLowerCase('tr') }]
        : [],
    ),
  );
  const groups = cases.map(([match, items]) => {
    const hit = rows.find((r) => match.test(r.lower));
    if (!hit) return [];
    return items.map(
      ([prompt, answer, wrong, a, b, solution]): GuideQuestion => ({
        format: 'test',
        application: true,
        ref: hit.ref,
        sectionRef: hit.topic.ref,
        evidence: hit.line,
        prompt: 'Örnek olay · ' + prompt,
        answer,
        options: arrange(answer, wrong, prompt),
        hints: [a, b],
        solution,
      }),
    );
  });
  return [0, 1, 2].flatMap((i) => groups.flatMap((group) => (group[i] ? [group[i]] : [])));
}

// A self-assessed transfer task is useful for disciplines without a numerical case.
export function comparePassages(topics: Topic[]): GuideQuestion[] {
  return topics.flatMap((t) => {
    const lines = t.evidence
      .map((line, i) => ({ line, ref: t.evidenceRefs?.[i] || t.ref }))
      .filter(
        (o) =>
          usable(o.line) &&
          o.line.length < 240 &&
          !o.line.includes('=') &&
          /[.!]$/u.test(o.line) &&
          !/^(?:Bir koşul değiştiğinde|Ana kavramı tanımla|Günlük hayattan|İleri okuma için)/.test(o.line),
      );
    return lines.flatMap(({ line, ref }, i): GuideQuestion[] => {
      const second = lines[i + 1];
      if (i % 2 || !second || line === second.line) return [];
      const tasks = [
        [
          'Bu iki ifadeyi bir vaka üzerinden karşılaştır. İkinci ifade ilkini kanıtlıyor mu? Kararını gerekçelendir ve hangi ek bilgiyle değişebileceğini açıkla.',
          'İki savı ayırdım, örnekte ikisini de sınadım ve çıkarım için gereken varsayımı veya karşı örneği açıkladım.',
          'İkinci ifade doğruyken ilki yanlış olabilir mi? Bir sınır durumu dene.',
        ],
        [
          'Bu iki bilgiyi kullanarak bir karar vermen gerekiyor. İki seçenek öner, birini seç ve hangi koşul değişirse diğerini tercih edeceğini açıkla.',
          'İki seçeneği aynı ölçüte göre karşılaştırdım, her ifadeyi gerekçemde kullandım ve kararımı değiştirecek koşulu belirttim.',
          'Hangi koşulu sabit tuttun? Yalnızca onu değiştirip iki seçeneği yeniden karşılaştır.',
        ],
        [
          'Bu iki bilgiyi ilk kez öğrenen birinin yapabileceği bir hatayı örnekle. Hatanın nerede başladığını bul ve yeni bir örnekle düzelt.',
          'Olası yanılgıyı ifade ettim, kaynaktaki ayrımı gösterdim ve düzeltmeyi farklı bir örnekte sınadım.',
          'İki kavramı birbirinin yerine kullanırsan hangi bölümün anlamı bozulur?',
        ],
      ];
      const [task, criteria, hint] = tasks[(i / 2) % tasks.length];
      return [
        {
          format: 'written',
          ref,
          sectionRef: t.ref,
          evidence: line,
          prompt: '“' + line + '”\n“' + second.line + '”\n' + task,
          answer: 'Öz değerlendirme · ' + criteria,
          hints: ['İki ifadede özne, koşul ve sonuçları ayrı yaz.', hint],
          solution:
            'İkinci dayanak (' +
            (second.ref || t.title) +
            ') · ' +
            second.line +
            ' Yanıtında kaynaktan aldığın bilgiyle kendi varsayımını ayrı göster.',
        },
      ];
    });
  });
}

// Build joint recall only from independent, unambiguous pairs in the same source section.
export function pairedQuestions(topics: Topic[]): GuideQuestion[] {
  return topics.flatMap((t) => {
    const rows = t.evidence.flatMap((line, i) => {
      if (
        !usable(line) ||
        line.length > 210 ||
        line.includes('=') ||
        /^(Örnek olay|Çözüm|Ana sav|EconNotes|Notu kapat)/.test(line)
      )
        return [];
      const parts = line.match(/^([\p{Lu}][\p{L}\p{N} -]{3,44}?)\s*(?:,|:|–|—)\s+(.{24,})$/u);
      if (
        !parts ||
        parts[1].split(' ').length > 4 ||
        /^(Buna|Ancak|Ayrıca|Örneğin|Oysa|Özellikle|Dolayısıyla|Öncelikle|Sonuç|Bu )/u.test(parts[1])
      )
        return [];
      return [{ line, term: parts[1].trim(), claim: parts[2], ref: t.evidenceRefs?.[i] || t.ref }];
    });
    const counts = new Map<string, number>();
    for (const row of rows) {
      const key = row.term.toLocaleLowerCase('tr');
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const unique = rows.filter((row) => counts.get(row.term.toLocaleLowerCase('tr')) === 1);
    return unique.flatMap((a, i): GuideQuestion[] => {
      const b = unique[i + 1],
        c = unique[(i + 2) % unique.length];
      if (
        i % 2 ||
        !b ||
        unique.length < 3 ||
        a.claim === b.claim ||
        [a, b, c].some((r) =>
          (a.claim + b.claim).toLocaleLowerCase('tr').includes(r.term.toLocaleLowerCase('tr')),
        )
      )
        return [];
      const answer = a.term + ' / ' + b.term;
      const prompt =
        'İki bulguyu birlikte değerlendirdiğinde nottaki hangi kavram çifti sırayla eşleşir?\nI. ' +
        a.claim +
        '\nII. ' +
        b.claim;
      return [
        {
          prompt,
          answer,
          format: 'test',
          evidence: a.line,
          ref: a.ref,
          sectionRef: t.ref,
          options: arrange(
            answer,
            [b.term + ' / ' + a.term, a.term + ' / ' + c.term, c.term + ' / ' + b.term],
            prompt,
          ),
          hints: [
            'İlk bulguda hangi özellik ayırt edici?',
            'İkinci bulguyu ilkinden bağımsız değerlendir. İki koşulu aynı anda sağlayan çifti ara.',
          ],
          solution: 'İlk dayanak · ' + a.line + ' İkinci dayanak (' + (b.ref || t.title) + ') · ' + b.line,
        },
      ];
    });
  });
}

export function enrichPractice(
  topics: Topic[],
  formats: GuideFormat[],
  base: GuideQuestion[],
  count: number,
  level: DifficultyLevel,
) {
  if (level === 'easy' || !formats.some((f) => f === 'test' || f === 'written')) return base;
  const pool: GuideQuestion[] = caseQuestions(topics).map((q, i) =>
    formats.includes('test') && (!formats.includes('written') || i % 3 !== 2)
      ? q
      : {
          ...q,
          format: 'written',
          options: undefined,
          prompt: q.prompt + ' Çözüm adımlarını gerekçelendir.',
        },
  );
  if (formats.includes('written')) pool.push(...comparePassages(topics));
  if (formats.includes('test')) pool.push(...pairedQuestions(topics));
  if (!pool.length && level !== 'hard') return base;
  const other = level === 'hard' ? base.filter((q) => q.format === 'gap' || q.format === 'boolean') : base;
  const selected = pool.slice(0, level === 'hard' ? count : Math.ceil(count / 2));
  for (const format of new Set(formats)) {
    if (selected.some((q) => q.format === format)) continue;
    const extra = [...pool, ...other].find((q) => q.format === format);
    if (!extra) continue;
    const i = selected.findIndex((q) => selected.filter((x) => x.format === q.format).length > 1);
    if (selected.length < count) selected.push(extra);
    else if (i >= 0) selected[i] = extra;
  }
  return [...selected, ...other.filter((q) => !selected.includes(q))].slice(0, count);
}

export function asQuiz(q: GuideQuestion, topic: string, open = false): QuizQuestion {
  return {
    type: open ? 'short_answer' : 'multiple_choice',
    question: q.prompt,
    topic,
    hints: q.hints,
    ...(open
      ? {
          sampleAnswer: q.answer + ' ' + (q.solution || ''),
          rubric: ['İlgili varsayımı belirleme', 'Çözüm adımlarını gösterme', 'Sonucu yorumlama'],
        }
      : { options: q.options, correctIndex: q.options?.indexOf(q.answer) }),
    explanation: q.solution,
    sourceSection: q.ref,
    difficulty: 'hard',
    bloomLevel: 'Analiz ve karşılaştırma',
  };
}

// Reject a definition or bare arithmetic even when a generator labels it "hard".
export function requiresReasoning(stem: string, explanation: string) {
  const text = stem.toLocaleLowerCase('tr').replace(/\s+/gu, ' ').trim();
  if (
    text.length < 66 ||
    explanation.trim().length < 45 ||
    /_{3,}|boşluğa|biçiminde açıklanan kavram|tanımlanan kavram|aşağıdakilerden hangisi.{1,45}tanımıdır/.test(
      text,
    )
  )
    return false;
  const quantitative =
    (text.match(/\d+(?:[.,]\d+)?/g) || []).length >= 3 &&
    /oran|değiş|sonuç|etki|hesapla|yorum|karşılaş|azal|artı|artt|denge/.test(text);
  return (
    quantitative ||
    /varsay|koşul|durumunda|olursa|değiştiğinde|senaryo|çıkarıla|çıkarım|karşılaştır|çeliş|gerekçel|geçersiz|değerlendir|savunul|açıklanabilir|sonucuna|nedensel|farklılaş|söylenemez|hangisi beklen|öngör/.test(
      text,
    )
  );
}
