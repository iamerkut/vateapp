export const LEGAL_VERSION = '2027-01-02-draft.11';

type LegalIdentity = {
  GOLD_TRIAL_DAYS?: number;
  GOLD_MONTHLY_CREDITS?: number;
  STRIPE_GOLD_AMOUNT_MINOR?: number;
  STRIPE_GOLD_CURRENCY?: string;
  RETENTION_CALL_DAYS?: number;
  RETENTION_REPORT_DAYS?: number;
  RETENTION_AUDIT_DAYS?: number;
  RETENTION_PROVIDER_EVENT_DAYS?: number;
  LEGAL_OPERATOR_NAME: string;
  LEGAL_OPERATOR_ADDRESS: string;
  LEGAL_CONTACT_EMAIL: string;
  LEGAL_DPO_EMAIL: string;
  LEGAL_MANAGING_DIRECTOR: string;
  LEGAL_REGISTER: string;
  LEGAL_VAT_ID: string;
  LEGAL_APPROVED_VERSION: string;
};

const value = (current: string, placeholder: string) => current || `[${placeholder}]`;

export function legalTexts(identity: LegalIdentity) {
  const operator = value(identity.LEGAL_OPERATOR_NAME, 'İŞLETME UNVANI');
  const address = value(identity.LEGAL_OPERATOR_ADDRESS, 'AÇIK POSTA ADRESİ');
  const contact = value(identity.LEGAL_CONTACT_EMAIL, 'GİZLİLİK VE DESTEK E-POSTASI');
  const dpo = value(identity.LEGAL_DPO_EMAIL, 'VERİ KORUMA GÖREVLİSİ E-POSTASI / UYGULANMIYOR');
  const director = value(identity.LEGAL_MANAGING_DIRECTOR, 'YETKİLİ TEMSİLCİ');
  const register = value(identity.LEGAL_REGISTER, 'TİCARET SİCİLİ VE NUMARASI');
  const vat = value(identity.LEGAL_VAT_ID, 'KDV NUMARASI / UYGULANMIYOR');
  const trialDays = identity.GOLD_TRIAL_DAYS ?? 7;
  const goldCredits = identity.GOLD_MONTHLY_CREDITS ?? 10;
  const goldPrice = new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: (identity.STRIPE_GOLD_CURRENCY || 'eur').toUpperCase(),
  }).format((identity.STRIPE_GOLD_AMOUNT_MINOR ?? 1400) / 100);
  const draft =
    [
      identity.LEGAL_OPERATOR_NAME,
      identity.LEGAL_OPERATOR_ADDRESS,
      identity.LEGAL_CONTACT_EMAIL,
      identity.LEGAL_MANAGING_DIRECTOR,
      identity.LEGAL_REGISTER,
    ].some((item) => !item) || identity.LEGAL_APPROVED_VERSION !== LEGAL_VERSION;

  const notice = `HUKUKİ İNCELEME BEKLEYEN TASLAK
Sürüm: ${LEGAL_VERSION}
Son güncelleme: 25 Aralık 2026

Bu metin AB/AEA ve Almanya için genel bir taslaktır; hukuk danışmanlığı değildir. Köşeli parantezli alanlar doldurulmadan ve yerel hukukçu onayı alınmadan canlı hizmette kullanılmamalıdır.`;

  const controller = `Hizmet sağlayıcı ve veri sorumlusu:
${operator}
${address}
Yetkili temsilci: ${director}
İletişim: ${contact}
Veri koruma görevlisi: ${dpo}`;

  return {
    legalDraft: draft,
    legalVersion: LEGAL_VERSION,
    privacy: `${notice}

GİZLİLİK VE VERİ KORUMA POLİTİKASI

1. Veri sorumlusu
${controller}

2. Kapsam ve ilkeler
Bu politika Vateapp web uygulamasını, hesap işlemlerini, rastgele eşleşmeyi, arkadaş aramalarını, sesli görüşme altyapısını, kredi/Gold işlemlerini, destek ve güvenlik süreçlerini kapsar. Veriler hukuka uygunluk, amaçla sınırlılık, veri minimizasyonu, doğruluk, saklama sınırlaması, bütünlük ve gizlilik ilkeleriyle işlenir.

3. İşlediğimiz veri kategorileri
• Hesap verileri: e-posta, parola özeti, doğrulama ve oturum kayıtları, 18+ beyanı ve kontrol zamanı (kayıtta girilen doğum tarihinin gün ve ayı yalnız yaşı hesaplamak için kullanılır, saklanmaz; 18 yaş altı denemede e-posta adresinin özeti 30 gün tutulur), koşul kabul zamanı.
• Profil ve tercih verileri: görünen ad, ülke/şehir, dil, cinsiyet beyanı, biyografi, isteğe bağlı profil fotoğrafı, görünürlük, eşleşme ve bildirim tercihleri. Fotoğrafın arkadaşlarına, karşılıklı beğenide ve kapatmadıysan sen hazırken Swipe kartında diğer kullanıcılara gösterilir; bu görünürlüğü profilinden istediğin an değiştirebilirsin. Fotoğrafın rastgele eşleşmede gösterilmez; yetkili yöneticiler güvenlik incelemesi için görebilir ve kaldırabilir. Swipe ekranını açtığında veya eşleşme ararken, tercihleri uyan ve o an hazır olan kullanıcılar kartında görünen adını, dilini, değerlendirme ortalamanı, Gold durumunu ve izin verdiysen bölgeni ve “Hakkında” yazını görür; ekrandan çıkınca kartın kısa süre içinde kalkar.
• Doğum yılı (isteğe bağlı): kayıtta bu bilgilendirmeyle girdiğin veya sonradan eklediğin doğum yılın saklanır. Diğer kullanıcılara yıl değil, yıldan hesaplanan yaklaşık yaşın Swipe kartında, arama davetinde ve görüşmede gösterilir; yaş aralığı seçenlerle eşleşme için kullanılır. Profilinden istediğin an kaldırabilirsin.
• Yaklaşık konum (isteğe bağlı): yalnız konumunu paylaşırsan cihazının konumu yaklaşık 1 km’ye yuvarlanarak saklanır ve yalnız mesafe tercihine göre eşleşme için kullanılır. Yalnız son konum tutulur, konum geçmişi oluşturulmaz. Paylaşım açıkken, izin verdiysen, eşleşme veya Swipe ekranını açtığında yenilenir. Diğer kullanıcılara konumun ya da aranızdaki mesafe gösterilmez; mesafe sınırı koyan biriyle eşleşmen o sınırın içinde olduğunu belli eder.
• Sosyal veriler: arkadaşlıklar, istekler, engeller, doğrudan arama davetleri, tepkiler, gönderilen kalpler ve isteğe bağlı özel kart notları. Kalbin ve notun diğer kişiye yalnızca karşılıklı beğenide gösterilir. “Hakkında” yazın yalnız profilindeki “Hakkında yazımı göster” ayarı açıksa, Swipe kartında, arama davetinde ve görüşme sırasında diğer kişiye gösterilir; ayarı istediğin an kapatabilirsin. Hakkında bildirim yapılırsa yetkili yöneticiler gösterdiğin yazıyı inceleyebilir. Kalp gönderirken kopyaladığın not ayrı kaydedilir. Notlara hassas bilgi ekleme.
• Görüşme metadatası: katılımcılar, başlangıç/bitiş zamanı, süre, uzatma ve teknik durum. Vateapp uygulama katmanı ses kaydı yapmaz ve konuşma içeriğini saklamaz. Gerçek medya sağlayıcısının geçici teknik işlemleri kendi sözleşmesine tabidir.
• Finansal veriler: kredi bakiyesi, değiştirilemez cüzdan defteri, sipariş/abonelik kimlikleri, tutar, para birimi, iade veya itiraz durumu. Tam kart bilgileri Vateapp sunucusunda tutulmaz; ödeme sağlayıcısı işler.
• Güvenlik ve moderasyon verileri: raporlar, engelleme, hesap kısıtları, yönetici denetim kayıtları, IP tabanlı hız sınırı ve hata kayıtları.
• Cihaz verileri: Web Push uç noktası ve şifreleme anahtarları, tarayıcı/bağlantı için gerekli teknik bilgiler.
• İletişim verileri: doğrulama, parola sıfırlama ve destek yazışmaları.
• Fesih ve cayma bildirimleri: ad, e-posta, sözleşme veya sipariş bilgisi, varsa neden ve istenen tarih, alınma zamanı. Bu formlar hesap olmadan da kullanılabilir.
• Davet ilişkisi: seni kimin davet ettiği ve ödül durumu. Hesap silinince kaldırılır.

Ses, cinsiyet veya başka bir veri kimlik doğrulama amacıyla biyometrik şablona dönüştürülmez. Bu davranış değişirse önceden ayrı hukuki değerlendirme ve açık bilgilendirme yapılmalıdır.

4. Amaçlar ve hukuki dayanaklar
• Hesap, eşleşme, görüşme, arkadaşlık, kredi ve Gold hizmetlerini sunmak: GDPR m.6(1)(b), sözleşmenin kurulması/ifası.
• Vergi, muhasebe, tüketici ve kolluk yükümlülükleri: GDPR m.6(1)(c), hukuki yükümlülük.
• Dolandırıcılık, kötüye kullanım, güvenlik, hata giderme, hak talepleri ve hizmetin savunulması: GDPR m.6(1)(f), meşru menfaat. Bu işlemlerde kullanıcı haklarıyla dengeleme yapılır.
• Yaklaşık konumu mesafeye göre eşleşmede kullanmak: GDPR m.6(1)(a), açık izin. İzni Eşleşme tercihlerinden “Konumumu kaldır” ile geri alabilirsin.
• İsteğe bağlı Web Push (arama, arkadaşlık isteği ve ayrıca açarsan günlük Vate Saati hatırlatması) ve zorunlu olmayan teknolojiler: gerektiğinde GDPR m.6(1)(a) ve TDDDG/ePrivacy kapsamında izin. İzin her zaman geri alınabilir.
• Özel nitelikli veri işlemeyi gerektiren yeni özellikler: yalnız uygun GDPR m.9 şartı sağlandığında.

Hizmet için zorunlu veriler verilmezse hesap veya ilgili özellik sunulamayabilir. Profil biyografisi, profil fotoğrafı, bölge görünürlüğü, doğum yılı, konum paylaşımı ve push aboneliği isteğe bağlıdır.

5. Verilerin kaynağı
Veriler doğrudan kullanıcıdan, uygulama kullanımı sırasında sunucu olaylarından ve doğrulanmış ödeme/medya/e-posta sağlayıcı olaylarından alınır. Başka kullanıcılar rapor veya arkadaşlık işlemleri sırasında kullanıcı kimliğini ilişkilendirebilir.

6. Alıcılar ve işleyenler
İhtiyaç ölçüsünde barındırma, PostgreSQL/Redis altyapısı, LiveKit Cloud, Stripe, SMTP/e-posta ve Web Push dağıtım hizmetleri kullanılabilir. Kesin sağlayıcı listesi, veri işleme sözleşmeleri (GDPR m.28), alt işleyenler ve barındırma bölgeleri canlıya çıkmadan önce ${contact} adresinde yayımlanmalıdır. Yetkili makamlarla paylaşım yalnız hukuki zorunluluk veya geçerli talep varsa yapılır. Kişisel veriler reklam amacıyla satılmaz.

7. AB/AEA dışına aktarım
Sağlayıcı veya alt işleyen AB/AEA dışında veri işlerse yeterlilik kararı, Standart Sözleşme Maddeleri, aktarım etki değerlendirmesi ve gerekli ek önlemler kullanılmalıdır. Canlı sağlayıcıların ülke ve aktarım mekanizmaları işletme tarafından doldurulmadan üretime geçilmemelidir.

8. Saklama ve silme
• Oturumlar en fazla 14 gün; doğrulama/sıfırlama belirteçleri 30 dakika geçerlidir.
• Başarıyla gönderilen e-posta kuyruğu satırları silinir.
• Profil hesabın ömrü boyunca tutulur; fotoğrafını istediğin zaman kaldırabilirsin. Hesap silindiğinde profil anonimleştirilir, fotoğraf silinir, oturumlar, arkadaşlıklar, engeller ve push abonelikleri kaldırılır.
• Yaklaşık konumun, sen kaldırana veya hesabını silene kadar tutulur.
• Kalbini geri çektiğinde notun silinir ve karşılıklı kartlar kapanır. Rahatsızlık bildiren güvenlik yanıtın o kişiye gönderdiğin kalbi kaldırır. Engelleme veya hesap silme iki yöndeki kalpleri ve notları siler. Kalp, bağlı olduğu görüşme kaydı silinirse de silinir. Daha önce görülmüş bir notun kopyalarını geri alamayız.
• Otomatik silme işi saatlik çalışır. Uygulanan süreler:
  – Kredi hareketi veya rapor bağlantısı olmayan sona ermiş görüşme metadatası ve puanları: ${identity.RETENTION_CALL_DAYS ?? 180} gün.
  – Çözülmüş raporlar ve kapatılmış destek talepleri: ${identity.RETENTION_REPORT_DAYS ?? 365} gün. Açık raporlar ve talepler inceleme bitene kadar tutulur.
  – Sonuçlanan fesih ve cayma bildirimleri: ispat amacıyla 3 yıl 6 ay.
  – Yönetici denetim kayıtları: ${identity.RETENTION_AUDIT_DAYS ?? 730} gün.
  – Ödeme sağlayıcısı olay kayıtları (tekrar koruması): ${identity.RETENTION_PROVIDER_EVENT_DAYS ?? 90} gün.
  – Görüşme işlem anahtarları 7 gün; yanıtlanmış arama davetleri 30 gün; teslim edilemeyen e-postalar son denemeden 7 gün sonra.
• Sipariş, abonelik ve cüzdan defteri kayıtları ile bunlara bağlı görüşme kayıtları mali kayıt olarak otomatik silinmez; uygulanabilir Alman vergi/ticaret hukukunun zorunlu süresi (genellikle 6–10 yıl) boyunca tutulur. Hukuki dayanak ve kesin süreler: [HUKUKÇU ONAYI BEKLENİYOR].
• Profilindeki “Verilerimi indir” ile hesabına ait verilerin makine tarafından okunabilir (JSON) kopyasını alabilirsin.

Yedeklerdeki silinen veriler tanımlı yedek döngüsü sonunda yok edilmelidir: [YEDEK SAKLAMA SÜRESİ].

9. Otomatik kararlar ve eşleşme
Eşleşme; dil, ülke, cinsiyet tercihi, seçtiysen mesafe sınırı, engeller, hesap uygunluğu ve kuyruk durumuna göre uygun havuzdan rastgele seçim yapar. Swipe ekranında aynı ölçütlere uyan ve o an hazır olan kişiler listelenir; kimi arayacağına ve gelen aramayı kabul edip etmeyeceğine kullanıcı karar verir. Reddedilen bir kişi aynı kullanıcıyı 24 saat boyunca bu ekrandan yeniden arayamaz; geçilen kartlar sunucuya kaydedilmez. Cinsiyet filtresi yalnız aktif Gold hakkıyla uygulanır. Bu süreç GDPR m.22 anlamında hukuki veya benzer ölçüde önemli etki doğuran bir profil oluşturma amacı taşımaz. Böyle bir etki ortaya çıkarsa insan müdahalesi ve itiraz hakkı ayrıca sağlanmalıdır.

10. Haklarınız
Koşulları varsa erişim (m.15), düzeltme (m.16), silme (m.17), işlemeyi kısıtlama (m.18), veri taşınabilirliği (m.20), itiraz (m.21), rızayı geleceğe etkili geri çekme ve otomatik kararlara ilişkin haklarınızı kullanabilirsiniz. Talebi ${contact} adresine gönderin. Kimliği doğrulamak için orantılı bilgi istenebilir. Kural olarak bir ay içinde yanıt verilir; karmaşık taleplerde mevzuattaki uzatma ve bilgilendirme uygulanır.

Silme hakkı; mali kayıt, güvenlik, ifade özgürlüğü, hak talepleri veya başka bir hukuki yükümlülük nedeniyle sınırlanabilir. Bu durumda gerekçe ve kalan saklama süresi açıklanır.

11. Şikâyet
Önce ${contact} ile iletişime geçebilirsiniz. Ayrıca ikametinizin, iş yerinizin veya iddia edilen ihlalin bulunduğu AB/AEA ülkesindeki denetim makamına şikâyet hakkınız vardır. Almanya’da yetkili makam, veri sorumlusunun bulunduğu eyaletin veri koruma makamıdır.

12. Güvenlik
Parolalar tek yönlü güçlü özetle saklanır; oturum çerezi HttpOnly/SameSite ve üretimde Secure kullanır. Yazma isteklerinde kaynak kontrolü, hız sınırı, rol denetimi, imzalı webhook, işlem/katılımcı kontrolleri, denetim kayıtları ve erişim sınırlaması uygulanır. İnternet iletiminde mutlak güvenlik garanti edilemez. İhlaller GDPR m.33–34 uyarınca değerlendirilir ve gerekiyorsa makama/kullanıcılara bildirilir.

13. Çocuklar
Hizmet yalnız 18 yaş ve üzeri kişiler içindir. Kayıtta doğum tarihi istenir; bu bir beyandır, kimlik belgesiyle doğrulama yapılmaz. Görüşmede “Reşit olmayan kullanıcı” bildirimi öncelikli incelenir. Reşit olmayan bir kişiye ait veri işlendiğini düşünüyorsanız ${contact} adresine bildirin.

14. Değişiklikler
Önemli değişiklikler uygulamada veya uygun iletişim kanalıyla duyurulur. Yeni amaç veya hukuki dayanak gerekiyorsa yürürlüğe girmeden önce gerekli bilgi ve izin süreci uygulanır.`,

    terms: `${notice}

KULLANIM KOŞULLARI

1. Sağlayıcı
${controller}

2. Uygunluk ve sözleşme
Hizmet yalnız 18 yaşını doldurmuş, hukuken sözleşme yapabilen kişiler içindir. Kayıt sırasında doğru bilgi vermeli, hesabınızı paylaşmamalı ve giriş bilgilerinizi korumalısınız. Koşulları kabul etmeniz ile ${operator} arasında kullanım sözleşmesi kurulur.

3. Hizmet
Vateapp rastgele eşleşme, Swipe ekranı veya arkadaş davetiyle sesli görüşme, arkadaşlık, kredi ve Gold özellikleri sağlar. Rastgele eşleşme belirli bir kişiyi, sonucu veya kesintisiz erişimi garanti etmez. Görüşme sayacı iki tarafın medya yayını sunucuda doğrulandıktan sonra 120 saniye ile başlar. Bir kredi ortak görüşmeye 60 saniye ekler ve yalnız uzatan kullanıcının bakiyesinden düşer. Aktif Gold süresince uzatma ücretsiz olabilir.

4. Kullanıcı yükümlülükleri
Yasalara, bu koşullara ve Topluluk ve Güvenlik Kurallarına uymalısınız. Taciz, tehdit, nefret söylemi, cinsel istismar, reşit olmayanlarla ilgili uygunsuz davranış, dolandırıcılık, spam, izinsiz kayıt/yayın, kimliğe bürünme, zararlı yazılım ve başkalarının haklarını ihlal yasaktır.

5. İçerik ve ses
Sesli görüşmeler kullanıcılar arasında canlı iletilir; uygulama katmanı kayıt yapmaz. Karşı tarafın açık ve hukuken geçerli izni olmadan görüşmeyi kaydetmek, paylaşmak veya üçüncü kişilere dinletmek yasaktır. Profil içeriğiniz için gerekli haklara sahip olmalı; hizmetin çalışması için sınırlı, dünya çapında, devredilemez olmayan teknik kullanım lisansı vermelisiniz. Hesap silindiğinde profil anonimleştirilir; hukuken tutulması gereken kayıtlar saklanabilir.

6. Moderasyon
Kullanıcılar görüşmeyi bitirebilir, engelleyebilir ve raporlayabilir. ${operator}; güvenlik, hukuk veya koşul ihlali halinde içeriği inceleyebilir, eşleşmeyi kısıtlayabilir, hesabı askıya alabilir veya kapatabilir. Acil tehlikede uygulamaya değil yerel acil yardım birimlerine başvurun. Yaptırım itirazları: ${contact}.

7. Ücretli özellikler
Fiyat, para birimi, kredi miktarı ve yenileme bilgisi satın alma öncesi gösterilir. Ödeme yalnız doğrulanmış sağlayıcı bildirimiyle teslim edilir; dönüş sayfası tek başına hak kazandırmaz. Gold otomatik yenilenen abonelik olabilir. Ayrıntılar Ödeme, Abonelik, Cayma ve İade Politikasındadır.

8. Fikri mülkiyet
Vateapp yazılımı, marka, tasarım ve işletme içeriği ${operator} veya lisans verenlerine aittir. Tersine mühendislik, yetkisiz kopyalama, otomatik veri çekme, güvenlik önlemlerini aşma veya ticari yeniden kullanım yasaktır; emredici kanuni istisnalar saklıdır.

9. Erişilebilirlik ve değişiklik
Hizmet bakım, güvenlik veya mevzuat nedeniyle değişebilir. Kullanıcı aleyhine önemli sözleşme değişiklikleri makul süre önce bildirilir. Ücretli hizmetin temel özelliklerini etkileyen değişikliklerde zorunlu tüketici hakları korunur.

10. Kullanılabilirlik ve sorumluluk
Makul teknik özen gösterilir; kesintisiz veya hatasız hizmet garanti edilmez. Kasıt, ağır ihmal, yaşam/beden/sağlık zararı, ürün sorumluluğu ve zorunlu tüketici haklarında sorumluluk sınırlandırılmaz. Hafif ihmalde, temel sözleşme yükümlülüğünün ihlalinden doğan öngörülebilir tipik zararlarla sınırlama ancak hukuken izin verildiği ölçüde uygulanır.

11. Fesih ve hesap silme
Hesabınızı uygulamadan silebilirsiniz. Aktif aboneliğin ayrıca ödeme portalından yönetilmesi gerekebilir; hesap silme sunucuda bilinen aboneliği iptal eder. Ücretli sözleşmeler, giriş yapmadan sayfa altındaki “Sözleşmeleri buradan feshet” bağlantısıyla da feshedilebilir. Ciddi ihlalde ön bildirim olmadan askıya alma mümkün olabilir. Zorunlu saklama yükümlülükleri devam eder.

12. Uygulanacak hukuk ve uyuşmazlık
Alman hukuku, tüketicinin mutat ikamet ülkesindeki emredici korumaları kaldırmamak kaydıyla uygulanır. Tüketiciyseniz zorunlu yetkili mahkemeler saklıdır. Tacirler için yetkili mahkeme: [ŞEHİR/ALMANYA]. Tüketici uyuşmazlık çözümüne katılım durumu Yasal Bildirim sayfasında açıklanmalıdır.

13. Bölünebilirlik ve iletişim
Bir hükmün geçersizliği diğer hükümleri etkilemez; zorunlu tüketici hukuku önceliklidir. Sorular: ${contact}.`,

    community: `${notice}

TOPLULUK VE GÜVENLİK KURALLARI

1. Temel ilke
Vateapp yetişkinlerin karşılıklı saygıyla konuştuğu bir hizmettir. Rıza, güvenlik ve kişisel sınırlar her görüşmede esastır.

2. Kesinlikle yasak davranışlar
• Tehdit, şiddet teşviki, takip, şantaj veya korkutma.
• Irk, etnik köken, din, engellilik, cinsiyet, cinsel yönelim veya başka korunan özelliğe yönelik nefret ve aşağılama.
• İstenmeyen cinsel içerik, cinsel taciz, çıplaklık baskısı veya rıza dışı davranış.
• Reşit olmayan kişilerle ilgili cinsel içerik, temas veya yaş konusunda yanıltma.
• Dolandırıcılık, para isteme, yatırım/kripto vaadi, kimlik avı, spam veya ticari reklam.
• Başka kişinin kimliğine bürünme ya da özel bilgisini izinsiz açıklama.
• Görüşmeyi karşı tarafın açık izni olmadan kaydetme, yayımlama veya üçüncü kişilere dinletme.
• Zararlı bağlantı, kötü amaçlı yazılım, otomasyon veya güvenlik açığı istismarı.

3. Güvenlik araçları
Görüşmeyi istediğiniz an bitirebilir, kullanıcıyı engelleyebilir ve raporlayabilirsiniz. Engelleme yeniden eşleşmeyi önler, arkadaşlığı kaldırır ve ortak aktif görüşmeyi sonlandırır. Acil tehlikede yerel acil yardım hattını veya kolluğu arayın; Vateapp acil yardım hizmeti değildir.

4. İnceleme ve yaptırım
Raporlar yalnız yetkili kişilerce amaçla sınırlı incelenmelidir. Uyarı, özellik kısıtı, geçici askıya alma veya kalıcı kapatma uygulanabilir. Kararda ihlalin ağırlığı, tekrar, güvenlik riski ve bağlam değerlendirilir. Ciddi veya hukuken zorunlu durumlarda yetkili makamlarla işbirliği yapılabilir.

5. İtiraz
Hesap yaptırımına ilişkin itirazınızı karar bildirimi sonrası en az 6 ay içinde ${contact} adresine iletebilirsiniz. İtiraz mümkünse ilk kararı vermeyen yetkili tarafından incelenir. DSA kapsamındaki ek hak ve şeffaflık yükümlülükleri işletmenin hizmet niteliği/büyüklüğüne göre ayrıca değerlendirilmelidir.`,

    cookies: `${notice}

ÇEREZ VE YEREL DEPOLAMA POLİTİKASI

1. Kullanılan teknoloji
Vateapp, oturumu sürdürmek için “anrufix_session” adlı zorunlu çerez kullanır. Çerez rastgele oturum belirteci taşır; HttpOnly, SameSite=Lax, Path=/ özelliklidir, üretimde Secure olmalıdır ve en fazla 14 gün geçerlidir. Sunucuda yalnız belirtecin özeti saklanır.

2. Amaç ve dayanak
Bu çerez giriş yapma, hesap güvenliği ve istek yetkilendirmesi için zorunludur. TDDDG §25(2) ve GDPR m.6(1)(b)/(f) kapsamında, açıkça istenen hizmetin sunulması ve güvenliği için kullanılır; ayrı izin gerektirmeyen zorunlu kategori olarak değerlendirilir.

3. Kullanılmayan teknolojiler
Mevcut sürüm reklam, davranışsal izleme veya analiz çerezi kullanmaz; kredi/Gold otoritesini localStorage’da tutmaz. Tarayıcında yalnızca seçtiğin dil (“anrufix.locale”) ve davet bağlantısıyla geldiysen oturum boyunca davet kodu (“anrufix.ref”) saklanır. Stripe veya başka harici sayfaya geçildiğinde sağlayıcının kendi çerez politikası uygulanabilir.

4. Gelecekteki değişiklikler
Analitik, reklam veya zorunlu olmayan SDK eklenirse çalıştırılmadan önce ayrıntılı tercih paneli ve gerektiğinde izin sunulmalıdır. Önceden işaretli kutu veya “kullanmaya devam ederek kabul” yöntemi kullanılmamalıdır.

5. Yönetim
Zorunlu çerezi tarayıcıdan silerseniz oturum kapanır. Web Push izni uygulama tercihlerinden ve tarayıcı site ayarlarından geri alınabilir. Sorular: ${contact}.`,

    payments: `${notice}

ÖDEME, ABONELİK, CAYMA VE İADE POLİTİKASI

1. Satıcı
${controller}

2. Fiyat ve ödeme
Geçerli toplam fiyat, para birimi, vergi bilgisi, kredi miktarı veya Gold yenileme dönemi ödeme öncesi gösterilmelidir. Kart verilerini ödeme sağlayıcısı işler. Haklar yalnız imzalı ve doğrulanmış ödeme olayı sonrasında tanımlanır.

3. Krediler
Bir kredi, aktif ortak görüşmeye tam 60 saniye ekler ve yalnız talep eden kullanıcının bakiyesinden düşer. Krediler para değildir, başka hesaba aktarılamaz ve nakde çevrilemez. Kredilerin son kullanma tarihi yoktur; hesap açık olduğu sürece kullanılabilir.

4. Gold
Gold Plus ilk kez abone olan hesaplara, ödeme yöntemi kaydedilerek ${trialDays} günlük ücretsiz deneme ile sunulur. Deneme sona ermeden iptal edilmezse abonelik aylık ${goldPrice} karşılığında otomatik yenilenir. İlk ücretli dönem ve her doğrulanmış aylık yenilemede ${goldCredits} kredi eklenir. Deneme bitmeden yaklaşık 48 saat önce e-posta hatırlatması gönderilir. Deneme hakkı hesap başına bir kezdir. Kullanıcı aboneliği ödeme portalından yönetebilir veya giriş yapmadan “Sözleşmeleri buradan feshet” sayfasından feshedebilir; iptal, aksi açıkça belirtilmedikçe mevcut dönemin sonuna kadar erişimi etkilemez.

5. 14 günlük cayma hakkı
AB/AEA tüketicisinin uzaktan sözleşmelerde kural olarak 14 günlük cayma hakkı vardır.

Kredi paketleri (dijital içerik) satın alınmadan önce, işaretlenmemiş hâlde gelen ayrı bir kutuyla şu beyan alınır: “Dijital içeriğin 14 günlük cayma süresi dolmadan hemen sağlanmasını açıkça talep ediyorum. İçerik sağlandığında cayma hakkımın sona ereceğini biliyorum.” Gold Plus (sürekli dijital hizmet) için ayrı bir beyan alınır: “Hizmetin 14 günlük cayma süresi dolmadan başlamasını açıkça talep ediyorum. Cayma hakkımın süreceğini, süresi içinde cayarsam o ana kadar sağlanan hizmet için orantılı bedel ödeyebileceğimi biliyorum.” Bu beyan Gold Plus cayma hakkını sona erdirmez. Kutu işaretlenmeden ödeme başlatılamaz. Onay zamanı ve bu metnin sürümü siparişle birlikte kaydedilir. Ödeme doğrulandıktan sonra sipariş bilgilerini ve bu onayı içeren teyit e-postası gönderilir.

Kredilerin hesaba eklenmesi dijital içeriğin sağlanması sayılır: [HUKUKÇU ONAYI BEKLENİYOR]. Orantılı bedelin hesabı ve ${trialDays} günlük ücretsiz denemenin cayma süresine etkisi: [HUKUKÇU ONAYI BEKLENİYOR]. Harcanmamış kredilerde cayma talebi: [HUKUKÇU ONAYI BEKLENİYOR].

Cayma bildirimi: sayfa altındaki “Sözleşmeden cay” bağlantısı (giriş gerekmez; içerik ve alınma zamanı e-postayla teyit edilir) veya ${contact}. Örnek beyan: “Aşağıdaki sözleşmeden caymak istiyorum: sipariş kimliği, sipariş tarihi, ad, hesap e-postası, tarih.”

6. İadeler ve itirazlar
Zorunlu tüketici hakları saklıdır. Çifte tahsilat, teslim edilmeyen hak veya ayıplı hizmet talepleri incelenir. İade/ödeme itirazı hesabı mali incelemeye alabilir; tüketilmiş kredilerin otomatik telafisi mevcut MVP’de yoktur. Karar, ödeme kaydı ve kullanımla karşılaştırılarak insan tarafından verilmelidir.

7. Hesap silme
Hesap silme kalan krediler için otomatik iade oluşturmaz; zorunlu cayma, ayıp ve diğer tüketici hakları bundan etkilenmez. Aktif abonelik ödeme portalından ayrıca kontrol edilmelidir.

8. Faturalama ve destek
Fatura bilgileri, vergi uygulaması ve satıcı kimliği canlıya çıkmadan tamamlanmalıdır. Ödeme desteği: ${contact}.`,

    imprint: `${notice}

YASAL BİLDİRİM / IMPRESSUM

Alman Dijital Hizmetler Yasası (DDG) §5 ve uygulanabildiği ölçüde MStV §18 uyarınca:

Hizmet sağlayıcı: ${operator}
Adres: ${address}
Temsilci: ${director}
İletişim e-postası: ${contact}
Telefon: [TELEFON]
Ticaret sicili: ${register}
KDV kimlik numarası: ${vat}
İçerikten sorumlu kişi (MStV §18(2), uygulanıyorsa): [AD, SOYAD, ADRES]

Denetleyici/ruhsat makamı (uygulanıyorsa): [MAKAM]
Mesleki düzenleme bilgileri (uygulanıyorsa): [MESLEK, ODA, KURALLAR]

Tüketici uyuşmazlık çözümü:
${operator}, Alman Tüketici Uyuşmazlık Çözüm Yasası kapsamındaki bir tüketici hakem heyeti önündeki uyuşmazlık çözümüne [KATILMAYA HAZIRDIR / KATILMAKLA YÜKÜMLÜDÜR / KATILMAMAKTADIR]. Yetkili kurul: [KURUL ADI, ADRESİ, WEB SİTESİ].

AB Çevrimiçi Uyuşmazlık Çözüm platformu 20 Temmuz 2025 tarihinde kapatılmıştır; eski ODR bağlantısı kullanılmamalıdır.

Sorumlu açıklaması:
Harici bağlantıların içeriği üzerinde sürekli kontrol yoktur. Hukuka aykırı içerik öğrenildiğinde uygulanabilir hukuk çerçevesinde gerekli işlem yapılır. Zorunlu sorumluluk hükümleri saklıdır.`,

    security: `${notice}

GÜVENLİK BİLDİRİMİ VE SORUMLU AÇIK BİLDİRİM

1. Hesap güvenliği
Benzersiz ve güçlü parola kullanın; parolanızı veya doğrulama bağlantınızı paylaşmayın. Şüpheli erişimde parolanızı yenileyin; parola yenileme mevcut oturumları iptal eder. Vateapp sizden e-posta veya görüşme içinde parolanızı istemez.

2. Teknik önlemler
Sunucu; parola özetleme, HttpOnly/SameSite/Secure çerezler, HTTPS zorunluluğu, kaynak kontrolü, hız sınırlama, rol ve üyelik kontrolleri, sıralı veritabanı kilitleri, işlem/idempotency koruması, append-only cüzdan defteri, imzalı ödeme webhookları, yönetici denetim kayıtları ve sınırlı sağlayıcı anahtarları kullanır. Üretimde yedekleme, geri yükleme testi, alarm, anahtar rotasyonu, bağımlılık güncelleme ve erişim gözden geçirmesi işletilmelidir.

3. Güvenlik açığı bildirimi
Bir açık bulursanız ${contact} adresine konu satırı “Güvenlik Bildirimi” olacak şekilde etkilenen URL, tekrar adımları, olası etki ve güvenli iletişim bilginizi gönderin. Kullanıcı verisine gereksiz erişmeyin; veriyi değiştirmeyin/silmeyin, kalıcılık kurmayın, hizmet engelleme, sosyal mühendislik veya fiziksel saldırı yapmayın.

4. Koordineli açıklama
Alındı teyidi hedefi: [SÜRE]. İlk değerlendirme hedefi: [SÜRE]. Düzeltme süresi riske göre belirlenir. Yazılı izin olmadan açığı veya kişisel veriyi yayımlamayın. Güvenli liman/ödül programı varsa koşulları ayrıca yayımlanmalıdır; bu metin tek başına ödül veya kovuşturmama sözü değildir.

5. Olay bildirimi
Hesabınızın ele geçirildiğini, veri sızıntısını veya acil güvenlik riskini düşünüyorsanız ${contact} adresine başvurun. Veri ihlalleri GDPR m.33–34 uyarınca belgelenir; gerekiyorsa yetkili makama 72 saat içinde ve yüksek riskte etkilenen kişilere bildirilir.`,
  };
}
