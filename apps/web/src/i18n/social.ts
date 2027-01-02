import type { Catalog } from './index';

const catalog: Catalog = {
  de: {
    Tamam: 'OK',
    Kalpler: 'Herzen',
    'Kalp gönderildi': 'Herz gesendet',
    'Kalbi geri çek': 'Herz zurücknehmen',
    'Kalbin geri çekildi.': 'Du hast dein Herz zurückgenommen.',
    'Özel kartı aç': 'Profilkarte öffnen',
    'Özel not (isteğe bağlı)': 'Persönliche Nachricht (optional)',
    'Senin notun': 'Deine Nachricht',
    'Hakkında yazımı kopyala': 'Profiltext kopieren',
    'Birbirinizi beğendiniz!': 'Ihr mögt euch!',
    'Sadece sen görüyorsun.': 'Nur für dich sichtbar.',
    'Kalbin gizli kalır. İkiniz de kalp gönderirseniz özel kartlarınız ve notlarınız açılır.':
      'Dein Herz bleibt privat. Erst wenn ihr beide ein Herz sendet, seht ihr eure Profilkarten und Nachrichten.',
    'Karşılıklı beğeni! Kartın Arkadaşlar → Kalpler bölümünde.':
      'Ihr mögt euch! Die Karte findest du unter Freunde → Herzen.',
    'Henüz kalp göndermedin.': 'Du hast noch kein Herz gesendet.',
    'Görüşmede veya Geçmiş bölümünde kalp gönderebilirsin.':
      'Sende ein Herz während eines Gesprächs oder im Verlauf.',
    'Son sohbetiniz': 'Letztes Gespräch',
    'Bölgen gizli': 'Region ausgeblendet',
    'İlk buluşmada': 'Beim ersten Date',
    'Beni güldüren şey': 'Was mich zum Lachen bringt',
    'En sevdiğim şarkı': 'Mein Lieblingslied',
    'Telefon, adres veya sosyal medya hesabı yazma. Kalp notuna da kopyalayabilirsin.':
      'Schreib keine Telefonnummer, Adresse oder Social-Media-Konten hinein. Du kannst den Text auch in deine Herz-Nachricht kopieren.',
    'Hakkında yazımı göster': 'Meinen Text zeigen',
    'Swipe kartında, aramada ve görüşmede görünsün.':
      'Sichtbar auf deiner Swipe-Karte, beim Anruf und im Gespräch.',
    'Aramayı temizle': 'Suche löschen',
    'Geçmişte ara': 'Anrufverlauf durchsuchen',
    'Puan ver': 'Bewerten',
    'Görüşme süreni burada görebilir ve sohbeti daha sonra puanlayabilirsin.':
      'Hier siehst du die Gesprächsdauer und kannst das Gespräch später bewerten.',
    'İki mikrofon da bağlanınca süre başlar. 1 kredi ikinize de 1 dakika ekler. Yalnızca süreyi uzatan öder. Gold üyeliğin aktifken kendi uzatmaların ücretsizdir.':
      'Die Zeit läuft, sobald beide Mikrofone verbunden sind. 1 Credit bringt euch beiden 1 Minute. Nur wer verlängert, zahlt. Mit aktivem Gold sind deine eigenen Verlängerungen kostenlos.',
    'Engellenenlerde ara': 'Blockierte Personen durchsuchen',
    'Sonuç sayısı: {count}': 'Ergebnisse: {count}',
    'Gelen istekler': 'Erhaltene Anfragen',
    'Gönderilen istekler': 'Gesendete Anfragen',
    'İstek reddedildi.': 'Anfrage abgelehnt.',
    'İstek geri çekildi.': 'Anfrage zurückgezogen.',
    'Arkadaş listenden çıkarıldı.': 'Aus deiner Freundesliste entfernt.',
    'Davet bağlantını paylaş.': 'Teile deinen Einladungslink.',
    'Bağlantı paylaşılamadı. Kopyalayıp gönderebilirsin.':
      'Teilen nicht möglich. Du kannst den Link kopieren und verschicken.',
    'Kazanılan ödül': 'Erhaltene Prämien',
    Bekleyen: 'Ausstehend',
    'Ödül koşulları': 'Bedingungen für die Prämie',
    'Arkadaşın bu bağlantıyla kaydolup 30 gün içinde başka biriyle en az 1 dakika konuştuğunda ikiniz de {credits} kredi kazanabilirsiniz.':
      'Wenn sich jemand über deinen Link registriert und innerhalb von 30 Tagen mindestens eine Minute mit einer anderen Person spricht, könnt ihr beide {credits} Credits erhalten.',
    '30 gün içinde en fazla {cap} ödül kazanabilirsin. Seninle yapılan görüşmeler sayılmaz.':
      'Du kannst innerhalb von 30 Tagen höchstens {cap} Prämien erhalten. Gespräche mit dir zählen nicht.',
    'Davet ettiğin kişi hakkında açık bir bildirim varsa ödül inceleme bitene kadar bekler. Koşullar 30 gün içinde sağlanmazsa davet geçersiz olur.':
      'Liegt eine offene Meldung gegen die eingeladene Person vor, wartet die Prämie bis zum Ende der Prüfung. Sind die Bedingungen nach 30 Tagen nicht erfüllt, verfällt die Einladung.',
    Geri: 'Zurück',
    'Tanıtım tercihin kaydedilemedi.':
      'Deine Einstellung zur Einführung konnte nicht gespeichert werden.',
  },
  en: {
    Tamam: 'OK',
    Kalpler: 'Hearts',
    'Kalp gönderildi': 'Heart sent',
    'Kalbi geri çek': 'Take back heart',
    'Kalbin geri çekildi.': 'You took back your heart.',
    'Özel kartı aç': 'View private card',
    'Özel not (isteğe bağlı)': 'Private note (optional)',
    'Senin notun': 'Your note',
    'Hakkında yazımı kopyala': 'Copy my bio',
    'Birbirinizi beğendiniz!': 'You like each other!',
    'Sadece sen görüyorsun.': 'Only visible to you.',
    'Kalbin gizli kalır. İkiniz de kalp gönderirseniz özel kartlarınız ve notlarınız açılır.':
      'Your heart stays private. You’ll see each other’s cards and notes only when you both send a heart.',
    'Karşılıklı beğeni! Kartın Arkadaşlar → Kalpler bölümünde.':
      'You like each other! Find the card under Friends → Hearts.',
    'Henüz kalp göndermedin.': 'You haven’t sent a heart yet.',
    'Görüşmede veya Geçmiş bölümünde kalp gönderebilirsin.':
      'Send a heart during a call or from your call history.',
    'Son sohbetiniz': 'Last conversation',
    'Bölgen gizli': 'Region hidden',
    'İlk buluşmada': 'On a first date',
    'Beni güldüren şey': 'What makes me laugh',
    'En sevdiğim şarkı': 'My favorite song',
    'Telefon, adres veya sosyal medya hesabı yazma. Kalp notuna da kopyalayabilirsin.':
      'Don’t include a phone number, address or social media account. You can also copy it into your heart note.',
    'Hakkında yazımı göster': 'Show my bio',
    'Swipe kartında, aramada ve görüşmede görünsün.':
      'Visible on your Swipe card, when calling and during a call.',
    'Aramayı temizle': 'Clear search',
    'Geçmişte ara': 'Search call history',
    'Puan ver': 'Rate',
    'Görüşme süreni burada görebilir ve sohbeti daha sonra puanlayabilirsin.':
      'You can see how long you talked and rate the call here later.',
    'İki mikrofon da bağlanınca süre başlar. 1 kredi ikinize de 1 dakika ekler. Yalnızca süreyi uzatan öder. Gold üyeliğin aktifken kendi uzatmaların ücretsizdir.':
      'The timer starts when both mics are connected. 1 credit adds 1 minute for both of you. Only the person who extends pays. Your own extensions are free while your Gold membership is active.',
    'Engellenenlerde ara': 'Search blocked users',
    'Sonuç sayısı: {count}': 'Results: {count}',
    'Gelen istekler': 'Received requests',
    'Gönderilen istekler': 'Sent requests',
    'İstek reddedildi.': 'Request declined.',
    'İstek geri çekildi.': 'Request withdrawn.',
    'Arkadaş listenden çıkarıldı.': 'Removed from your friends.',
    'Davet bağlantını paylaş.': 'Share your invite link.',
    'Bağlantı paylaşılamadı. Kopyalayıp gönderebilirsin.':
      'Couldn’t share the link. You can copy and send it instead.',
    'Kazanılan ödül': 'Rewards earned',
    Bekleyen: 'Pending',
    'Ödül koşulları': 'Reward conditions',
    'Arkadaşın bu bağlantıyla kaydolup 30 gün içinde başka biriyle en az 1 dakika konuştuğunda ikiniz de {credits} kredi kazanabilirsiniz.':
      'If your friend signs up with this link and talks to someone else for at least a minute within 30 days, you can each earn {credits} credits.',
    '30 gün içinde en fazla {cap} ödül kazanabilirsin. Seninle yapılan görüşmeler sayılmaz.':
      'You can earn up to {cap} rewards in 30 days. Calls with you don’t count.',
    'Davet ettiğin kişi hakkında açık bir bildirim varsa ödül inceleme bitene kadar bekler. Koşullar 30 gün içinde sağlanmazsa davet geçersiz olur.':
      'An open report about your invitee puts the reward on hold until the review is complete. The invitation expires if the conditions aren’t met within 30 days.',
    Geri: 'Back',
    'Tanıtım tercihin kaydedilemedi.': 'Couldn’t save your introduction preference.',
  },
};
export default catalog;
