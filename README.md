# Vateapp — tam proje başlangıcı

Rastgele sesli arkadaşlık uygulaması için **çalıştırılabilir web MVP kaynak kodu**. Cursor’da klasör olarak açılmak üzere hazırlanmıştır. Açık/koyu tema, mobil uyumlu ekranlar, API, veritabanı, eşleştirme, süre/kredi kuralları, Gold, ödeme ve ses adaptörleri aynı projededir.

Bu paket canlı bir hizmete kurulmuş değildir. Varsayılan yerel modda **ses aktarılmaz, ödeme alınmaz**; buna karşın hesaplar, eşleşmeler, kredi işlemleri ve görüşme durumları gerçek API/veritabanı üzerinden çalışır. Gerçek servisler `.env` ile etkinleştirilir. Kod, üretim öncesi servis ve cihaz doğrulaması gerektirir.

## Hızlı başlangıç — önerilen Docker yolu

Gerekenler: Docker Desktop / Docker Engine + Compose, `.env` hazırlamak için Node.js 24.

```bash
npm run setup
docker compose up --build -d
docker compose exec api node dist/cli.js seed
```

- Uygulama: http://localhost:8080
- Yerel e-posta kutusu: http://localhost:8025
- Sağlık: http://localhost:8080/api/health
- Örnek hesaplar: `ada@example.test` ve `mert@example.test`
- Her ikisinin parolası: `AnrufixDemo123!`
- Başlangıç bakiyesi: 25 deneme kredisi. Seed yalnız geliştirme ortamında çalışır.

**İki ayrı tarayıcı profili** kullan; aynı tarayıcıdaki iki normal sekme aynı giriş çerezini paylaşır. Bir hesap normal, diğeri gizli pencerede olabilir. İki hesapta da “Konuşmaya başla” düğmesine bas. Eşleşince mikrofon kendiliğinden bağlanır; bağlanamazsa “Mikrofonu bağla” düğmesi kalır. Mock modunda bu yalnızca hazır durumunu bildirir. İki taraf hazır olunca sayaç başlar.

Yeni kullanıcı kaydında e-posta doğrulama bağlantısı Mailpit’e gelir. Mailpit gerçek e-posta göndermez. Süresi dolan bağlantıyı giriş ekranından yeniden isteyebilirsin.

```bash
# Durum / loglar
docker compose ps
docker compose logs --tail=100 api worker
# Yerel hesabı yönetici yap
docker compose exec api node dist/cli.js admin ada@example.test
# Durdur; kayıtlar volume içinde korunur
docker compose down
```

`docker compose down -v` veritabanını siler; normal durdurma için kullanma.

## Cursor’da ne açılacak?

ZIP’i çıkar, `anrufix-fullstack` klasörünü Cursor’da aç. Önce [CURSOR-PROJECT.md](CURSOR-PROJECT.md) dosyasını okut. Kalıcı proje kuralları `.cursor/rules/anrufix.mdc` içindedir. Mevcut uygulaman farklı bir teknolojiyle yazıldıysa bu kodu ayrı klasörde çalıştır ve entegrasyonu sonradan yap.

## Teknoloji ve klasörler

| Konum                         | Görev                                                  |
| ----------------------------- | ------------------------------------------------------ |
| `apps/web`                    | React 19, TypeScript, Vite; açık/koyu/sistem tema      |
| `apps/api/src/main.ts`        | NestJS HTTP API, oturum, kaynak kontrolü, istek sınırı |
| `apps/api/src/gateway.ts`     | Oturum doğrulamalı Socket.IO bildirimleri              |
| `apps/api/src/worker.main.ts` | Süre bitişi, oda kapatma tekrarları, e-posta kuyruğu   |
| `apps/api/migrations`         | PostgreSQL şeması ve sürümlü migration                 |
| `apps/api/tests`              | PostgreSQL uyumlu PGlite üzerinde iş kuralı testleri   |
| `infra`                       | API/Web Dockerfile ve Nginx ters vekil                 |
| `compose.yaml`                | PostgreSQL, Redis, API, worker, web, Mailpit           |
| `docs`                        | Mimari, servis ayarları, API ve doğrulama raporu       |

Bağımlılıklar `package-lock.json` ile sabitlenmiştir. Kurulumda `npm ci` kullan.

## Ekranlar

Giriş, kayıt, e-posta doğrulama, parola sıfırlama; ana sayfa, eşleşme, görüşme ve görüşme değerlendirmesi; arkadaşlar/istekler, geçmiş; kredi paketleri ve işlem geçmişi; Gold; profil, uygulama ve eşleşme tercihleri; gizlilik, koşullar, engellenen kullanıcılar, hesap silme; yönetici bildirim ve hesap paneli.

Ses ekranında mikrofon, tarayıcı destekliyorsa ses çıkışı seçimi, emoji, arkadaş isteği, uzatma, sonraki kişi, bildirim/engelleme ve bitirme vardır. Mobil tarayıcıların hoparlör yönlendirme desteği değişir; desteklenmeyen cihazda çıkış cihaz ayarlarından değiştirilir.

## İş kuralları

- Her görüşme iki tarafın mikrofon yayını hazır olduktan sonra 120 saniye ile başlar.
- `1 kredi = 60 saniye`. Uzatan kişi öder; **ortak görüşme süresi** uzar.
- Gold üyesinin uzatması kredi düşürmez. Diğer kişinin Gold olması senin bakiyeni değiştirmez.
- Gold otomatik uzatma tercihi açıksa sunucu süre bitmeden 60 saniye ekler. Taraflardan biri bitirebilir.
- Bakiye, Gold yetkisi, ödeme doğrulaması ve görüşme bitişi sunucunun sorumluluğundadır.
- Ödeme dönüş URL’si tek başına kredi vermez. İmzalı ödeme olayı doğrulanmalıdır.
- Aynı uzatma anahtarı tekrar gönderildiğinde yeniden ücret alınmaz. Bakiyenin eksiye düşmesi DB kısıtıyla da engellenir.
- Engelleme iki yönde eşleşmeyi durdurur, arkadaş bağlantısını kaldırır ve mevcut ortak görüşmeyi bitirir.

## Docker dışında geliştirme

```bash
npm ci
npm run setup
docker compose up -d postgres redis mailpit
```

`.env` içinde `WEB_ORIGIN=http://localhost:5173`, `TRUST_PROXY=0` yap. `DATABASE_URL` ve `REDIS_URL` localhost olarak kalsın. PostgreSQL kullanıcı/parolasını değiştirdiysen URL’yi de güncelle.

```bash
npm run db:migrate
npm run db:seed
# Üç ayrı terminal:
npm run dev:api
npm run dev:worker
npm run dev:web
```

API ve worker komutları önce derler; kaynak değişince yeniden başlat. Web Vite ile yenilenir. Yerel geliştirmede port 3001 API, port 5173 arayüzdür. Doğrudan IP/telefon testi için HTTPS ve doğru `WEB_ORIGIN` ayarı gerekir.

## Gerçek servisler

[docs/PROVIDERS.md](docs/PROVIDERS.md) adımlarını uygula:

1. LiveKit Cloud projesi aç; `MEDIA_DRIVER=livekit` ve anahtarları ayarla.
2. Stripe test ortamında üç tek seferlik kredi ürünü ve bir aylık Gold fiyatı oluştur. `PAYMENT_DRIVER=stripe`, fiyat ID’leri, webhook imza anahtarı ve müşteri portalını yapılandır.
3. Gerçek e-posta için SMTP bilgilerini ve Docker’da `DOCKER_SMTP_HOST` değerini ayarla.
4. HTTPS alan adı, güvenli çerez, onaylı yasal metinler ve operasyon ayarlarını tamamla.

Stripe burada örnek gerçek ödeme adaptörüdür. Başka ödeme sağlayıcısı kullanacaksan `Billing` katmanını onun sunucu API’si ve imzalı bildirimleriyle değiştir. Sağlayıcı hesabı açma, üretim anahtarları ve satış koşulları pakete dahil değildir.

## Kontroller

```bash
npm run build
npm test
npm run test:ui
```

Backend testleri Docker gerektirmeden PGlite üzerinde çalışır. UI testi jsdom ile etkileşim kontrolüdür; görsel tarayıcı veya gerçek mikrofon testi değildir. Ayrıntılı çalıştırılmış kontroller ve sınırlar: [docs/VERIFICATION.md](docs/VERIFICATION.md).

Android ve iOS uygulaması: [docs/MOBILE-APP.md](docs/MOBILE-APP.md).

## Kapsam sınırı

Bu, web için tek API + tek worker ile başlanan bir MVP’dir. Native iOS/Android uygulaması, mağaza içi satın alma, kayıtlı ses, otomatik içerik moderasyonu, otomatik iade yönetimi ve çok bölgeli yüksek erişilebilirlik içermez. Ödeme iadesi/itirazı hesabı incelemeye alır; operasyon ekibi yönetim panelinden değerlendirir. Görüşme/ödeme kayıtlarının saklama ve silme politikası işletmeye göre tamamlanmalıdır.

Üretim için yedekleme, uyarılar, cihaz testleri, gerçek sağlayıcı uçtan uca testi ve kapasite testi yapılmalıdır. Bu paketin test sonucu kapasite veya üretim sertifikasyonu değildir.
