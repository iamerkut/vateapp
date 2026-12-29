# Üretime geçiş ve işletim

Compose varsayılanı yerel geliştirme içindir. Bu dosya bir dağıtımın yapılmış olduğunu göstermez.

## Yayından önce

- `NODE_ENV=production`, `MEDIA_DRIVER=livekit`, `PAYMENT_DRIVER=stripe`, `COOKIE_SECURE=true`, `WEB_ORIGIN=https://...` kullan. Üretimde mock modları ve güvensiz çerez başlangıçta reddedilir.
- HTTPS sonlandıran güvenilir bir ters vekil kullan. Alan adını API ile aynı origin’de tut. `TRUST_PROXY` gerçek vekil sayısına göre ayarlanmalı; dışarıdan gelen sahte X-Forwarded-For başlıkları güvenilir vekilde temizlenmeli.
- PostgreSQL parolasını ve bağlantı bilgilerini değiştir, veritabanını dış ağa açma. Redis’i yalnız özel ağda tut; örnek Compose’u erişim kontrolü olmadan internete yayınlama.
- `LEGAL_OPERATOR_*` alanlarında unvan, adres, temsilci, iletişim, sicil ve vergi bilgilerini tamamla. Gizlilik, koşullar, topluluk, çerez, ödeme/iade, güvenlik ve Impressum taslaklarını yerel hukukçuya onaylat; gerekirse ilgili `LEGAL_*` metin alanlarıyla değiştir. Güncel taslak sürümü, metinler, açık sorular ve yer tutucular `docs/LEGAL-REVIEW.md` içinde toplandı. Onaylanan sürümü `LEGAL_APPROVED_VERSION` alanına yaz. Saklama süreleri, otomatik silme işleri, DSA kapsamı ve Alman tüketici uyuşmazlık bilgisi belirlenmeden taslak uyarısını kaldırma. Şablonlar hukuk danışmanlığı veya sözleşme değildir.
- Ödeme öncesi cayma onayı kutusu zorunludur; onay zamanı ve metin sürümü siparişe yazılır, ödeme sonrası e-postayla sipariş teyidi gönderilir. Onay metnini, teyit e-postasının kalıcı ortam şartlarını ve iade operasyonunu hukukçuya onaylat.
- SMTP alan adı/gönderici doğrulamasını yap. Mailpit’i üretimden çıkar. Docker’da `DOCKER_SMTP_HOST` ayarını unutma.
- Stripe test/live anahtar ve fiyatlarını karıştırma. Portalı, webhook olaylarını ve gerçek şirket/ürün uygunluğunu kontrol et.
- Örnek hesapları ve bilinen deneme parolalarını canlı veritabanına taşıma. Yönetici hesabına güçlü parola kullan. Üretimde yönetim paneli iki adımlı doğrulama (TOTP) olmadan açılmaz. `MFA_ENCRYPTION_KEY` (en az 32 rastgele karakter) gizli yönetilmeli ve 2FA açıldıktan sonra değiştirilmemelidir.
- Google ile giriş isteğe bağlıdır: Google Cloud Console’da OAuth istemcisi (Web) oluştur, yetkili yönlendirme URI’si olarak `WEB_ORIGIN/api/auth/google/callback` ekle, `GOOGLE_CLIENT_ID` ve `GOOGLE_CLIENT_SECRET` değerlerini yalnız sunucuya ver. Yalnız Google’ın doğruladığı e-postalar kabul edilir; aynı e-postalı hesap bağlanır ve bağlama denetim kaydına yazılır. Apple ile giriş Apple geliştirici hesabı gerektirdiği için eklenmedi.

## Minimum operasyon

PostgreSQL günlük yedek ve geri yükleme denemesi; worker çalışırlık alarmı; uzamış `close_pending`, başarısız SMTP, artan 5xx, yavaş DB ve webhook hata alarmları kur. `/api/health` DB ve Redis’i kontrol eder. `/api/health/worker`, worker’ın üç döngüsü (süre bitişi, kapanış tekrar kuyruğu, bakım) son 15 saniyede çalışmadıysa 503 döner; alarmı bu uca bağla. LiveKit sağlığı ayrıca izlenmelidir.

Worker saatte bir saklama işini çalıştırır (`RETENTION_*` gün ayarları). Cüzdan defteri, siparişler ve bunlara bağlı görüşme kayıtları otomatik silinmez.

LiveKit oda/katılımcı sayılarıyla uygulama çağrı kayıtlarını, Stripe ödemeleriyle sipariş/ledger kayıtlarını düzenli karşılaştır. Bu MVP otomatik mali uzlaştırma işi içermez. İade/itirazda `billing_hold` incelemesini yalnız ilgili ödeme sağlayıcı kaydını kontrol ettikten sonra kaldır.

`wallet_ledger` audit amaçlıdır; kayıtları UI’dan düzeltme/silme akışı yoktur. İşlem geri almak gerekiyorsa referanslı telafi kaydı tasarlanmalı, mevcut ledger satırı değiştirilmemelidir.

## Migration ve güncelleme

Migration işlemi tek transaction ve advisory lock altında uygulanır. Yeni sürümde `002_...sql` gibi yeni dosya ekle; üretimde uygulanmış `001_initial.sql` dosyasını değiştirme. Yedek al, migration çalıştır, API/worker sürümlerini uyumlu güncelle.

Entegrasyon denemesinde worker’ı durdurup tekrar başlat: süre dolmuş görüşme kapanmalı, bakiye tekrar düşmemeli. Redis kaybında eşleşme geçici durabilir; para ve görüşme kayıtları PostgreSQL’de kalır. Medya servisi ulaşılamazsa kapanış kuyrukta kalır ve tekrar denenir.

## Bilinen sınırlar

- Tek worker, küçük MVP havuzu; çok workerlı yürütme ve büyük hacim yük testi bu teslimde yapılmadı.
- HTTP liste uçları sınırlı sonuç döndürür; tam sayfalama/arama ürüne göre genişletilecek.
- Ses kaydı, canlı içerik analizi ve otomatik moderasyon yoktur; rapor inceleme ekranı vardır.
- Ücretli işlem iadeleri ve tüketilmiş kredi telafisi otomatik uygulanmaz.
- Silinen hesapta kişisel profil anonimleşir; ödeme ve güvenlik kayıtları tutulur. Otomatik saklama süreleri varsayılandır; mali kayıt süreleri hukukçuyla kesinleştirilmelidir.
- Görüşme sırasında Stripe Checkout yeni sekmede açılır; açılır pencere engellenirse kullanıcıya izin vermesi söylenir, sayfa değiştirilmez. Gömülü ödeme akışı yoktur.
- 2FA şifreleme anahtarı döndürme aracı yoktur. Telefonunu ve kurtarma kodlarını kaybeden kullanıcının 2FA’sını yönetici panelinden sıfırlamadan önce kimliğini doğrula (ör. kayıtlı e-postadan yanıt ve son ödeme bilgisi); gerekçe denetim kaydına yazılır. Arkadaş durumu (çevrimiçi/görüşmede) soket bağlantısından gelir; çok API örneğinde en geç 70 saniyede güncellenir.
- Hız sınırları: giriş e-posta başına 15 dakikada 10, 2FA kodu giriş denemesi başına 5, doğrulama/sıfırlama e-postası 15 dakikada 3, e-posta değişikliği saatte 3, veri dışa aktarma saatte 3, şikâyet saatte 10, arkadaşlık isteği saatte 30 (reddedilen kişi aynı kişiye 30 gün yeniden istek gönderemez; aynı istek en fazla günde bir bildirim üretir), hesap silme denemesi 15 dakikada 5.
- PWA yalnız sayfa açılışı için çevrimdışı ekran gösterir; API, bakiye ve görüşme durumu hiçbir zaman önbellekten verilmez.

## Test sitesi

`infra/staging/`, başka sitelerin de çalıştığı bir Ubuntu sunucusu içindir. Docker, nginx ve alan adının Let’s Encrypt sertifikası hazır olmalı. Depoyu `/opt/vateapp` içine indir ve `infra/staging/install.sh <alan-adı>` çalıştır; güncelleme için `git pull` sonrası aynı komut yeterlidir. Yalnız bu alan adının nginx ayarı değişir, eskisi `/root/<alan-adı>.nginx.old` olarak saklanır. Günlük veritabanı yedeği aynı sunucuda 14 gün tutulur; `scripts/pull-backup.ps1` yeni yedekleri bir Windows bilgisayara kopyalar. Tarayıcı bildirimi anahtarları ilk kurulumda sunucuda üretilir ve `.env` içinde kalır. Site parolasız açılır ama arama motorlarına kapalıdır. Kayıt, e-posta doğrulaması ister; postalar yalnız parolalı `/posta/` kutusuna düştüğü için dışarıdan kimse hesap açamaz. Kutunun parolası `/root/vateapp-sifreler.txt` dosyasındadır. Ödeme ve ses simülasyondur; e-postalar dışarı gitmez, `/posta/` kutusuna düşer. Bu kurulum herkese açık yayın için değildir.
