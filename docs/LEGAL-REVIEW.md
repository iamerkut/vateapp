# Hukuki inceleme paketi

Güncelleme: 25 Aralık 2026. Metin sürümü: `2026-12-25-draft.5`. Hedef pazar: Almanya/AB tüketicileri. Arayüz dili: Türkçe.

Bu belge, yayından önce yerel bir hukukçunun (Almanya; tüketici hukuku, GDPR/DSGVO ve DSA) onaylaması gereken metinleri ve soruları tek yerde toplar. Buradaki metinler uygulamada **şu an gösterilen** metinlerdir. Hukukçu değişiklik isterse ilgili dosya güncellenir, `LEGAL_VERSION` artırılır ve onaylanan sürüm `LEGAL_APPROVED_VERSION` ortam değişkenine yazılır. Onay gelene kadar uygulama tüm hukuki sayfalarda “taslak” uyarısı gösterir ve üretim yapılandırması açılmaz.

Tam metinler uygulamada Profil > Hukuki Merkez altında ya da `GET /api/config` yanıtında (`privacy`, `terms`, `community`, `payments` …) okunabilir. Kaynak: `apps/api/src/legal.ts`.

## 1. Saklama süreleri ve otomatik silme

Teknik olarak uygulanan (worker saatte bir çalışır, süreler `RETENTION_*` ile değiştirilebilir):

| Veri                                                                  | Süre                      | Not                                             |
| --------------------------------------------------------------------- | ------------------------- | ----------------------------------------------- |
| Kredi hareketi veya rapor bağlantısı olmayan görüşme metadatası, puan | 180 gün                   | Katılımcılar, zamanlar, süre, puan              |
| Çözülmüş raporlar                                                     | 365 gün                   | Açık raporlar inceleme bitene kadar             |
| Sonuçlanan fesih/cayma bildirimleri                                   | 3 yıl 6 ay                | Açık bildirimler sonuçlanana kadar; ispat amacı |
| Yönetici denetim kayıtları                                            | 730 gün                   |                                                 |
| Ödeme sağlayıcısı olay kimlikleri (tekrar koruması)                   | 90 gün                    |                                                 |
| Görüşme işlem anahtarları / yanıtlanmış arama davetleri               | 7 gün / 30 gün            |                                                 |
| Teslim edilemeyen e-postalar                                          | Son denemeden 7 gün sonra |                                                 |
| Oturumlar / doğrulama bağlantıları                                    | En fazla 14 gün / 30 dk   |                                                 |
| Sipariş, abonelik, cüzdan defteri ve bunlara bağlı görüşmeler         | Otomatik silinmez         | Mali kayıt                                      |

Hesap silindiğinde profil anonimleştirilir; profil fotoğrafı, oturumlar, arkadaşlıklar, kalpler ve özel notlar, engeller, push abonelikleri ve 2FA verileri kaldırılır. Kullanıcı “Verilerimi indir” ile JSON kopyası alabilir (GDPR m.15/m.20).

Kalp ve kart notları karşılıklı beğeni olana kadar diğer kullanıcıya kapalıdır. Geri çekme ve olumlu rahatsızlık yanıtı gönderenin notunu, engel ise iki yönü de siler. İlgili görüşme silinirse ona bağlı kalp de silinir. Mali kayıtlara bağlı görüşmelerin saklanması halinde kalpler için ayrı süre ve özel nitelikli veriler için hukuki dayanak yayından önce değerlendirilmelidir.

Gizlilik politikasında açık kalan yerler: `[HUKUKÇU ONAYI BEKLENİYOR]` (mali kayıtların dayanağı ve kesin süresi), `[YEDEK SAKLAMA SÜRESİ]`.

**Sorular**

1. 180/365/730/90 gün süreleri amaçla orantılı mı? Güvenlik ve hak talepleri için rapor ve görüşme kayıtlarında farklı bir süre önerir misiniz?
2. Mali kayıtlar için AO §147 / HGB §257 kapsamında 6 ve 10 yıllık süreler hangi kayıtlara uygulanmalı? Harcanan krediye bağlı görüşme metadatasının (karşı taraf kimliği dahil) bu süre boyunca tutulması gerekli mi, yoksa anonimleştirilmeli mi?
3. Silinen hesabın e-posta adresi anonimleştiriliyor; kötüye kullanım önleme amacıyla e-posta özetinin tutulması gerekli mi, izinli mi?
4. Veri dışa aktarma formatı (JSON; karşı tarafın yalnız görünen adı, kimliği/e-postası yok) m.15/m.20 için yeterli mi?

## 2. Cayma hakkı onayı ve sipariş teyidi

Ödeme sayfasında işaretlenmemiş gelen ayrı kutu. Kutu işaretlenmeden ödeme düğmesi pasiftir; sunucu da onay olmadan ödeme başlatmaz. Kaynak: `apps/web/src/pages/Wallet.tsx`.

> Dijital içeriğin 14 günlük cayma süresi dolmadan hemen sağlanmasını açıkça talep ediyorum. İçerik sağlandığında cayma hakkımın sona ereceğini biliyorum.

(Kredi paketleri, dijital içerik.) Gold Plus sürekli hizmet olduğundan ayrı metin kullanır; bu onay cayma hakkını sona erdirmez:

> Hizmetin 14 günlük cayma süresi dolmadan başlamasını açıkça talep ediyorum. Cayma hakkımın süreceğini, süresi içinde cayarsam o ana kadar sağlanan hizmet için orantılı bedel ödeyebileceğimi biliyorum.

Siparişe onay zamanı ve metin sürümü yazılır (`orders.withdrawal_consent_at`, `orders.withdrawal_consent_version`). Ödeme sunucuda doğrulandıktan sonra teyit e-postası gönderilir (`apps/api/src/billing.ts`, `queueOrderConfirmation`):

> Siparişin alındı.
>
> Sipariş numarası: … / Ürün: … / Tutar: … (Gold için “/ ay (deneme süresi varsa bitiminde tahsil edilir)”) / Krediler: …
>
> Dijital içeriğin cayma süresi dolmadan hemen sağlanmasını açıkça talep ettin ve bu durumda 14 günlük cayma hakkının sona ereceğini onayladın (zaman damgası, metin sürümü).
>
> Ödeme, cayma ve iade koşulları Vateapp uygulamasındaki Hukuki Merkez’de yer alır: (adres)

Ürünler: kredi paketleri (tek seferlik; 1 kredi = ortak görüşmeye 60 sn) ve Gold Plus (7 gün ücretsiz deneme, sonra aylık 14,00 €, otomatik yenileme, her ücretli dönemde 10 kredi, yenilemeden ~48 saat önce hatırlatma e-postası).

**Sorular**

1. Kutu metni BGB §356(5) (dijital içerik) için yeterli mi? Gold Plus için kullanılan ayrı hizmet metni BGB §356(4) / §357a kapsamında yeterli mi; ayda verilen krediler Gold’u karma sözleşme yapar mı?
2. Kredilerin hesaba eklenmesi “dijital içeriğin sağlanması” sayılır mı? Hiç harcanmamış kredilerde cayma hakkı devam eder mi?
3. 7 günlük ücretsiz deneme ile 14 günlük cayma süresi nasıl ilişkilenir? İlk ücretli yenileme sonrası yeni bir cayma süresi doğar mı?
4. Teyit e-postası “kalıcı veri taşıyıcı” (BGB §312f) şartını karşılıyor mu? Sözleşme koşulları ve cayma bilgilendirmesinin tam metni e-postaya veya PDF ekine konmalı mı?
5. Almanca metin zorunlu mu? Türkçe arayüzle Alman tüketicisine satışta hangi dilde bilgilendirme ve onay gerekir?
6. Ödeme düğmesi metni “zahlungspflichtig bestellen” şartını (BGB §312j(3)) karşılamalı. Şu an Stripe sayfasındaki düğme ve uygulamadaki “Ödemeye geç” / “7 gün ücretsiz dene” metinleri yeterli mi?

## 3. Hesap askıya alma bildirimi

Yönetici gerekçe yazmadan askıya alamaz. Kullanıcıya e-posta gider (`apps/api/src/controllers.ts`):

> Hesabın topluluk kurallarına aykırılık nedeniyle askıya alındı.
>
> Karar: Hesabın, inceleme tamamlanana veya itirazın kabul edilene kadar askıda. Bu sürede giriş yapamaz, eşleşemez ve arama yapamazsın.
> Gerekçe ve dayandığı olgular: (yöneticinin yazdığı metin)
> Dayanak: Vateapp Kullanım Koşulları ve Topluluk Kuralları.
> Karar yöntemi: Bildirimler ve hesap kayıtları yetkili bir kişi tarafından incelendi; karar otomatik verilmedi.
> Karar tarihi: (tarih)
>
> İtiraz: Bu karara itiraz etmek için (LEGAL_CONTACT_EMAIL) adresine hesabının e-posta adresinden yazabilirsin. İtirazın, kararı vermeyen bir yetkili tarafından incelenir. Mahkemeye başvurma hakkın saklıdır.

Topluluk kurallarında itiraz süresi en az 6 ay olarak yazıldı (DSA m.20).

**Sorular**

1. Bu bildirim DSA m.17 (gerekçe bildirimi) öğelerini karşılıyor mu? İhlal edilen kuralın madde numarasıyla belirtilmesi gerekir mi?
2. DSA m.20 iç şikâyet sistemi için e-posta yeterli mi, yoksa uygulama içi itiraz formu gerekir mi? Hizmet küçük/mikro işletme istisnasına girer mi (m.19)?
3. Yazılan 6 aylık itiraz süresi yeterli mi?
4. Bildirimi yapan kullanıcıya karar hakkında bilgi verilmesi gerekir mi (m.16(5))?

## 4. Diğer açık yer tutucular

Uygulama metinlerinde hâlâ köşeli parantezli alanlar var; ortam değişkenleri veya hukukçu kararıyla doldurulmalı:

- İşletme kimliği: `LEGAL_OPERATOR_NAME`, `LEGAL_OPERATOR_ADDRESS`, `LEGAL_CONTACT_EMAIL`, `LEGAL_DPO_EMAIL`, `LEGAL_MANAGING_DIRECTOR`, `LEGAL_REGISTER`, `LEGAL_VAT_ID`; Impressum’da `[TELEFON]`, `[MAKAM]`.
- Krediler süresiz olarak yazıldı (uygulamadaki mevcut davranış); işletme bunu onaylamalı.
- Tüketici uyuşmazlık çözümüne katılım (VSBG §36) ve yetkili kurul.
- Tacirler için yetkili mahkeme `[ŞEHİR/ALMANYA]`.
- Güvenlik bildirimi yanıt süreleri `[SÜRE]`.
- Davet ödülü: davet eden ve davetli, davetlinin başka biriyle en az 1 dakikalık ilk görüşmesinden sonra `REFERRAL_CREDITS` (varsayılan 3) ücretsiz kredi alır; 30 günde en fazla `REFERRAL_MONTHLY_CAP` ödül. Promosyon koşullarının Koşullar’a eklenmesi, ücretsiz kredinin iade/cayma ve vergi açısından ücretli krediden ayrılması gerekip gerekmediği sorulmalı. Davet ilişkisi gizlilik metnine eklendi; hesap silinince bu ilişki silinir.

## 5. Fesih ve cayma düğmeleri

Her sayfanın altında (girişsiz) ve uygulama menüsünde sürekli görünür: `/cancel` ve `/withdraw`. Kaynak: `apps/web/src/pages/Public.tsx` (`ContractForm`), `apps/api/src/contracts.ts`.

| Dil     | Fesih bağlantısı / onay düğmesi            | Cayma bağlantısı / onay düğmesi          |
| ------- | ------------------------------------------ | ---------------------------------------- |
| Türkçe  | Sözleşmeleri buradan feshet / Şimdi feshet | Sözleşmeden cay / Caymayı onayla         |
| Almanca | Verträge hier kündigen / Jetzt kündigen    | Vertrag widerrufen / Widerruf bestätigen |

Bildirim kaydedilir; içeriği, tarih ve saatiyle e-posta kuyruğuna hemen yazılır, ekranda da indirilebilir. **Bildirim aboneliği otomatik sonlandırmaz**: girişsiz formda kimlik doğrulanamadığı için yetkili Yönetim > Fesih ve cayma bölümünden Stripe’ta işlemi yapıp kapatır. İşletme bu kutuyu her gün izlemeli ve feshin etkili olduğu tarihten sonra tahsilat yapılmamalıdır.

**Sorular**

1. Türkçe etiketler BGB §312k ve §356a için yeterli mi, yoksa Almanca ibare her dilde gösterilmeli mi?
2. Mevcut Gold Plus deneme süresinde verilen fesih/cayma için ek bir teyit metni gerekir mi?
3. Barrierefreiheitsstärkungsgesetz (BFSG): işletme mikro işletme istisnasına girer mi, yoksa erişilebilirlik beyanı yayımlanmalı mı?
4. Kayıt kutusu artık koşulların **kabulünü** ve gizlilik metninin **okunduğunu** ayrı ifade eder; kabul edilen sürüm `users.terms_version` alanına yazılır. Eski hesaplarda alan boştur; onlardan yeniden kabul alınmalı mı?
5. Kredi paketleri TRY, Gold Plus EUR fiyatlı. Hedef pazar için tek para birimi ve KDV gösterimi (PAngV) nasıl olmalı?

## Hukukçuya iletilecekler

1. Bu belge.
2. `GET /api/config` yanıtındaki tam metinler (gizlilik, koşullar, topluluk, çerez, ödeme, Impressum, güvenlik) veya uygulamanın Hukuki Merkez ekran görüntüleri.
3. Ödeme akışının ekran görüntüleri (kutu işaretli/işaretsiz, Stripe sayfası) ve örnek teyit e-postası (yerel Mailpit’ten).
4. Alt işleyenler listesi: barındırma, Stripe, LiveKit, SMTP sağlayıcısı (seçildikten sonra).
