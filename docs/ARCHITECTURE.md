# Mimari ve iş kuralları

```mermaid
flowchart TD
  UI["React web arayüzü"] --> API["NestJS API"]
  UI --> RTC["LiveKit Cloud ses odası"]
  API --> PG["PostgreSQL"]
  API --> REDIS["Redis eşleşme ve bildirim"]
  API --> PAY["Stripe Checkout ve portal"]
  PAY --> HOOK["İmzalı webhook"]
  HOOK --> PG
  WORKER["Arka plan worker"] --> PG
  WORKER --> RTC
  WORKER --> MAIL["SMTP"]
  API --> RTC
  REDIS --> UI
```

Redis → arayüz oku, API’nin Socket.IO geçidi üzerinden bildirim yayınlamasını temsil eder. Tarayıcı Redis’e doğrudan bağlanmaz. Ses paketleri HTTP API’den geçmez.

## Hesaplar

E-posta/parola girişi. Parola scrypt ile hashlenir. Oturum ve doğrulama belirteçlerinin sadece SHA-256 özeti PostgreSQL’de tutulur. Rastgele oturum 14 gün geçerlidir; çerez HttpOnly/SameSite=Lax, üretimde Secure. Parola yenileme mevcut oturumları iptal eder. Kayıtta 18+ ve koşul onayı istenir; bu bir yaş doğrulama hizmeti değildir.

Üretimde aynı origin arayüz/API tercih edilir. Yazma istekleri `Origin` kontrolünden geçer. Yalnız Stripe webhook rotası imzalı makine isteği olarak bu kontrolden muaf tutulur. İstek sınırı Redis’te atomik uygulanır. Yönetim işlemleri ayrıca rol kontrolü ve denetim kaydı gerektirir.

## Eşleşme

Aramaya katılan tarayıcı her 10 saniyede heartbeat gönderir. Redis sıralı kümesinde 35 saniyeden eski kayıtlar temizlenir. En eski 100 aday arasından rastgele uygun aday seçilir. Dil/bölge ve iki taraflı engel kontrolü yapılır. Kısa Redis kilidi seçimleri düzenler; asıl çift atama engeli PostgreSQL kullanıcı satırlarının sıralı kilitlenmesi ve `active_call_id` kontrolüdür. `seeking` alanı iptal edilmiş bir aramanın tekrar eşleştirilmesini engeller. İptal eşleşmeden sonra gelirse henüz bağlanmakta olan oda kapanır.

Dil tercihlerinden biri “Tümü” ise diğerinin belirli dili kabul edilir. Profil dili bilgi amaçlıdır; mevcut filtre tek görüşmede seçilen dili ifade eder. İki belirli dil tercihi farklıysa eşleşme yapılmaz. Bölge ve cinsiyet filtreleri karşı tarafın profiline göre çift yönlü kontrol edilir. Cinsiyet filtresinde “Karışık” herkese açıktır; Kadın veya Erkek seçimi yalnız sunucunun doğruladığı aktif Gold üyeliğinde uygulanır. Gold sona erdiğinde kayıtlı özel filtre eşleşmede etkisizleşir.

Mesafe sınırı 5–50 km’dir; “50+ km” sınırsız demektir. İki tarafın sınırlarından küçük olanı geçerlidir ve ikisinin de konumu gerekir. Cihaz konumu iki ondalığa (~1 km) yuvarlanır, yalnız son değer `users` satırında tutulur; hiçbir yanıtta başka kullanıcıya konum veya mesafe dönmez.

Arkadaş listesindeki doğrudan arama, 30 saniyelik sunucu daveti oluşturur. Yalnız aktif arkadaşlar arayabilir; iki hesap da doğrulanmış, kısıtsız ve başka görüşmede değilse alıcı daveti kabul edebilir. Kullanıcı satırları sıralı kilitlenir, kabulden sonra normal `connecting` görüşmesi oluşturulur ve iki doğrulanmış mikrofon yayını gelmeden 120 saniyelik sayaç başlamaz. Reddetme, arayanın iptali ve süre aşımı iki tarafa gerçek zamanlı bildirilir.

## Vate Saati

Her gün `VATE_HOUR` (varsayılan 21, Almanya saati) ile başlayan bir saatlik ortak tanışma saati. Sunucu `bootstrap` yanıtında `vateHour: {startsAt, endsAt}` döndürür; arayüz bunu kişinin kendi saat diliminde gösterir. Eşleşme kuralları o saatte değişmez. Worker, başlangıçtan önceki 10 dakikada `preferences.vateHour` açık ve push abonesi olan kişilere günde bir hatırlatma gönderir; Redis kaydı ikinci gönderimi engeller.

## Görüşme durumları

```mermaid
stateDiagram-v2
  [*] --> connecting: İki kullanıcı atanır
  connecting --> active: İki mikrofon yayını doğrulanır
  connecting --> ended: İptal veya 60 saniye bağlantı zaman aşımı
  active --> active: 1 kredi veya Gold ile 60 saniye
  active --> ended: Süre biter, bitirilir veya engellenir
  ended --> [*]: Oda erişimi kapatılır
```

`expires_at` veritabanındaki yetkili bitiş zamanıdır. Arayüz sunucu saat farkını kullanarak yalnız gösterim yapar. Worker yaklaşık 500 ms döngüyle süreleri denetler. SMTP ve medya temizleme işleri ayrı döngüdedir; yavaş e-posta sunucusu sayaç denetimini durdurmaz.

Oda kapatma, `close_pending` ile kalıcıdır; başarısız medya işlemleri yeniden denenir. API/worker çökerse kayıtlar kaybolmaz; worker döndüğünde bitmiş çağrılar kapatılır. LiveKit veya ağ kesintisi, fiziksel ses kesme anını geciktirebilir; bunun için operasyonel izleme gerekir. Worker olmadan gerçek görüşme süresi uygulanmış sayılmaz.

LiveKit Cloud bağlantı kontrolünde taraflardan biri yaklaşık 30 saniyeden uzun süre yoksa görüşme sonlandırılır. Kontrol döngüsünün ve sağlayıcı yanıtlarının gecikmesi bu süreye eklenebilir. Mock modunda gerçek medya/presence kontrolü yoktur.

## Kredi işlemi

`extendInTransaction` önce görüşmeyi kilitler, katılımcıyı doğrular, işlem anahtarını kontrol eder, aktif süreyi ve kullanıcının durumunu doğrular. Sonra cüzdan satırını kilitler. Aktif Gold yoksa 1 kredi düşer ve ledger kaydı oluşur; Gold varsa bakiye değişmez. Ortak bitiş 60 saniye ilerler. İşlem tek transaction’da commit edilir.

Bir çağrıya başka kullanıcı adına veya başka çağrıda kullanılan idempotency anahtarıyla müdahale edilemez. UI başarısız uzatmayı tekrar gönderirken aynı anahtarı korur. Socket bildirimi başarısız olsa da commit geri alınmış gibi davranılmaz; istemci periyodik bootstrap ile toparlanır.

## Ödeme

Paket ID’si sunucudaki yapılandırmaya eşlenir. Stripe modunda gerçek tutar/parabirimi sağlayıcının fiyat kaydından alınır; istemci tutarı kabul edilmez. Sipariş tutarı ve miktarı kaydedilir. Checkout yaratımı sipariş ID’siyle idempotenttir.

Kredi teslimi yalnız doğrulanmış `paid` Checkout olayı ile yapılır. Provider event ID ve ayrıca `order:<id>` ledger referansı tekrarı önler. Gold, ödenmiş fatura dönemiyle etkinleşir. Abonelik durum olayları tek başına ödenmiş süreyi ileri taşımaz; eski olay yeni iptali geri açamaz. İade/itiraz otomatik kredi düzeltmesi yerine hesabı incelemeye alır; bu sürümde mali uzlaştırma operatör sorumluluğudur.

## Ölçek

Başlangıç topolojisi bir API, bir worker, PostgreSQL ve Redis’tir. Socket bildirimleri Redis üzerinden yayılır, ancak birden çok worker, büyük eşleştirme havuzu ve yüksek çağrı sayısı için yük testi/iş bölümlendirme yapılmadan kapasite iddiasında bulunulmaz. Şu an liste uçları son 100 geçmiş/rapor kaydı gibi sınırlı sonuç döndürür; sonraki sürümde imleçli sayfalama eklenebilir.
