import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Clock3,
  ShieldCheck,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { Button, Modal } from './ui';
import { t } from '../i18n';

const steps: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: AudioLines,
    title: 'Önce ses',
    text: '“Konuşmaya başla” seni tercihlerine uyan biriyle eşleştirir. “Swipe”ta ise o an hazır olanların kartlarını görür, kimi arayacağını kendin seçersin.',
  },
  {
    icon: Clock3,
    title: 'İlk 2 dakika ücretsiz',
    text: 'İki mikrofon da bağlanınca süre başlar. 1 kredi ikinize de 1 dakika ekler. Yalnızca süreyi uzatan öder. Gold üyeliğin aktifken kendi uzatmaların ücretsizdir.',
  },
  {
    icon: ShieldCheck,
    title: 'Güvende kal',
    text: 'Rahatsız olursan görüşmeyi bitir, bildir veya engelle. Adres, telefon gibi kişisel bilgilerini paylaşma.',
  },
  {
    icon: UsersRound,
    title: 'Arkadaş ol',
    text: 'Görüşmeden sonra arkadaşlık isteği gönderebilirsin. Kabul edilirse birbirinizi doğrudan arayabilirsiniz.',
  },
];

export function Onboarding({ open }: { open: boolean }) {
  const { dispatch, busy } = useApp();
  const [index, setIndex] = useState(0);
  const [closed, setClosed] = useState(false);
  const [failed, setFailed] = useState(false);
  const step = steps[index];
  const last = index === steps.length - 1;
  async function finish() {
    if (busy) return;
    setFailed(false);
    if (await dispatch({ type: 'PREFERENCES', patch: { onboarded: true } })) setClosed(true);
    else setFailed(true);
  }
  return (
    <Modal
      open={open && !closed}
      dismissible={!busy}
      onClose={failed ? () => setClosed(true) : finish}
      title={t('Vateapp’e hoş geldin')}
    >
      <div className="social-tour" data-step={index}>
        <div className="social-progress flex gap-2" aria-hidden="true">
          {steps.map(({ title }, i) => (
            <span key={title} data-complete={i <= index} />
          ))}
        </div>
        <div className="social-wave" aria-hidden="true">
          <span>
            <step.icon size={34} />
          </span>
        </div>
        <div aria-live="polite" aria-atomic="true">
          <p className="eyebrow">
            {t('{step} / {total}', { step: index + 1, total: steps.length })}
          </p>
          <h3>{t(step.title)}</h3>
          <p className="subtle">{t(step.text)}</p>
        </div>
        {failed && (
          <p role="alert" className="danger-text">
            {t('Tanıtım tercihin kaydedilemedi.')}
          </p>
        )}
        <div className="social-tour-actions">
          {failed ? (
            <Button variant="secondary" onClick={() => setClosed(true)}>
              {t('Kapat')}
            </Button>
          ) : index > 0 ? (
            <Button
              variant="secondary"
              disabled={busy}
              icon={ArrowLeft}
              onClick={() => setIndex(index - 1)}
            >
              {t('Geri')}
            </Button>
          ) : (
            <Button variant="secondary" disabled={busy} onClick={finish}>
              {t('Atla')}
            </Button>
          )}
          <Button disabled={busy} onClick={() => (last || failed ? finish() : setIndex(index + 1))}>
            {failed ? t('Yeniden dene') : last ? t('Başla') : t('İleri')}
            {!failed && <ArrowRight size={18} aria-hidden="true" />}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
