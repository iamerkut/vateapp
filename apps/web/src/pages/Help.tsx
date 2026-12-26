import { useRef, useState } from 'react';
import {
  ArrowDown,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Mail,
  RotateCcw,
  Send,
} from 'lucide-react';
import { api } from '../api';
import { useApp } from '../state/AppContext';
import { Button, PageHeading } from '../components/ui';
import { t } from '../i18n';

export const faq = [
  {
    q: 'Vateapp nasıl çalışır?',
    a: 'Konuşmaya başla dediğinde tercihlerine uyan biriyle rastgele eşleşirsin. İki tarafın mikrofonu bağlanınca 2 dakikalık ücretsiz görüşme başlar.',
  },
  {
    q: 'Swipe nasıl çalışır?',
    a: 'Swipe ekranında yalnız o an konuşmaya hazır kişiler çıkar. Sağa kaydırırsan aranır, sola kaydırırsan aranmaz. Görüşme, karşı taraf kabul edince başlar. Bu ekran açıkken sen de başkalarına görünürsün.',
  },
  {
    q: 'Kredi ne işe yarar?',
    a: '1 kredi, ortak görüşmeye tam 60 saniye ekler. Krediyi yalnız uzatmayı isteyen kişi öder; karşı tarafın bakiyesi değişmez.',
  },
  {
    q: 'Gold Plus ne sağlar?',
    a: 'Gold Plus üyeliğin geçerliyken görüşmeleri kredi harcamadan uzatabilir, cinsiyet filtresi kullanabilir ve her ücretli dönemde ek kredi alırsın.',
  },
  {
    q: 'Aboneliğimi nasıl iptal ederim?',
    a: 'Gold sayfasındaki “Aboneliği yönet” ile ya da giriş yapmadan “Sözleşmeleri buradan feshet” bağlantısıyla. Ücretsiz denemede iptal edersen ücret alınmaz.',
  },
  {
    q: 'Ödeme yaptım ama kredim görünmüyor.',
    a: 'Krediler, ödeme sağlayıcısı ödemeyi onayladıktan sonra eklenir; bu genelde birkaç saniye sürer. 10 dakika içinde görünmezse “Ödeme, kredi ve Gold” konusuyla bize yaz.',
    topic: 'payment',
  },
  {
    q: 'Rahatsız edici biriyle karşılaştım.',
    a: 'Swipe kartındaki veya görüşme ekranındaki “Bildir” düğmesini kullan. Engellediğin kişiyle bir daha eşleşmezsin. Bildirimler bir yetkili tarafından incelenir.',
  },
  {
    q: 'Görüşmelerim kaydediliyor mu?',
    a: 'Hayır. Vateapp ses kaydı yapmaz ve konuşma içeriğini saklamaz. Yalnız görüşme zamanı, süresi ve katılımcılar gibi teknik bilgiler tutulur.',
  },
  {
    q: 'Telefonumu kaybettim, iki adımlı doğrulamaya giremiyorum.',
    a: 'Girişte “Telefonuma erişemiyorum” seçeneğiyle kurtarma kodlarından birini kullan. Kodların da yoksa kayıtlı e-posta adresinden destek ekibine yaz.',
  },
  {
    q: 'Hesabımı nasıl silerim?',
    a: 'Menü > Hesabı sil adımından hesabını kalıcı olarak silebilirsin. Silmeden önce Profil ve hesap sayfasından verilerinin bir kopyasını indirebilirsin.',
  },
];

const topics = [
  { id: 'account', label: 'Hesap ve giriş' },
  { id: 'payment', label: 'Ödeme, kredi ve Gold' },
  { id: 'safety', label: 'Güvenlik ve topluluk' },
  { id: 'technical', label: 'Teknik sorun' },
  { id: 'other', label: 'Diğer' },
];

export function Help() {
  const { dispatch, navigate, busy: appBusy } = useApp();
  const support = useRef<HTMLHeadingElement>(null);
  const [topic, setTopic] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [sent, setSent] = useState('');
  const canSubmit = !busy && !!topic && message.trim().length >= 10;
  function goToSupport(suggestedTopic?: string) {
    if (suggestedTopic && !busy && !sent && !message && !topic) setTopic(suggestedTopic);
    support.current?.focus({ preventScroll: true });
    support.current?.scrollIntoView?.({ block: 'start' });
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError('');
    try {
      const result = await api<{ message: string }>('/support', 'POST', {
        topic,
        message: message.trim(),
      });
      setSent(result.message);
      setMessage('');
      setTopic('');
      support.current?.focus();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="settings-page">
      <PageHeading
        eyebrow={t('YARDIM')}
        title={t('Yardım ve destek')}
        description={t('Sık sorulan sorulara bak ya da bize yaz.')}
      />
      <div className="help-layout grid items-start gap-section">
        <section className="panel settings-panel">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <h2 className="settings-heading">
              <CircleHelp size={21} aria-hidden />
              {t('Sık sorulan sorular')}
            </h2>
            <button type="button" className="text-link help-jump" onClick={() => goToSupport()}>
              {t('Bize yaz')} <ArrowDown size={16} aria-hidden />
            </button>
          </div>
          <div className="help-questions">
            {faq.map((item) => (
              <details className="faq-item" key={item.q}>
                <summary>
                  {t(item.q)}
                  <ChevronDown size={18} aria-hidden />
                </summary>
                <p>{t(item.a)}</p>
                {item.topic && !sent && (
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => goToSupport(item.topic)}
                  >
                    {t('Bize yaz')} <Mail size={16} aria-hidden />
                  </button>
                )}
              </details>
            ))}
          </div>
          <Button
            variant="secondary"
            icon={RotateCcw}
            disabled={appBusy}
            onClick={() =>
              void dispatch({ type: 'PREFERENCES', patch: { onboarded: false } }).then(
                (ok) => ok && navigate('home'),
              )
            }
          >
            {t('Tanıtımı yeniden göster')}
          </Button>
        </section>
        <section className="panel settings-panel">
          <h2 className="settings-heading" ref={support} tabIndex={-1}>
            <Mail size={21} aria-hidden />
            {t('Bize yaz')}
          </h2>
          {sent ? (
            <div className="help-response">
              <p className="flex items-start gap-2" role="status">
                <CheckCircle2 size={19} aria-hidden />
                {sent}
              </p>
              <Button
                variant="secondary"
                onClick={() => {
                  setSent('');
                  support.current?.focus();
                }}
              >
                {t('Yeni mesaj yaz')}
              </Button>
            </div>
          ) : (
            <form className="help-form" onSubmit={submit}>
              <label className="field">
                {t('Konu')}
                <select
                  required
                  disabled={busy}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                >
                  <option value="" disabled>
                    {t('Seç')}
                  </option>
                  {topics.map((item) => (
                    <option key={item.id} value={item.id}>
                      {t(item.label)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="flex flex-wrap items-center justify-between gap-2">
                  {t('Mesajın')}
                  <span aria-hidden className="field-counter tabular-nums">
                    {message.length}/2000
                  </span>
                </span>
                <textarea
                  required
                  disabled={busy}
                  aria-describedby="help-length help-privacy"
                  rows={5}
                  minLength={10}
                  maxLength={2000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </label>
              <p id="help-length" className="settings-description">
                {t('En az 10 karakter yaz.')}
              </p>
              <p id="help-privacy" className="settings-description">
                {t('Yanıtı kayıtlı e-posta adresine göndeririz. Parolanı veya kodlarını yazma.')}
              </p>
              {error && (
                <p className="settings-error" role="alert">
                  {error}
                </p>
              )}
              <Button type="submit" icon={Send} disabled={!canSubmit}>
                {busy ? t('Gönderiliyor…') : t('Gönder')}
              </Button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
