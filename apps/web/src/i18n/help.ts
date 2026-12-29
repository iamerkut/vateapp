import type { Catalog } from './index';

const catalog: Catalog = {
  de: {
    'Bir arkadaşının davetiyle geldin. İlk görüşmenden sonra ikiniz de kredi kazanırsınız.':
      'Du wurdest von einer Freundin oder einem Freund eingeladen. Nach deinem ersten Gespräch bekommt ihr beide Credits.',
    'Bağlantı kopyalandı.': 'Link kopiert.',
    'Kopyalanamadı. Bağlantıyı elle seç.': 'Kopieren nicht möglich. Markiere den Link von Hand.',
    'Vateapp’te sesle tanış. Davet bağlantım:':
      'Lerne Leute per Stimme kennen auf Vateapp. Mein Einladungslink:',
    'Arkadaşını davet et': 'Freunde einladen',
    'Davet bağlantını paylaş; ikiniz de kredi kazanın.':
      'Teile deinen Einladungslink – ihr bekommt beide Credits.',
    'Arkadaşın bu bağlantıyla kaydolur ve başka biriyle en az 1 dakikalık ilk görüşmesini yaparsa ikiniz de {credits} kredi kazanırsınız.':
      'Registriert sich deine Freundin oder dein Freund über diesen Link und führt ein erstes Gespräch von mindestens 1 Minute mit einer anderen Person, bekommt ihr beide {credits} Credits.',
    'Davet ödülü şu an kapalı.': 'Die Einladungsprämie ist derzeit deaktiviert.',
    'Davet bağlantın': 'Dein Einladungslink',
    Paylaş: 'Teilen',
    'Kazanılan ödül: {rewarded} · Bekleyen: {pending}':
      'Erhalten: {rewarded} · Ausstehend: {pending}',
    'Ayda en fazla {cap} ödül verilir. Seninle yapılan görüşmeler sayılmaz. Davet ettiğin kişi hakkında açık bir bildirim varsa ödül, inceleme bitene kadar bekler. Görüşme 30 gün içinde olmazsa davet düşer.':
      'Pro Monat gibt es höchstens {cap} Prämien. Gespräche mit dir zählen nicht. Liegt gegen die eingeladene Person eine offene Meldung vor, wartet die Prämie bis zum Ende der Prüfung. Findet innerhalb von 30 Tagen kein Gespräch statt, verfällt die Einladung.',
    'Davet ödülü': 'Einladungsprämie',
    'Vateapp’e hoş geldin': 'Willkommen bei Vateapp',
    '{step} / {total}': '{step} / {total}',
    Atla: 'Überspringen',
    Başla: 'Los geht’s',
    İleri: 'Weiter',
    'Tanıtımı yeniden göster': 'Einführung erneut zeigen',
    'Önce ses': 'Zuerst die Stimme',
    '“Konuşmaya başla” seni tercihlerine uyan biriyle eşleştirir. “Swipe”ta ise o an hazır olanların kartlarını görür, kimi arayacağını kendin seçersin.':
      '„Gespräch starten“ verbindet dich mit jemandem, der zu deinen Filtern passt. In „Swipe“ siehst du die Karten der Leute, die gerade bereit sind, und wählst selbst, wen du anrufst.',
    'İlk 2 dakika ücretsiz': 'Die ersten 2 Minuten sind kostenlos',
    'Süre iki taraf bağlandığında başlar. 1 kredi ortak görüşmeye 1 dakika ekler ve yalnız senin kredinden düşer. Gold üyelikte uzatmalar ücretsizdir.':
      'Die Zeit läuft erst, wenn beide verbunden sind. 1 Credit verlängert das gemeinsame Gespräch um 1 Minute und wird nur von deinem Guthaben abgezogen. Mit Gold sind Verlängerungen kostenlos.',
    'Güvende kal': 'Bleib sicher',
    'Rahatsız olursan görüşmeyi bitir, bildir veya engelle. Adres, telefon gibi kişisel bilgilerini paylaşma.':
      'Wenn dich etwas stört, beende das Gespräch, melde oder blockiere die Person. Teile keine persönlichen Daten wie Adresse oder Telefonnummer.',
    'Arkadaş ol': 'Freunde finden',
    'Görüşmeden sonra arkadaşlık isteği gönderebilirsin. Kabul edilirse birbirinizi doğrudan arayabilirsiniz.':
      'Nach dem Gespräch kannst du eine Freundschaftsanfrage senden. Wird sie angenommen, könnt ihr euch direkt anrufen.',
    YARDIM: 'HILFE',
    'Yardım ve destek': 'Hilfe & Support',
    'Sık sorulan sorulara bak ya da bize yaz.': 'Sieh dir häufige Fragen an oder schreib uns.',
    'Sık sorulan sorular': 'Häufige Fragen',
    'Vateapp nasıl çalışır?': 'Wie funktioniert Vateapp?',
    'Konuşmaya başla dediğinde tercihlerine uyan biriyle rastgele eşleşirsin. İki tarafın mikrofonu bağlanınca 2 dakikalık ücretsiz görüşme başlar.':
      'Wenn du auf „Gespräch starten“ tippst, wirst du zufällig mit jemandem verbunden, der zu deinen Einstellungen passt. Sobald beide Mikrofone verbunden sind, beginnt ein kostenloser 2-Minuten-Anruf.',
    'Kredi ne işe yarar?': 'Wofür sind Credits?',
    '1 kredi, ortak görüşmeye tam 60 saniye ekler. Krediyi yalnız uzatmayı isteyen kişi öder; karşı tarafın bakiyesi değişmez.':
      '1 Credit verlängert den gemeinsamen Anruf um genau 60 Sekunden. Nur wer verlängert, bezahlt; das Guthaben der anderen Person bleibt unverändert.',
    'Gold Plus ne sağlar?': 'Was bietet Gold Plus?',
    'Gold Plus üyeliğin geçerliyken görüşmeleri kredi harcamadan uzatabilir, cinsiyet filtresi kullanabilir ve her ücretli dönemde ek kredi alırsın.':
      'Solange Gold Plus aktiv ist, kannst du Anrufe ohne Credits verlängern, den Geschlechterfilter nutzen und bekommst in jedem bezahlten Zeitraum zusätzliche Credits.',
    'Ödeme yaptım ama kredim görünmüyor.': 'Ich habe bezahlt, sehe aber keine Credits.',
    'Krediler, ödeme sağlayıcısı ödemeyi onayladıktan sonra eklenir; bu genelde birkaç saniye sürer. 10 dakika içinde görünmezse “Ödeme, kredi ve Gold” konusuyla bize yaz.':
      'Credits werden gutgeschrieben, sobald der Zahlungsanbieter die Zahlung bestätigt – meist nach wenigen Sekunden. Wenn sie nach 10 Minuten nicht da sind, schreib uns zum Thema „Zahlung, Credits und Gold“.',
    'Rahatsız edici biriyle karşılaştım.': 'Ich hatte ein unangenehmes Gespräch.',
    'Swipe kartındaki veya görüşme ekranındaki “Bildir” düğmesini kullan. Engellediğin kişiyle bir daha eşleşmezsin. Bildirimler bir yetkili tarafından incelenir.':
      'Nutze „Melden“ auf der Swipe-Karte oder im Anruf. Mit blockierten Personen wirst du nicht mehr verbunden. Meldungen werden von einer zuständigen Person geprüft.',
    'Görüşmelerim kaydediliyor mu?': 'Werden meine Anrufe aufgezeichnet?',
    'Hayır. Vateapp ses kaydı yapmaz ve konuşma içeriğini saklamaz. Yalnız görüşme zamanı, süresi ve katılımcılar gibi teknik bilgiler tutulur.':
      'Nein. Vateapp nimmt keine Audiodaten auf und speichert keine Gesprächsinhalte. Gespeichert werden nur technische Daten wie Zeitpunkt, Dauer und Teilnehmende.',
    'Telefonumu kaybettim, iki adımlı doğrulamaya giremiyorum.':
      'Ich habe mein Handy verloren und komme nicht durch die 2FA.',
    'Girişte “Telefonuma erişemiyorum” seçeneğiyle kurtarma kodlarından birini kullan. Kodların da yoksa kayıtlı e-posta adresinden destek ekibine yaz.':
      'Wähle bei der Anmeldung „Ich habe keinen Zugriff auf mein Handy“ und nutze einen deiner Wiederherstellungscodes. Hast du keine Codes mehr, schreib dem Support von deiner registrierten E-Mail-Adresse.',
    'Hesabımı nasıl silerim?': 'Wie lösche ich mein Konto?',
    'Menü > Hesabı sil adımından hesabını kalıcı olarak silebilirsin. Silmeden önce Profil ve hesap sayfasından verilerinin bir kopyasını indirebilirsin.':
      'Über Menü > Konto löschen kannst du dein Konto dauerhaft löschen. Vorher kannst du unter „Profil und Konto“ eine Kopie deiner Daten herunterladen.',
    'Bize yaz': 'Schreib uns',
    Konu: 'Thema',
    Seç: 'Auswählen',
    'Hesap ve giriş': 'Konto und Anmeldung',
    'Ödeme, kredi ve Gold': 'Zahlung, Credits und Gold',
    'Güvenlik ve topluluk': 'Sicherheit und Community',
    'Teknik sorun': 'Technisches Problem',
    Diğer: 'Sonstiges',
    Mesajın: 'Deine Nachricht',
    'En az 10 karakter yaz.': 'Schreib mindestens 10 Zeichen.',
    'Yeni mesaj yaz': 'Neue Nachricht schreiben',
    'Yanıtı kayıtlı e-posta adresine göndeririz. Parolanı veya kodlarını yazma.':
      'Wir antworten an deine registrierte E-Mail-Adresse. Schreib hier keine Passwörter oder Codes.',
    'Gönderiliyor…': 'Wird gesendet…',
    Gönder: 'Senden',
    'Destek talepleri': 'Support-Anfragen',
    'E-postayla yanıtla': 'Per E-Mail antworten',
    'Destek talebini kapat': 'Support-Anfrage schließen',
    'Açık destek talebi yok.': 'Keine offenen Support-Anfragen.',
  },
  en: {
    'Bir arkadaşının davetiyle geldin. İlk görüşmenden sonra ikiniz de kredi kazanırsınız.':
      'A friend invited you. After your first call, you both get credits.',
    'Bağlantı kopyalandı.': 'Link copied.',
    'Kopyalanamadı. Bağlantıyı elle seç.': 'Couldn’t copy. Select the link manually.',
    'Vateapp’te sesle tanış. Davet bağlantım:': 'Meet people by voice on Vateapp. My invite link:',
    'Arkadaşını davet et': 'Invite a friend',
    'Davet bağlantını paylaş; ikiniz de kredi kazanın.':
      'Share your invite link and you both get credits.',
    'Arkadaşın bu bağlantıyla kaydolur ve başka biriyle en az 1 dakikalık ilk görüşmesini yaparsa ikiniz de {credits} kredi kazanırsınız.':
      'When your friend signs up with this link and has a first call of at least 1 minute with someone else, you both get {credits} credits.',
    'Davet ödülü şu an kapalı.': 'Invite rewards are currently off.',
    'Davet bağlantın': 'Your invite link',
    Paylaş: 'Share',
    'Kazanılan ödül: {rewarded} · Bekleyen: {pending}': 'Rewarded: {rewarded} · Pending: {pending}',
    'Ayda en fazla {cap} ödül verilir. Seninle yapılan görüşmeler sayılmaz. Davet ettiğin kişi hakkında açık bir bildirim varsa ödül, inceleme bitene kadar bekler. Görüşme 30 gün içinde olmazsa davet düşer.':
      'Up to {cap} rewards per month. Calls with you don’t count. If there is an open report about the person you invited, the reward waits until the review ends. If no call happens within 30 days, the invite expires.',
    'Davet ödülü': 'Invite reward',
    'Vateapp’e hoş geldin': 'Welcome to Vateapp',
    '{step} / {total}': '{step} / {total}',
    Atla: 'Skip',
    Başla: 'Get started',
    İleri: 'Next',
    'Tanıtımı yeniden göster': 'Show the intro again',
    'Önce ses': 'Voice first',
    '“Konuşmaya başla” seni tercihlerine uyan biriyle eşleştirir. “Swipe”ta ise o an hazır olanların kartlarını görür, kimi arayacağını kendin seçersin.':
      '“Start talking” matches you with someone who fits your filters. In “Swipe” you see cards of people who are ready right now and choose who to call yourself.',
    'İlk 2 dakika ücretsiz': 'The first 2 minutes are free',
    'Süre iki taraf bağlandığında başlar. 1 kredi ortak görüşmeye 1 dakika ekler ve yalnız senin kredinden düşer. Gold üyelikte uzatmalar ücretsizdir.':
      'The timer starts once both of you are connected. 1 credit adds 1 minute to the shared call and comes only from your balance. With Gold, extensions are free.',
    'Güvende kal': 'Stay safe',
    'Rahatsız olursan görüşmeyi bitir, bildir veya engelle. Adres, telefon gibi kişisel bilgilerini paylaşma.':
      'If something feels wrong, end the call, report or block. Don’t share personal details like your address or phone number.',
    'Arkadaş ol': 'Make friends',
    'Görüşmeden sonra arkadaşlık isteği gönderebilirsin. Kabul edilirse birbirinizi doğrudan arayabilirsiniz.':
      'After the call you can send a friend request. If it’s accepted, you can call each other directly.',
    YARDIM: 'HELP',
    'Yardım ve destek': 'Help & support',
    'Sık sorulan sorulara bak ya da bize yaz.': 'Browse common questions or write to us.',
    'Sık sorulan sorular': 'Frequently asked questions',
    'Vateapp nasıl çalışır?': 'How does Vateapp work?',
    'Konuşmaya başla dediğinde tercihlerine uyan biriyle rastgele eşleşirsin. İki tarafın mikrofonu bağlanınca 2 dakikalık ücretsiz görüşme başlar.':
      'Tap “Start talking” and you’re matched at random with someone who fits your preferences. Once both microphones are connected, a free 2-minute call begins.',
    'Kredi ne işe yarar?': 'What are credits for?',
    '1 kredi, ortak görüşmeye tam 60 saniye ekler. Krediyi yalnız uzatmayı isteyen kişi öder; karşı tarafın bakiyesi değişmez.':
      '1 credit adds exactly 60 seconds to the shared call. Only the person who extends pays; the other person’s balance doesn’t change.',
    'Gold Plus ne sağlar?': 'What does Gold Plus include?',
    'Gold Plus üyeliğin geçerliyken görüşmeleri kredi harcamadan uzatabilir, cinsiyet filtresi kullanabilir ve her ücretli dönemde ek kredi alırsın.':
      'While Gold Plus is active you can extend calls without spending credits, use the gender filter and get bonus credits every paid period.',
    'Ödeme yaptım ama kredim görünmüyor.': 'I paid but my credits aren’t showing.',
    'Krediler, ödeme sağlayıcısı ödemeyi onayladıktan sonra eklenir; bu genelde birkaç saniye sürer. 10 dakika içinde görünmezse “Ödeme, kredi ve Gold” konusuyla bize yaz.':
      'Credits are added once the payment provider confirms the payment, usually within seconds. If they don’t appear within 10 minutes, write to us under “Payments, credits and Gold”.',
    'Rahatsız edici biriyle karşılaştım.': 'Someone made me uncomfortable.',
    'Swipe kartındaki veya görüşme ekranındaki “Bildir” düğmesini kullan. Engellediğin kişiyle bir daha eşleşmezsin. Bildirimler bir yetkili tarafından incelenir.':
      'Use “Report” on the Swipe card or the call screen. You won’t be matched with people you block. Reports are reviewed by a person on our team.',
    'Görüşmelerim kaydediliyor mu?': 'Are my calls recorded?',
    'Hayır. Vateapp ses kaydı yapmaz ve konuşma içeriğini saklamaz. Yalnız görüşme zamanı, süresi ve katılımcılar gibi teknik bilgiler tutulur.':
      'No. Vateapp doesn’t record audio or store what you say. Only technical details like time, duration and participants are kept.',
    'Telefonumu kaybettim, iki adımlı doğrulamaya giremiyorum.':
      'I lost my phone and can’t get past 2FA.',
    'Girişte “Telefonuma erişemiyorum” seçeneğiyle kurtarma kodlarından birini kullan. Kodların da yoksa kayıtlı e-posta adresinden destek ekibine yaz.':
      'When signing in, choose “I can’t access my phone” and use one of your recovery codes. If you don’t have any codes, email support from your registered address.',
    'Hesabımı nasıl silerim?': 'How do I delete my account?',
    'Menü > Hesabı sil adımından hesabını kalıcı olarak silebilirsin. Silmeden önce Profil ve hesap sayfasından verilerinin bir kopyasını indirebilirsin.':
      'Go to Menu > Delete account to delete it permanently. Before that, you can download a copy of your data from “Profile and account”.',
    'Bize yaz': 'Write to us',
    Konu: 'Topic',
    Seç: 'Choose',
    'Hesap ve giriş': 'Account and sign-in',
    'Ödeme, kredi ve Gold': 'Payments, credits and Gold',
    'Güvenlik ve topluluk': 'Safety and community',
    'Teknik sorun': 'Technical problem',
    Diğer: 'Other',
    Mesajın: 'Your message',
    'En az 10 karakter yaz.': 'Write at least 10 characters.',
    'Yeni mesaj yaz': 'Write another message',
    'Yanıtı kayıtlı e-posta adresine göndeririz. Parolanı veya kodlarını yazma.':
      'We’ll reply to your registered email address. Don’t include passwords or codes.',
    'Gönderiliyor…': 'Sending…',
    Gönder: 'Send',
    'Destek talepleri': 'Support requests',
    'E-postayla yanıtla': 'Reply by email',
    'Destek talebini kapat': 'Close support request',
    'Açık destek talebi yok.': 'No open support requests.',
  },
};
export default catalog;
