# Mağaza uygulaması kararı

Durum: C seçeneği (Capacitor) seçildi, 27 Aralık 2026. Uygulama `mobile/` klasöründedir, bkz. [MOBILE-APP.md](MOBILE-APP.md). Mağaza ödemesi henüz yazılmadı; o gelene kadar uygulamada gerçek satın alma kapalıdır. Mağaza dışında Vateapp PWA olarak da kurulabilir (tarayıcıdan “Ana ekrana ekle”). Tanıtım sayfası ve `/install` iPhone ile Android için bu adımları gösterir. Mağaza uygulaması yayımlanınca `APP_STORE_URL` / `PLAY_STORE_URL` doldurulur; sayfa o zaman mağaza düğmesini gösterir.

## Mağaza ödemesi neden gerekli

Apple App Store (Kural 3.1.1) ve Google Play (Ödeme politikası), uygulama içinde tüketilen dijital ürünlerin satışında mağazanın kendi ödeme sistemini şart koşar. Vateapp kredileri ve Gold Plus bu kapsama girer. Mağaza uygulamasında Stripe Checkout kullanılamaz; AB’de DMA kapsamındaki alternatif ödeme programları ek sözleşme, komisyon ve ülke kısıtıyla gelir ve ayrıca incelenmelidir.

## Seçenekler

| Seçenek                      | Ödeme                                       | Artı                                                 | Eksi                                                                         |
| ---------------------------- | ------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| A. Yalnız PWA                | Stripe                                      | Komisyon yok, tek kod tabanı, hemen yayında          | Mağazada görünmez; iOS’ta bildirim için ana ekrana ekleme şart               |
| B. Google Play (TWA) + PWA   | Google Play Billing (Android uygulamasında) | Android’de mağaza görünürlüğü, kod değişikliği az    | Play Billing entegrasyonu ve %15–30 komisyon                                 |
| C. iOS + Android (Capacitor) | StoreKit + Play Billing, web’de Stripe      | Tam mağaza varlığı, yerel bildirim ve arka plan sesi | En büyük iş: iki mağaza hesabı, inceleme süreçleri, iki ek ödeme sağlayıcısı |

## Mağaza ödemesi için gereken sunucu işleri

Mevcut kurallar aynen geçerli kalır: yalnız doğrulanmış sunucu olayı krediyi yükler, istemci fiyatına güvenilmez, tekrar gelen olay ikinci kez işlenmez.

1. `orders.provider` alanı: `stripe`, `apple`, `google` (yeni migration).
2. Satın alma doğrulama uç noktası: istemci yalnız mağaza makbuzunu / `purchaseToken` bilgisini gönderir. Sunucu bunu App Store Server API veya Google Play Developer API ile doğrular. Ürün kimliği sunucudaki katalogla eşleşmeli; tutar ve para birimi mağazadan okunur.
3. Mağaza sunucu bildirimleri: App Store Server Notifications v2 (JWS imzası doğrulanır) ve Google Real-time Developer Notifications (Pub/Sub, kimlik doğrulamalı push). Yenileme, iade, iptal ve geri ödeme olayları mevcut `provider_events` tekrar korumasına bağlanır.
4. Gold Plus: mağaza aboneliği `subscriptions` tablosuna `provider` ile yazılır; bir kullanıcının aynı anda iki sağlayıcıdan Gold alması engellenir.
5. İadede krediler cüzdan defterine ters kayıtla düşülür; bakiye eksiye düşerse mevcut `billing_hold` kuralı uygulanır.
6. Cayma onayı ve sipariş teyidi mağaza akışında da kaydedilir (Apple/Google kendi teyidini de gönderir).

## Kullanıcıdan gerekenler

- Apple Developer Program ve/veya Google Play Console hesabı (şirket adına).
- Mağazada ürün kimlikleri (kredi paketleri, Gold Plus aboneliği) ve fiyat seviyeleri.
- Sunucu anahtarları: App Store Connect API anahtarı (Issuer ID, Key ID, .p8), Google servis hesabı JSON’u. Bunlar yalnız sunucu ortam değişkenlerinde tutulur.
- Test kullanıcıları: Apple Sandbox hesabı, Google lisans test hesabı.

Bu bilgiler gelmeden mağaza ödeme adaptörü yazılmaz; sahte başarı gösteren bir adaptör kullanılmaz.
