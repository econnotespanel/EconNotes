// Each scene has two five-second caption cues, shared by navigation and optional speech.
export const CUE_SECONDS = 5;
export const introChapters = [
  ['EconNotes’a hoş geldin', 'EconNotes, üniversite öğrencileri için bir not paylaşım platformu.', 'Birlikte bir ders seçelim ve sınava hazırlanalım.'],
  ['Menüyü keşfet', 'Telefonda alt çubuktaki Menü düğmesine dokun.', 'Ders arşivine gitmek için Notlar’ı seç.'],
  ['Üniversiteni seç', 'Önce notlarını görmek istediğin üniversiteyi seç.', 'Örneğimizde Düzce Üniversitesi’nin ders klasörlerini açıyoruz.'],
  ['Ders klasörleri', 'Her kart bir dersi ve paylaşılan not sayısını gösterir.', 'Mikro İktisat klasörünü açıp ders notlarına bakalım.'],
  ['Not ara', 'Arama kutusuna bir konu veya ders adı yaz.', 'Bölüm filtresiyle sonuçları daraltabilir, en yeni notları öne alabilirsin.'],
  ['Önizle ve indir', 'Önizle ile desteklenen dosyaları indirmeden incele.', 'İndirme hakkını kontrol et. Dosya için İndir’e dokun.'],
  ['Kendi notunu paylaş', 'Not Ekle ile ders bilgilerini gir ve dosyanı seç.', 'Paylaşma iznini onayladığın not, incelemeden sonra yayımlanır.'],
  ['Çalışma Stüdyosu', 'Stüdyo hesabında açıksa önce çalışacağın notu ekle.', 'Dosya yükleyebilir, metin yapıştırabilir veya EconNotes’tan seçebilirsin.'],
  ['Nasıl çalışmak istersin?', 'İsteğini kendi cümlelerinle yaz. Örneğin, talep eğrisini özetle.', 'Üç soru ve şemalı bir video da isteyebilirsin.'],
  ['Akıllı Prova', 'Cevabını seç ve ne kadar emin olduğunu belirt.', 'Zorlandığın soruları yeniden dene. Yanıtını nottaki cümleyle karşılaştır.'],
  ['Günlük Bilgi Yarışması', 'Ana sayfadaki günlük yarışmada bilgini sınayabilirsin.', 'Kazandığın puanları menüdeki Puan Geçmişim bölümünden takip et.'],
  ['Duyurular ve mesajlar', 'Güncel haberler için Duyurular bölümüne göz at.', 'Bir arkadaşına yazmak için Mesajlar bölümünü aç.'],
  ['Destek Merkezi', 'Bir sorunla karşılaşırsan Destek Merkezi’nden yardım iste.', 'Hangi sayfada ne olduğunu anlat. Şifreni asla paylaşma.'],
  ['Şimdi sıra sende', 'İlk adımın küçük olsun. Bugün bir ders seç.', 'Bir notu incele ve öğrendiklerini kendi cümlelerinle anlat.'],
] as const;

export const INTRO_DURATION = introChapters.length * 2 * CUE_SECONDS;
export const formatIntroTime = (seconds: number) =>
  Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

