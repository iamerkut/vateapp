# Ses, ödeme ve e-posta ayarları

## LiveKit Cloud

1. Kendi LiveKit Cloud projenin WebSocket URL’sini, API key ve secret değerlerini `.env` içine yaz.
2. `MEDIA_DRIVER=livekit` yap. Secret anahtarını `apps/web` içine veya `VITE_*` değişkenine koyma.
3. Yerel bilgisayarda localhost, dış cihazlarda HTTPS kullan. İki farklı hesapla eşleş; iki tarafta da mikrofon iznini ver.
4. Başlangıçta 02:00, tek kredi uzatmada 03:00 civarı ve yalnız uzatanın bakiyesinde -1 gözle.
5. Süre bitişi, bitir, engelle, bağlantı kopması ve worker yeniden başlatma senaryolarında oda/katılımcıların kapandığını LiveKit panelinden doğrula.
6. Bir cihazda mikrofonu kapat. Kısa ağ kesintisinden sonra otomatik bağlantıyı, ardından tam kopma sonrası “Sessiz yeniden bağlan” seçeneğini ayrı ayrı dene. İkinci cihazda, kullanıcı mikrofonu kendisi açana kadar ses duyulmamalı. Ses bağlantısı yenilenirken görüşme sayacı sıfırlanmamalı.

Yerel kontrol: `npm run test:voice -w apps/web` Edge’in sanal mikrofonuyla LiveKit istemcisinin gerçek ses izini sınar. Oda ve ağ olayları test içinde canlandırılır; anahtar gerekmez. Bu kontrol iki cihazlı ses aktarımı testinin yerine geçmez.

API kısa ömürlü, kullanıcı kimliğine ve tek odaya bağlı token üretir; yalnız mikrofon yayınlama ve ses alma yetkisi verir. Oda en çok iki katılımcılıdır. Hazır bildirimi istemciden geldiğinde API, LiveKit’te mikrofon yayınının gerçekten bulunduğunu kontrol eder.

Bu paket **LiveKit Cloud** için tasarlanmıştır. Self-host kurulumunda token iptal/yeniden katılım davranışını ayrıca ele almadan yalnız URL değiştirip üretime geçme. Oda bitişinde katılımcı çıkarılır, oda silinir; kapanan görüşmeye API yeni token vermez.

Kaynaklar: https://docs.livekit.io/reference/server-sdk-js/ ve https://docs.livekit.io/frontends/reference/tokens-grants/

## Stripe test kurulumu

Bu adaptör web Checkout içindir. Sağlayıcının şirketin/ülken/ürünün için kullanılabilirliğini kendi hesabında doğrula. Native uygulama mağaza ödemeleri ayrı adaptör gerektirir.

Örnek ürünler:

| `.env` alanı          | Ürün      | Tür                  |
| --------------------- | --------- | -------------------- |
| `STRIPE_PRICE_SMALL`  | 20 kredi  | Tek seferlik         |
| `STRIPE_PRICE_MEDIUM` | 60 kredi  | Tek seferlik         |
| `STRIPE_PRICE_LARGE`  | 150 kredi | Tek seferlik         |
| `STRIPE_PRICE_GOLD`   | Gold Plus | 1 ayda bir yenilenen |

Gold Plus fiyatını Stripe’ta aylık yinelenen 14,00 EUR olarak oluştur; `STRIPE_GOLD_CURRENCY=eur` ve `STRIPE_GOLD_AMOUNT_MINOR=1400` ile eşleşmelidir. Checkout kartı başlangıçta toplar, hesap başına tek 7 günlük deneme açar ve ardından otomatik yeniler. İlk ücretli fatura ile her doğrulanmış aylık yenileme 10 kredi verir. Diğer paketlerin para birimi `STRIPE_CURRENCY` ile eşleşmelidir.

1. Test secret key ve dört price ID’sini ayarla; `PAYMENT_DRIVER=stripe` yap.
2. Stripe webhook hedefi: `https://alan-adin/api/webhooks/stripe`.
3. Şu olayları gönder:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `invoice.paid`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `charge.refunded`
   - `charge.dispute.created`
4. Endpoint’in `whsec_...` imza anahtarını `STRIPE_WEBHOOK_SECRET` yap.
5. Müşteri portalını etkinleştir; iptal/ödeme yöntemi yönetimine izin ver. Bu MVP’de paket değiştirme, promosyon kodları, kupon ve otomatik vergi hesaplama akışı etkinleştirilmemiştir. Bunları açacaksan sipariş toplamı doğrulamasını da tasarla.
6. Kullanıcı Gold Plus’ı “Aboneliği yönet” üzerinden yönetir. Portalda dönem sonunda iptali etkinleştir. Deneme bitiminden yaklaşık 48 saat önce zamanlanmış e-posta gönderilir; hesap silme aktif aboneliği sunucudan hemen iptal eder.

Yerel webhook yönlendirme için Stripe CLI örneği:

```bash
stripe listen --forward-to localhost:8080/api/webhooks/stripe
```

CLI’nin gösterdiği imza anahtarını kullan; `.env` değişiminden sonra API ve worker servislerini yeniden oluştur. Checkout → kredi yükleme, gecikmiş webhook, aynı olayı tekrar gönderme, başarısız ödeme, Gold yenileme/iptal ve iade/itiraz akışlarını test hesabında dene.

Gold açık ödeme oturumunun birden çok kez oluşturulmasını azaltmak için 31 dakikalık bekleyen sipariş koruması vardır. Checkout 30 dakikada sona erer. Webhook gecikirse ödeme başarılı görünse bile haklar sunucu doğrulaması gelene kadar açılmaz.

Kaynak: https://docs.stripe.com/webhooks ve https://docs.stripe.com/billing/subscriptions/webhooks

## SMTP

Yerelde SMTP `mailpit:1025`, kutu `localhost:8025`. Gerçekte `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` ayarla. Docker kullanırken ayrıca `DOCKER_SMTP_HOST=gercek-smtp-host` tanımla; aksi halde Compose SMTP’yi yerel Mailpit’e yönlendirir. Adres `mailpit` veya `localhost` iken kayıt ekranı, e-postaların henüz gönderilmediğini söyler; gerçek adres girilince bu not kendiliğinden kalkar. Kullanıcı e-postaları kişinin seçtiği arayüz diliyle (tr/de/en) yazılır.

Port 465 için TLS, diğer portlarda Nodemailer’ın STARTTLS desteği kullanılır. Sertifika doğrulamasını kapatma. Worker kuyruğu okur, en fazla 8 deneme yapar. Başarılı e-posta satırı silinir; başarısız mesajların birikmesi izlenmelidir. Gönderim sırasında çökme nedeniyle aynı e-posta tekrar gidebilir; link tek kullanımlıktır.

## Web Push

`npx web-push generate-vapid-keys --json` ile uygulamaya özel VAPID anahtarları üret. Genel anahtarı `VAPID_PUBLIC_KEY`, gizli anahtarı yalnız sunucudaki `VAPID_PRIVATE_KEY` alanına yaz. `VAPID_SUBJECT` için işletmeye ait `mailto:` adresi veya HTTPS URL kullan. Gizli anahtarı `VITE_*` değişkenine ya da istemci koduna koyma.

Kullanıcı, uygulama tercihlerinden her cihaz için ayrıca izin verir. Bildirim tercihi kapalı, hesap askıda/silinmiş veya abonelik geçersizse gönderim yapılmaz; sağlayıcının `404/410` yanıtı geçersiz aboneliği temizler. Web Push üretimde HTTPS ve desteklenen tarayıcı gerektirir.
