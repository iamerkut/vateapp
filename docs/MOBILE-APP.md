# Android ve iOS uygulaması

`mobile/` klasörü, `apps/web` ekranlarını Capacitor ile gerçek uygulamaya çevirir. Ekranlar uygulamanın içindedir, veriler `VITE_API_ORIGIN` adresindeki sunucudan gelir. Web’de yapılan bir ekran değişikliği uygulamaya ancak yeni sürümle ulaşır.

- Uygulama kimliği: `com.vateapp.app`. Mağazada yayımlandıktan sonra değiştirilemez.
- Sürüm: Android için `mobile/package.json`, iOS için Xcode projesindeki `MARKETING_VERSION`. Mağazaya her yüklemede artmalı.
- En düşük sürüm: Android 8, iOS 16.

## Web’den farkları

- Oturum çerezle değil `X-Vate-Session` başlığıyla taşınır (soket: `auth.token`). Sunucu bunu yalnız uygulama kaynaklarından (`https://localhost`, `capacitor://localhost`) kabul eder; bu kaynaklardan gelen çerez yok sayılır. Anahtar telefonda uygulamanın kendi alanında durur ve yedeğe alınmaz.
- Android’de görüşme sırasında `CallService` ön plan hizmeti çalışır; ekran kilitlenince mikrofon kapanmaz. iOS’ta aynı amaçla `audio` arka plan modu açıktır.
- Google ile giriş ve “Uygulamayı yükle” gizlidir. Dosyalar paylaşma penceresiyle kaydedilir.
- `PAYMENT_DRIVER=mock` değilse satın alma kapalıdır: mağazalar kendi ödeme sistemlerini şart koşar, bkz. [MOBILE-STORE.md](MOBILE-STORE.md).
- Uygulama kapalıyken bildirim yoktur; Firebase ve Apple bildirim anahtarları gerekir.

## Android derleme

Java 21 ve Android SDK (`platforms;android-37.0`, `build-tools;37.0.0`) gerekir. Betik `%LOCALAPPDATA%\Android` altındaki `jdk` ve `Sdk` klasörlerini kendisi bulur.

```sh
npm ci && cd mobile && npm ci
npm run android   # mobile/out: telefona kurulan .apk, Google Play’e yüklenen .aab
```

İmza anahtarı depoda değildir: `~/.vateapp/vateapp.jks` ve `signing.properties`. **İkisini de güvenli bir yere yedekle.** Kaybolursa kurulu uygulamalar güncellenemez.

Şifreli test sitesi için `mobile/.env.local` içine `VITE_SITE_AUTH=kullanıcı:parola` yazılır (git’e girmez). Bu derleme site parolasını taşır; yalnız test edenlere ver, mağazaya yükleme.

Test edenler uygulamayı site parolasıyla `https://vateapp.com/app/vateapp.apk` adresinden indirir. Yeni sürümü koymak için: `scp mobile/out/vateapp-<sürüm>.apk root@<sunucu>:/var/www/vateapp/vateapp.apk`.

## iOS derleme

Mac ve Xcode 26 gerekir. Depodaki `iOS` GitHub işi uygulamayı her değişiklikte Mac’te derler, iPhone simülatöründe açar, ekran görüntüsü alır ve mikrofonu dener. Bu derleme imzasızdır, telefona kurulmaz.

Gerçek iPhone için Apple Developer hesabı gerekir. Mac’te: `npm run sync`, ardından `mobile/ios/App/App.xcodeproj` dosyasını Xcode’da aç, takımını seç, Archive ile TestFlight’a yükle.

## Mağazaya çıkmadan önce

Apple ve Google geliştirici hesapları, mağaza ödemesi, bildirimler, gizlilik beyanları ve onaylı yasal metinler tamamlanmalı; `VITE_SITE_AUTH` boş olmalı.
