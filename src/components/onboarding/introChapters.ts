// The narrated film has two equal cues per scene.
export const CUE_SECONDS = 5;
export const introChapters = [
  ["EconNotes’a hoş geldin", "Merhaba! EconNotes’a hoş geldin!", "Burada ders notlarını bulabilir, sınava hazırlanabilirsin."],
  ["Menüyü keşfet", "Menü bilgisayarda solda, telefonda sağ altta.", "Hadi, menüden Notlar’ı açalım."],
  ["Üniversiteni seç", "Önce üniversiteni seç. Biz Düzce’yle başlayalım.", "İşte derslerin! Her birinin kendi klasörü var."],
  ["Ders klasörleri", "Kartın altında kaç not olduğunu görebilirsin.", "Bugün biraz Mikro İktisat çalışalım mı?"],
  ["Notunu bul", "Listede aradığın konuyu bulamadın mı?", "Arama kutusuna talep yaz. İşte aradığımız not!"],
  ["Önizleme ve indirme", "Önizle’ye dokun ve sayfaya basılı tut.", "İndirme hakkın varsa, İndir’e dokunup notunu sakla."],
  ["Notunu paylaş", "Sen de notlarını paylaşmak ister misin? Not Ekle’ye dokun.", "Ders bilgilerini gir. Paylaşma iznin olan dosyayı seç."],
  ["Çalışma Stüdyosu", "Şimdi sıra sende! Çalışma Stüdyosu’nu aç.", "Burada kendi notunu yükleyebilir ya da metnini yapıştırabilirsin."],
  ["Notuna soru sor", "Aklına takılanı kendi cümlelerinle sor.", "Mesela, talep eğrisini anlatıp üç soru hazırlar mısın?"],
  ["Rahat okuma", "Kaynağa dönmek için Notu oku’ya dokun.", "Yazılar küçük mü geldi? Tek dokunuşla büyüt."],
  ["Günlük Bilgi Yarışması", "Kısa bir mola! Bilgini sınamaya ne dersin?", "Ana sayfadan günlük yarışmaya katılabilirsin."],
  ["Pazartesi Şans Çarkı", "Bir de pazartesi sürprizimiz var!", "Şans çarkını aç. Hakkın hazırsa çevir, ödülünü gör."],
  ["Mesajlar ve destek", "Mesajlar’da arkadaşını ekle, sonra ona yazabilirsin.", "Yardıma ihtiyacın olursa Destek Merkezi yanında."],
  ["Şimdi sıra sende", "Bugün bir ders seç ve ilk sorunu sor.", "İyi çalışmalar!"],
] as const;

export const INTRO_DURATION = introChapters.length * 2 * CUE_SECONDS;
export const formatIntroTime = (seconds: number) =>
  Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
