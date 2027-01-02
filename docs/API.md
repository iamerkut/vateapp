# API özeti

HTTP temel yol: `/api`. Gövdeler JSON. Çerezle oturum. Yazma istekleri doğru `Origin` taşır. WebSocket `/socket.io`, yalnız `websocket` transport; oturum çerezi ve origin kontrolü vardır.

| Yöntem / yol                     | Görev                                                                                                   |
| -------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `GET /health`                    | DB/Redis sağlık                                                                                         |
| `GET /config`                    | Servis modları, yasal sürüm/taslak durumu ve metinler; secret dönmez                                    |
| `GET /products`                  | Sunucudan doğrulanmış katalog                                                                           |
| `POST /contracts`                | Girişsiz fesih/cayma bildirimi; kaydeder ve e-postayla teyit eder, aboneliği kendisi değiştirmez        |
| `POST /auth/register`            | `{email,password,name,gender,birthDate,adultConsent:true}`; isteğe bağlı `language`, `country`          |
| `POST /auth/login`               | `{email,password}`; HttpOnly çerez                                                                      |
| `POST /auth/logout`              | Oturumu kaldır                                                                                          |
| `POST /auth/forgot`              | `{email}`; parola linki                                                                                 |
| `POST /auth/resend`              | `{email}`; doğrulama linki                                                                              |
| `POST /auth/verify`              | `{token}`                                                                                               |
| `POST /auth/reset`               | `{token,password}`; tüm oturumları iptal                                                                |
| `GET /bootstrap`                 | Profil, cüzdan, Gold, ilişkiler, mevcut/geçmiş görüşme, sunucu saati                                    |
| `POST /matching`                 | Kuyruğa gir / heartbeat                                                                                 |
| `DELETE /matching`               | Aramayı iptal                                                                                           |
| `POST /calls/:id/token`          | Odaya özel ses token’ı                                                                                  |
| `POST /calls/:id/ready`          | Mikrofon yayınını sunucuda doğrula                                                                      |
| `POST /calls/:id/extend`         | `{key: UUID}`; idempotent 60 sn uzatma                                                                  |
| `POST /calls/:id/end`            | Görüşmeyi bitir                                                                                         |
| `POST /calls/:id/reaction`       | `{emoji}`; izinli 5 emoji                                                                               |
| `POST /calls/:id/heart`          | `{intro?: string}`; başlamış görüşmenin diğer katılımcısına gizli kalp                                  |
| `DELETE /calls/:id/heart`        | Bu görüşmede gönderilen kalbi ve notu geri çek                                                          |
| `POST /calls/:id/report`         | `{reason,detail,block}`                                                                                 |
| `POST /calls/:id/rating`         | `{rating:1..5}`                                                                                         |
| `PATCH /profile`                 | Ad, cinsiyet, bölge, `bio`, `showBio`, `showRegion`; `showBio` olmadan gelen `bio` gizli kalır          |
| `PUT /profile/avatar`            | `{image}`; base64 JPEG, en çok 64 KB → `{version}`                                                      |
| `PATCH /profile/avatar`          | `{swipeVisible}`; fotoğrafı Swipe kartında göster/gizle                                                 |
| `DELETE /profile/avatar`         | Profil fotoğrafını kaldır                                                                               |
| `GET /avatars/:version`          | JPEG; yalnız sahibi, arkadaşları ve karşılıklı beğeniler                                                |
| `PATCH /preferences`             | Tema, bildirim, hareket, sesler, Gold otomatik uzatma                                                   |
| `PATCH /matching-preferences`    | `{language,country,gender,distance?,ageMin?,ageMax?}`; Kadın/Erkek Gold, km konum, yaş doğum yılı ister |
| `PUT /birth-year`, `DELETE`      | `{year}`; 30 günde 3 değişiklik. Silmek yaş aralığını da kaldırır                                       |
| `PUT /location`                  | `{lat,lon}`; ~1 km’ye yuvarlanmış konumu paylaş/yenile (saatte 12)                                      |
| `DELETE /location`               | Konumu sil, mesafe sınırını kaldır                                                                      |
| `POST /friends/:id/request`      | Önceden görüşülen kişiye istek; reddedilirse 30 gün yinelenemez                                         |
| `POST /friends/:id/call`         | Arkadaşa 30 saniyelik sesli arama daveti gönder                                                         |
| `POST /swipe`                    | Swipe ekranını aç/yenile (10 sn’de bir): beni hazır say, hazır ve uygun kişileri döndür                 |
| `DELETE /swipe`                  | Swipe ekranından çık; artık hazır sayılmam                                                              |
| `GET /swipe/photos/:version`     | JPEG; yalnız sahibi hazırken ve fotoğrafı Swipe’a açıkken                                               |
| `POST /swipe/:id/call`           | Hazır bir kişiye 30 saniyelik arama daveti; reddeden 24 saat yeniden aranamaz                           |
| `POST /swipe/:id/report`         | `{reason,detail,block}`; yalnız son 1 saatte kartını gördüğüm kişi, görüşme gerekmez                    |
| `POST /call-invites/:id/accept`  | Gelen aramayı kabul et; güvenli görüşme odasını oluştur                                                 |
| `DELETE /call-invites/:id`       | Gelen aramayı reddet veya giden aramayı iptal et                                                        |
| `POST /requests/:id/accept`      | Gelen isteği kabul                                                                                      |
| `DELETE /requests/:id`           | İsteği reddet / geri çek                                                                                |
| `DELETE /friends/:id`            | Arkadaşlığı kaldır                                                                                      |
| `DELETE /blocks/:id`             | Engeli kaldır                                                                                           |
| `POST /billing/checkout`         | `{productId,key:UUID}` → `{url}` veya mock `{complete:true}`                                            |
| `POST /billing/portal`           | Gold abonelik yönetimi; mock modda üyeliği kapatır                                                      |
| `POST /webhooks/stripe`          | Ham gövde + Stripe-Signature; public fakat imzalı                                                       |
| `DELETE /account`                | `{password}`; profil anonimleştirme + abonelik iptali                                                   |
| `GET /admin/reports`             | Son 100 bildirim                                                                                        |
| `PATCH /admin/reports/:id`       | `{status:'open'                                                                                         | 'resolved'}` |
| `GET /admin/users?q=...`         | En çok 50 kullanıcı                                                                                     |
| `GET /admin/avatars/:version`    | İnceleme için profil fotoğrafı                                                                          |
| `DELETE /admin/users/:id/avatar` | Fotoğrafı kaldır; kayıt altına alınır                                                                   |
| `PATCH /admin/users/:id`         | Askıya alma / ödeme incelemesini kapatma; kayıt altına alınır                                           |

Kalpler emoji tepkilerinden ve arkadaşlıktan bağımsızdır. Kişi başına her yönde tek kalp saklanır; tekrar gönderim önceki notu değiştirmez. En fazla 160 karakterlik `intro` isteğe bağlıdır. `GET /bootstrap` içindeki `data.hearts` yalnız kullanıcının gönderdiği kalpleri içerir (`person`, `callId`, `intro`, `card`). Karşılıklı beğenide `card: {intro}` karşı tarafın notunu içerir; aksi durumda `card: null`. Engellenen çiftler listelenmez. Notlar Socket.IO ile gönderilmez.

Hatalar `{message:string}` ve uygun HTTP durum koduyla döner. Başarılı gövdesiz uçlar 2xx dönebilir. UUID ve alan sınırları sunucuda doğrulanır. Kullanıcı ID’si request body’den oturum sahibi olarak alınmaz.

Socket olayları: `refresh` (bootstrap yenile), `reaction` (`callId,userId,emoji`), `signed-out`. Kritik para/süre komutları WebSocket’ten kabul edilmez. Oturum geçerliliği Socket bağlantısı boyunca periyodik tekrar kontrol edilir.

Yönetici: `GET /admin/contracts` açık fesih/cayma bildirimlerini listeler, `PATCH /admin/contracts/:id` (`note`) sonuçlandı olarak kapatır.
