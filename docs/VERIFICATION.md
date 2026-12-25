# Doğrulama raporu

Son güncelleme: 26 Eylül 2026. Node.js 24. Windows 11, Docker Desktop, Microsoft Edge (Playwright kanalı `msedge`).

## Çalıştırılan kontroller

| Kontrol                  | Sonuç                           | Gerçek kapsam                                                             |
| ------------------------ | ------------------------------- | ------------------------------------------------------------------------- |
| `npm run build`          | Başarılı                        | NestJS TypeScript derlemesi, web `tsc --noEmit` ve Vite çıktısı           |
| `npm test`               | 51/51 başarılı                  | Gerçek SQL şeması (001–015) ve iş servisleri, PGlite PostgreSQL motorunda |
| `npm run test:ui`        | Başarılı                        | Derlenmiş React kodu, jsdom, kontrollü HTTP/Socket yanıtları              |
| `npm run test:e2e`       | 14/15; İngilizce adım ayrı geçti | Yeni imaj, Edge 390×844. Tam turda `en`, aynı IP’deki başka tarayıcı yüzünden dakika sınırına takıldı |
| `npx prettier --check …` | Başarılı                        | `apps/*/src`, testler, `apps/web/scripts`, `apps/web/public`, `scripts`   |
| Docker HTTP smoke        | 17 + 25 + 16                    | Yeni imaj: gerçek API, PostgreSQL, Redis, worker ve Mailpit               |
| `scripts/load-test.mjs`  | 100 ve 1000 kullanıcı, hata yok | Yerel Docker, tek API örneği, mock ses/ödeme, geçici yüksek IP sınırı     |

Yük testi (1000 sanal kullanıcı × 2 tur, 33,9 sn, 26 939 istek): 1000 görüşme, 2000 ücretli uzatma. Aynı anahtarla eşzamanlı 2000 tekrar isteğin hepsi `duplicate` döndü, çift kesinti yok. Her görüşmede eklenen süre uzatma sayısı × 60 sn. Sonrasında veritabanında her yük hesabı için bakiye = 50 + defter toplamı, negatif bakiye yok, açık görüşme/kuyrukta kalan yok. Gecikme tek API sürecinde yüksek: giriş p95 6,6 sn (scrypt), bootstrap p95 2,2 sn / p99 3,9 sn, eşleşme süresi p95 9,6 sn. 100 kullanıcıda tüm uçlar p95 < 30 ms. Hesaplar: `node dist/cli.js seed-load 1000` (yalnız mock adaptörlerle), betik: `node scripts/load-test.mjs 1000 2`. IP sınırı `RATE_LIMIT_API_PER_MIN` / `RATE_LIMIT_AUTH_PER_MIN` ile yalnız test süresince yükseltildi; nginx `X-Forwarded-For` başlığını ezdiği için sahte IP kabul edilmez.

Bu turdaki yeni backend testleri: yaş sınırı, Google kimlik doğrulama/bağlama, cevapsız arama bildirimi, destek talebi, davet ödülü (kendini davet, davet edenle görüşme, kısa görüşme, açık bildirim beklemesi, tek ödeme, aylık sınır), görüşme sonrası güvenlik sorusu (yalnız üye, gizli, yalnız “evet”e yükselir), risk sinyali (farklı kişi eşiği, otomatik işlem yok), günlük istatistik (yalnız toplam, tekrar hesapta çift sayım yok).

Backend kontrolleri (önceki turlara ek olarak bu turda eklenenler):

- Saklama işi eski görüşme/puan, çözülmüş rapor, denetim kaydı ve ödeme olayı kayıtlarını siliyor. Kredi hareketi veya rapor bağlı görüşmeler ile cüzdan defteri korunuyor.
- Veri dışa aktarma kendi kayıtlarını içeriyor. Parola özeti, 2FA sırrı ve karşı tarafın kimliği/e-postası içermiyor.
- Ödeme siparişine cayma onayı zamanı ve metin sürümü yazılıyor. Tekrarlı ödeme denemesinde tek sipariş teyidi kuyruğa giriyor.
- TOTP RFC 6238 test vektörü doğru. Giriş parola sonrası kod istiyor. Aynı kod ikinci kez kabul edilmiyor. Sır veritabanında şifreli duruyor.
- E-posta değişikliği yeni adresten onaylanıyor. Kullanılan adrese değişim reddediliyor. Bağlantı tek kullanımlık.
- İptal edilen aramaya ait geç `POST /matching` kullanıcıyı kuyruğa sokmuyor.
- Arkadaş durumu: görüşmedeki arkadaş `busy`, bağlı olan `online`.
- 2FA kurtarma kodları: etkinleştirmede 10 kod veriliyor, veritabanında yalnız özetleri duruyor, her kod bir kez girişe izin veriyor, yenileme eski kodları geçersiz kılıyor. Hesap silinince 2FA sırrı ve kodlar kaldırılıyor.

Docker smoke (25/25; 21 önceki kontrol + kurtarma koduyla giriş, kullanılmış kodun reddi, kalan 9 kod, kodların yenilenmesi ve kurtarma koduyla 2FA kapatma): veri dışa aktarma; cayma onayı olmadan ödemenin 400 dönmesi; onaylı deneme ödemesi; iptal edilmiş aramanın gecikmeli istekle kuyruğa girmemesi; yönetim panelinin normal kullanıcıya 403 dönmesi; 2FA kurulum/etkinleştirme, parola sonrası kod adımı, yanlış kodun reddi, doğru kodla giriş, tekrar kullanılan kodun reddi ve kapatma; e-posta değişikliği; Mailpit’te sipariş teyidi, yeni adrese onay ve eski adrese uyarı e-postası; worker sağlık sinyali. Worker durdurulunca `/api/health/worker` 503, yeniden başlayınca 200 döndü.

Docker smoke (yönetici, 16/16): yönetici 2FA sıfırlama; kendi hesabında, kısa gerekçeyle, normal kullanıcıyla ve 2FA kapalı hesapta reddedilmesi; hedef oturumlarının kapanması; parolayla kodsuz giriş; `mfa_reset` denetim kaydı; Mailpit’te sıfırlama e-postası ve askıya alma e-postasındaki karar, gerekçe, dayanak, insan incelemesi, tarih ve mahkeme hakkı satırları.

Mobil E2E (13/13): açık/koyu tema sistemden geliyor; ana sayfa CTA ve alt menü görünür alanda; Keşfet/Arkadaşlar/Geçmiş/Profil ve eşleşme/görüşme/özet/çevrimdışı ekranlarında yatay taşma ve 24 px altı dokunma hedefi yok; iki tarayıcı bağlamı eşleşiyor, iki taraf mikrofonu bağlayınca sayaç başlıyor, sayaç ve “Görüşmeyi bitir” görünür alanda; bitirince özet açılıyor; manifest ve ikonlar erişilebilir; service worker kuruluyor; ağ yokken çevrimdışı sayfa açılıyor, `/api` önbellekten verilmiyor; sayfa hatası yok. Ekran görüntüleri `apps/web/tests/screenshots/` altına yazılır (git dışı).

E2E ile bulunan ve düzeltilen: 390×844 ekranda “Görüşmeyi bitir” butonu kaydırmadan görünmüyordu (y≈907). Butonu mobilde yapışkan yaptım. Sayaç, saat farkı ölçümündeki gecikme yüzünden kısa süre 02:01 gösterebiliyordu; artık toplam süreyle sınırlı.

## Bu turda çalıştırılamayanlar

- Gerçek LiveKit ile iki cihaz arası ses, mikrofon izni reddi, kopma ve yeniden bağlanma denenmedi.
- Stripe test hesabıyla Checkout, deneme, yenileme, iptal, portal ve webhook yoluyla sipariş teyidi uçtan uca denenmedi. Teyit e-postası yalnız mock ödeme yolunda Mailpit’te görüldü.
- iOS Safari/Android Chrome gerçek cihazda PWA kurulumu ve mikrofon izni denenmedi. E2E yalnız masaüstü Edge’in mobil emülasyonudur.
- Çevrimiçi durumu gerçek iki soket bağlantısıyla uçtan uca doğrulanmadı; birim testi ve kod incelemesi var. Çoklu API örneğinde son soket kontrolü yalnız yerel örneği görür; durum anahtarı 70 sn içinde kendiliğinden düşer.
- Harici/yönetilen PostgreSQL/Redis ve çoklu API örneğiyle yük testi, gerçek SMTP, alan adı/TLS ve üretim yedeklemesi denenmedi.
- Google ile giriş uçtan uca denenmedi (kullanıcıya ait OAuth istemcisi gerekir). Apple ile giriş eklenmedi.
- Hukuki metinler (saklama süreleri, cayma onayı metni, sipariş teyidi, askıya alma bildirimi) hukukçu onayı bekleyen taslaktır; inceleme paketi `docs/LEGAL-REVIEW.md`.

Vite, LiveKit istemci parçası yaklaşık 518 kB olduğu için boyut uyarısı verir; parça dinamik yüklenir, derleme hatası değildir.

## Bilinen açık riskler

- Mock medya modunda kopma algılanmaz; kapanan sekmedeki görüşme süre dolunca biter. LiveKit modunda worker 30 saniyelik kopukluğu kapatır.
- `MFA_ENCRYPTION_KEY` değiştirilirse 2FA açık hesapların kodları çalışmaz. Anahtar döndürme aracı yoktur.
- Yönetici 2FA sıfırlaması kimlik doğrulamayı yöneticinin yazdığı gerekçeye bırakır; sistem kimliği kendisi doğrulamaz.

## Kullanıcının ortamındaki kabul akışı

1. Docker kurulumu ve sağlık kontrolü (`/api/health`, `/api/health/worker`) başarılı olsun; kayıt/doğrulama Mailpit ile tamamlansın.
2. İki ayrı hesap rastgele eşleşsin; başka bir kullanıcı aynı anda iki çağrıya atanmasın.
3. İki gerçek ses yayını hazır olduğunda 02:00 başlasın; mikrofon kapama ve ses iletimi doğrulansın.
4. Tek/çift tıklama ve yeniden gönderim senaryolarında 1 kredi karşılığı tam 60 sn eklensin. Aynı anahtar yalnız bir işlem olsun.
5. Gold yenileme/iptal, kredi satın alma, başarısız/gecikmiş/tekrarlı/sırasız webhooklar ve sipariş teyidi test edilsin.
6. Bitir/engelle/süre bitişinde LiveKit oda erişimi kesilsin. Worker yeniden başlatınca eski çağrılar toparlansın.
7. Yönetici hesabında 2FA açılsın (üretimde zorunlu); rapor çözme notu, gerekçeli askıya alma e-postası ve denetim kaydı kontrol edilsin.
8. Gerçek telefonda PWA kurulumu, açık/koyu temalar, klavye odağı ve ses izinleri kontrol edilsin.
