# Cursor’a verilecek proje talimatı

Bu klasör Vateapp uygulamasının tam web MVP kaynak kodudur. Önce README.md, .cursor/rules/anrufix.mdc ve docs klasörünü oku. Dosyaları baştan üretme; mevcut projeyi çalıştır, doğrula ve gerekli uyarlamaları bu yapıda yap.

## İlk görev

1. Node.js 24 ve Docker Compose durumunu kontrol et.
2. `npm ci` ve `npm run setup` çalıştır. Var olan `.env` dosyasını ezme.
3. `docker compose up --build -d` ile servisleri başlat; migration servisi başarılı bitmeli.
4. `docker compose exec api node dist/cli.js seed` ile iki geliştirme hesabı oluştur.
5. `http://localhost:8080` adresini aç. İki ayrı tarayıcı profili ile örnek hesapları dene.
6. `npm run build`, `npm test`, `npm run test:ui` çalıştır. Başarısızlıkları nedenleriyle düzelt.
7. Gerçek mikrofon ve ödeme testi için yalnızca benim sağlayacağım test anahtarlarını kullan. Anahtarlar yoksa mock modu açık tut ve bunu açıkça belirt.

## Ürün

Rastgele bir kişiyle sesli eşleşme. İlk 2 dakika ücretsiz. Her kredi 1 dakika uzatır. Gold aktifken sınırsız ücretsiz uzatma; isteğe bağlı otomatik uzatma. Uzatma iki kişinin ortak görüşme süresini artırır, yalnız uzatanın kredisi düşer. Sunucu doğrulanmış iki ses yayını olmadan sayacı başlatmaz.

## Tasarım

Vateapp’in nar kırmızısı, kayısı, kırık beyaz ve espresso renklerini ve kalp oluşturan iki hayaletli logosunu koru. Mor ve lila kullanma. Açık tema varsayılan; koyu ve sistem teması destekli. Mobil ekranda tek ana eylem, kompakt çağrı ekranı, görünür sayaç ve kolay erişilen bitir/şikâyet kontrolleri kullan. Erişilebilir odaklar ve hareket azaltma desteğini koru.

## Mimariyi koru

- `apps/web`: React + TypeScript + Vite
- `apps/api`: NestJS, PostgreSQL, Redis, Socket.IO
- `worker.main.ts`: süreler, oda kapatma tekrarları, e-posta kuyruğu
- `Media`: mock / LiveKit Cloud
- `Billing`: mock / Stripe Checkout, webhook ve abonelik portalı
- PostgreSQL: hesap, cüzdan defteri, sipariş, abonelik, görüşme, arkadaşlık, engelleme, rapor, yönetici denetim kayıtları

Tarayıcıda kredi/Gold otoritesi oluşturma. Kredi bakiyesini localStorage’dan okuma. İstemcinin sayaç doldu olayı ile ücret veya kalıcı görüşme durumu belirleme. Gerçek modda taklit başarılı sonuç üretme.

## Gerçek servislere geçişte

docs/PROVIDERS.md ve docs/DEPLOYMENT.md izlenmeli. LiveKit Cloud oda kapatma/token iptali, Stripe tekrarlı/sırasız webhooklar, abonelik yenileme/iptal, mikrofon izni reddi, bağlantı kopması ve worker yeniden başlatma iki gerçek tarayıcıyla denenmeli. Sağlayıcı hesabı/alan adı/SMTP bilgileri benden alınmadan uydurulmasın.

## Geliştirmeyi teslim ederken

Değişen dosyaları, kullanıcı davranışını, test sonuçlarını ve canlı ortamda henüz denenmeyen noktaları belirt. Veritabanını sıfırlama, canlıya yayınlama, ücret tahsil etme veya mevcut projeyi topluca değiştirme işlemleri için ayrıca açık talimat bekle.
