// The narrated film has two equal cues per scene.
export const CUE_SECONDS = 5;
export const introChapters = [
  ['EconNotes’a hoş geldin', 'EconNotes’a hoş geldin. Burada ders notlarını bulabilir, paylaşabilirsin.', 'Birlikte bir ders seçelim ve sınava hazırlanalım.'],
  ['Ders notlarını bul', 'Telefonda menüyü aç. Bilgisayarda sol tarafa bak.', 'Ders notlarına girerek üniversitelerin listesine ulaşabilirsin.'],
  ['Üniversiteni seç', 'Şimdi notlarını görmek istediğin üniversiteyi seç.', 'Örneğin, Düzce Üniversitesinin derslerine göz atalım.'],
  ['Ders klasörleri', 'Her kartta dersin adını ve not sayısını görürsün.', 'Mikro İktisat klasörünü açıp notlara bakalım.'],
  ['Arama ve filtreler', 'Arama kutusuna bir ders ya da konu yaz.', 'Bölümünü seçerek aradığın notu daha hızlı bulabilirsin.'],
  ['Önizleme ve indirme', 'Önizleme seçeneği varsa dosyayı indirmeden incele.', 'İndirme hakkını kontrol et ve indir düğmesine bas.'],
  ['Notunu paylaş', 'Kendi notunu paylaşmak için Not Ekle düğmesini seç.', 'Ders bilgilerini gir. Paylaşma iznin olan dosyayı gönder.'],
  ['Çalışma Stüdyosu', 'Stüdyo hesabında açıksa şimdi kendi notunu yükle.', 'Dilersen metin yapıştır ya da arşivden bir not seç.'],
  ['Notuna soru sor', 'Ne öğrenmek istediğini kendi cümlelerinle anlat.', 'Mesela, talep eğrisini açıkla ve üç soru hazırla.'],
  ['Akıllı Prova', 'Cevabını seç ve ne kadar emin olduğunu belirt.', 'Yanıtını notunla karşılaştır. Zorlandığın soruları tekrar çöz.'],
  ['Günlük yarışma', 'Ana sayfadaki günlük yarışmayla bilgini sınayabilirsin.', 'Kazandığın puanları Puan Geçmişim bölümünde görebilirsin.'],
  ['Duyurular ve mesajlar', 'Yenilikleri takip etmek için duyurulara göz at.', 'Bir arkadaşına yazmak istersen mesajlar bölümünü aç.'],
  ['Destek Merkezi', 'Bir sorunla karşılaşırsan Destek Merkezinden yardım iste.', 'Hangi sayfada ne olduğunu anlat. Şifreni paylaşma.'],
  ['Şimdi sıra sende', 'Bugün bir ders seç. Bir notu kendi cümlelerinle özetle.', 'Sonra kendine bir soru sor. İyi çalışmalar!'],
] as const;

export const INTRO_DURATION = introChapters.length * 2 * CUE_SECONDS;
export const formatIntroTime = (seconds: number) =>
  Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
