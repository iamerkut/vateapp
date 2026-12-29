import { randomUUID } from 'node:crypto';
import type { SQL } from './db.js';
import type { Locale } from './i18n.js';

const LOCALES: Locale[] = ['tr', 'de', 'en'];
/** The language of the app the person last used; Turkish when it is unknown. */
export const mailLocale = (u: any): Locale =>
  LOCALES.includes(u?.preferences?.locale) ? u.preferences.locale : 'tr';
export const intlTag = (locale: Locale) => ({ tr: 'tr-TR', de: 'de-DE', en: 'en-GB' })[locale];

type Text = { subject: string; body: string };
type Texts<A extends any[]> = Record<Locale, (...args: A) => Text>;

const verify: Texts<[url: string]> = {
  tr: (url) => ({
    subject: 'Vateapp e-posta doğrulama',
    body:
      'Vateapp hesabını açmak için e-posta adresini doğrula. Bu bağlantı 30 dakika geçerlidir: ' +
      url,
  }),
  de: (url) => ({
    subject: 'Vateapp: E-Mail-Adresse bestätigen',
    body:
      'Bestätige deine E-Mail-Adresse, um dein Vateapp-Konto zu öffnen. Dieser Link ist 30 Minuten gültig: ' +
      url,
  }),
  en: (url) => ({
    subject: 'Vateapp: confirm your email address',
    body:
      'Confirm your email address to open your Vateapp account. This link is valid for 30 minutes: ' +
      url,
  }),
};
const reset: Texts<[url: string]> = {
  tr: (url) => ({
    subject: 'Vateapp parola yenileme',
    body:
      'Parola yenileme talebini sen yapmadıysan bu e-postayı dikkate alma. Bu bağlantı 30 dakika geçerlidir: ' +
      url,
  }),
  de: (url) => ({
    subject: 'Vateapp: Passwort zurücksetzen',
    body:
      'Falls du kein neues Passwort angefordert hast, ignoriere diese E-Mail. Dieser Link ist 30 Minuten gültig: ' +
      url,
  }),
  en: (url) => ({
    subject: 'Vateapp: reset your password',
    body:
      'If you did not ask for a new password, ignore this email. This link is valid for 30 minutes: ' +
      url,
  }),
};
const email: Texts<[url: string]> = {
  tr: (url) => ({
    subject: 'Vateapp yeni e-posta adresini onayla',
    body:
      'Bu adresi Vateapp hesabında kullanmak için onayla. Bu bağlantı 30 dakika geçerlidir: ' + url,
  }),
  de: (url) => ({
    subject: 'Vateapp: neue E-Mail-Adresse bestätigen',
    body:
      'Bestätige diese Adresse, um sie für dein Vateapp-Konto zu verwenden. Dieser Link ist 30 Minuten gültig: ' +
      url,
  }),
  en: (url) => ({
    subject: 'Vateapp: confirm your new email address',
    body:
      'Confirm this address to use it for your Vateapp account. This link is valid for 30 minutes: ' +
      url,
  }),
};
const emailChange: Texts<[]> = {
  tr: () => ({
    subject: 'Vateapp e-posta değişikliği talebi',
    body: 'Hesabının e-posta adresini değiştirme talebi alındı. Yeni adres onaylanana kadar bu adres geçerli kalır. Bu talebi sen yapmadıysan hemen parolanı değiştir.',
  }),
  de: () => ({
    subject: 'Vateapp: Änderung deiner E-Mail-Adresse',
    body: 'Für dein Konto wurde eine neue E-Mail-Adresse beantragt. Bis die neue Adresse bestätigt ist, bleibt diese gültig. Wenn du das nicht warst, ändere sofort dein Passwort.',
  }),
  en: () => ({
    subject: 'Vateapp: email address change requested',
    body: 'A new email address was requested for your account. This address stays valid until the new one is confirmed. If this was not you, change your password immediately.',
  }),
};
const recoveryUsed: Texts<[left: number]> = {
  tr: (left) => ({
    subject: 'Vateapp kurtarma kodu kullanıldı',
    body: `Hesabında bir kurtarma kodu kullanıldı. Kalan kod: ${left}.\n\nBunu sen yapmadıysan hemen parolanı değiştir ve Profil > Hesap güvenliği bölümünden yeni kurtarma kodları oluştur.`,
  }),
  de: (left) => ({
    subject: 'Vateapp: Wiederherstellungscode verwendet',
    body: `Für dein Konto wurde ein Wiederherstellungscode verwendet. Verbleibende Codes: ${left}.\n\nWenn du das nicht warst, ändere sofort dein Passwort und erstelle unter Profil > Kontosicherheit neue Wiederherstellungscodes.`,
  }),
  en: (left) => ({
    subject: 'Vateapp: recovery code used',
    body: `A recovery code was used for your account. Codes left: ${left}.\n\nIf this was not you, change your password immediately and create new recovery codes under Profile > Account security.`,
  }),
};
const mfaReset: Texts<[contact: string]> = {
  tr: (contact) => ({
    subject: 'Vateapp iki adımlı doğrulaman kapatıldı',
    body: [
      'Destek talebin üzerine hesabındaki iki adımlı doğrulama bir yetkili tarafından kapatıldı ve tüm oturumların sonlandırıldı.',
      '',
      'Artık yalnız parolanla giriş yapabilirsin. Güvenliğin için giriş yaptıktan sonra Profil > Hesap güvenliği bölümünden iki adımlı doğrulamayı yeniden aç.',
      '',
      `Bu talebi sen yapmadıysan hemen parolanı sıfırla ve ${contact || '[DESTEK ADRESİ]'} adresine yaz.`,
    ].join('\n'),
  }),
  de: (contact) => ({
    subject: 'Vateapp: Zwei-Faktor-Anmeldung deaktiviert',
    body: [
      'Auf deine Supportanfrage hin hat eine berechtigte Person die Zwei-Faktor-Anmeldung deines Kontos deaktiviert und alle Sitzungen beendet.',
      '',
      'Du kannst dich jetzt nur mit deinem Passwort anmelden. Aktiviere die Zwei-Faktor-Anmeldung danach zu deiner Sicherheit unter Profil > Kontosicherheit wieder.',
      '',
      `Wenn du das nicht angefragt hast, setze sofort dein Passwort zurück und schreibe an ${contact || '[SUPPORT-ADRESSE]'}.`,
    ].join('\n'),
  }),
  en: (contact) => ({
    subject: 'Vateapp: two-step verification turned off',
    body: [
      'Following your support request, an authorised person turned off two-step verification for your account and ended all sessions.',
      '',
      'You can now sign in with your password only. For your safety, turn two-step verification on again under Profile > Account security after signing in.',
      '',
      `If you did not ask for this, reset your password immediately and write to ${contact || '[SUPPORT ADDRESS]'}.`,
    ].join('\n'),
  }),
};
const suspended: Texts<[reason: string, date: string, contact: string]> = {
  tr: (reason, date, contact) => ({
    subject: 'Vateapp hesabın askıya alındı',
    body: [
      'Hesabın topluluk kurallarına aykırılık nedeniyle askıya alındı.',
      '',
      'Karar: Hesabın, inceleme tamamlanana veya itirazın kabul edilene kadar askıda. Bu sürede giriş yapamaz, eşleşemez ve arama yapamazsın.',
      'Gerekçe ve dayandığı olgular: ' + reason,
      'Dayanak: Vateapp Kullanım Koşulları ve Topluluk Kuralları.',
      'Karar yöntemi: Bildirimler ve hesap kayıtları yetkili bir kişi tarafından incelendi; karar otomatik verilmedi.',
      'Karar tarihi: ' + date,
      '',
      `İtiraz: Bu karara itiraz etmek için ${contact || '[İTİRAZ İLETİŞİM ADRESİ]'} adresine hesabının e-posta adresinden yazabilirsin. İtirazın, kararı vermeyen bir yetkili tarafından incelenir. Mahkemeye başvurma hakkın saklıdır.`,
    ].join('\n'),
  }),
  de: (reason, date, contact) => ({
    subject: 'Dein Vateapp-Konto wurde gesperrt',
    body: [
      'Dein Konto wurde wegen eines Verstoßes gegen die Community-Regeln gesperrt.',
      '',
      'Entscheidung: Dein Konto bleibt gesperrt, bis die Prüfung abgeschlossen ist oder deinem Widerspruch stattgegeben wird. Bis dahin kannst du dich nicht anmelden, niemanden kennenlernen und nicht anrufen.',
      'Begründung und zugrunde liegende Tatsachen: ' + reason,
      'Grundlage: Vateapp-Nutzungsbedingungen und Community-Regeln.',
      'Verfahren: Meldungen und Kontodaten wurden von einer berechtigten Person geprüft; die Entscheidung wurde nicht automatisch getroffen.',
      'Datum der Entscheidung: ' + date,
      '',
      `Widerspruch: Schreibe von der E-Mail-Adresse deines Kontos an ${contact || '[KONTAKT FÜR WIDERSPRÜCHE]'}. Dein Widerspruch wird von einer Person geprüft, die nicht an der Entscheidung beteiligt war. Dein Recht, ein Gericht anzurufen, bleibt unberührt.`,
    ].join('\n'),
  }),
  en: (reason, date, contact) => ({
    subject: 'Your Vateapp account was suspended',
    body: [
      'Your account was suspended for breaking the community rules.',
      '',
      'Decision: your account stays suspended until the review is complete or your appeal is accepted. Until then you cannot sign in, be matched or make calls.',
      'Reason and underlying facts: ' + reason,
      'Basis: Vateapp Terms of Use and Community Rules.',
      'Procedure: an authorised person reviewed the reports and account records; the decision was not automated.',
      'Date of decision: ' + date,
      '',
      `Appeal: write to ${contact || '[APPEAL CONTACT ADDRESS]'} from the email address of your account. Someone who did not take the decision will review your appeal. Your right to go to court is not affected.`,
    ].join('\n'),
  }),
};
const TOPICS: Record<Locale, Record<string, string>> = {
  tr: {
    account: 'Hesap ve giriş',
    payment: 'Ödeme, kredi ve Gold',
    safety: 'Güvenlik ve topluluk',
    technical: 'Teknik sorun',
    other: 'Diğer',
  },
  de: {
    account: 'Konto und Anmeldung',
    payment: 'Zahlung, Credits und Gold',
    safety: 'Sicherheit und Community',
    technical: 'Technisches Problem',
    other: 'Sonstiges',
  },
  en: {
    account: 'Account and sign-in',
    payment: 'Payments, credits and Gold',
    safety: 'Safety and community',
    technical: 'Technical problem',
    other: 'Other',
  },
};
export const topicLabel = (locale: Locale, topic: string) => TOPICS[locale][topic];
const supportReceipt: Texts<[id: string, topic: string]> = {
  tr: (id, topic) => ({
    subject: 'Vateapp destek talebin alındı',
    body: `Talebin bize ulaştı. Kayıtlı e-posta adresine yanıt vereceğiz.\n\nTalep numarası: ${id}\nKonu: ${TOPICS.tr[topic]}`,
  }),
  de: (id, topic) => ({
    subject: 'Vateapp: Supportanfrage eingegangen',
    body: `Deine Anfrage ist bei uns angekommen. Wir antworten an die E-Mail-Adresse deines Kontos.\n\nAnfragenummer: ${id}\nThema: ${TOPICS.de[topic]}`,
  }),
  en: (id, topic) => ({
    subject: 'Vateapp: support request received',
    body: `We received your request. We will reply to the email address of your account.\n\nRequest number: ${id}\nTopic: ${TOPICS.en[topic]}`,
  }),
};
const trialReminder: Texts<[price: string, origin: string]> = {
  tr: (price, origin) => ({
    subject: 'Gold Plus denemen 2 gün sonra yenilenecek',
    body: `Ücretsiz denemen 2 gün sonra sona erecek ve Gold Plus aylık ${price} karşılığında yenilenecek. İptal etmek için aboneliğini yönet: ${origin}/gold veya giriş yapmadan feshet: ${origin}/cancel`,
  }),
  de: (price, origin) => ({
    subject: 'Deine Gold-Plus-Testphase verlängert sich in 2 Tagen',
    body: `Deine kostenlose Testphase endet in 2 Tagen. Danach verlängert sich Gold Plus für ${price} pro Monat. Zum Beenden verwalte dein Abo unter ${origin}/gold oder kündige ohne Anmeldung unter ${origin}/cancel`,
  }),
  en: (price, origin) => ({
    subject: 'Your Gold Plus trial renews in 2 days',
    body: `Your free trial ends in 2 days and Gold Plus will then renew for ${price} per month. To stop it, manage your subscription at ${origin}/gold or cancel without signing in at ${origin}/cancel`,
  }),
};
export const mails = {
  verify,
  reset,
  email,
  emailChange,
  recoveryUsed,
  mfaReset,
  suspended,
  supportReceipt,
  trialReminder,
};

export async function queueMail(db: SQL, recipient: string, text: Text) {
  await db.query('INSERT INTO mail_outbox(id,recipient,subject,body) VALUES($1,$2,$3,$4)', [
    randomUUID(),
    recipient,
    text.subject,
    text.body,
  ]);
}
