import { useEffect, useRef, useState } from 'react';
import { Check, Clock3, Copy, Gift, RefreshCw, Share2 } from 'lucide-react';
import { api, ApiError } from '../api';
import { useApp } from '../state/AppContext';
import { Button, PageHeading } from '../components/ui';
import { t } from '../i18n';

interface Summary {
  code: string;
  link: string;
  credits: number;
  monthlyCap: number;
  pending: number;
  rewarded: number;
}

export function Invite() {
  const { notify } = useApp();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [sharing, setSharing] = useState(false);
  const link = useRef<HTMLInputElement>(null);
  const canShare = typeof navigator.share === 'function';
  const rewards = summary && summary.credits > 0 && summary.monthlyCap > 0;

  useEffect(() => {
    let active = true;
    api<Summary>('/referral')
      .then((value) => {
        if (!value.link || !value.code) throw new Error();
        if (active) setSummary(value);
      })
      .catch((e) => {
        if (active) setError(e instanceof ApiError ? e.message : t('İşlem tamamlanamadı.'));
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  function selectLink(message: string) {
    link.current?.focus();
    link.current?.select();
    notify(message);
  }

  async function copy() {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(summary.link);
      notify(t('Bağlantı kopyalandı.'));
    } catch {
      selectLink(t('Kopyalanamadı. Bağlantıyı elle seç.'));
    }
  }

  async function share() {
    if (!summary || sharing) return;
    setSharing(true);
    try {
      await navigator.share({
        title: 'Vateapp',
        text: t('Vateapp’te sesle tanış. Davet bağlantım:'),
        url: summary.link,
      });
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') {
        selectLink(t('Bağlantı paylaşılamadı. Kopyalayıp gönderebilirsin.'));
      }
    } finally {
      setSharing(false);
    }
  }

  return (
    <>
      <PageHeading
        eyebrow={t('HESABIM')}
        title={t('Arkadaşını davet et')}
        description={t('Davet bağlantını paylaş.')}
      />
      <section className="panel social-invite">
        {error && (
          <div className="flex flex-col items-center gap-4">
            <p role="alert">{error}</p>
            <Button
              variant="secondary"
              icon={RefreshCw}
              onClick={() => {
                setError('');
                setAttempt((a) => a + 1);
              }}
            >
              {t('Yeniden dene')}
            </Button>
          </div>
        )}
        {!summary && !error && (
          <p role="status" className="subtle">
            {t('Yükleniyor…')}
          </p>
        )}
        {summary && (
          <>
            <div className="social-reward">
              <span aria-hidden="true">
                <Gift size={30} />
              </span>
              <div>
                <h2>{t('Davet ödülü')}</h2>
                <p>
                  {rewards
                    ? t(
                        'Arkadaşın bu bağlantıyla kaydolup 30 gün içinde başka biriyle en az 1 dakika konuştuğunda ikiniz de {credits} kredi kazanabilirsiniz.',
                        { credits: summary.credits },
                      )
                    : t('Davet ödülü şu an kapalı.')}
                </p>
              </div>
            </div>
            <div className="social-share">
              <label className="field">
                {t('Davet bağlantın')}
                <input
                  ref={link}
                  readOnly
                  dir="ltr"
                  value={summary.link}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              <div className="social-share-actions flex flex-wrap gap-2">
                <Button variant={canShare ? 'secondary' : 'primary'} icon={Copy} onClick={copy}>
                  {t('Kopyala')}
                </Button>
                {canShare && (
                  <Button icon={Share2} disabled={sharing} onClick={share}>
                    {t('Paylaş')}
                  </Button>
                )}
              </div>
            </div>
            <dl className="social-totals">
              <div>
                <dt>
                  <Check size={16} aria-hidden="true" /> {t('Kazanılan ödül')}
                </dt>
                <dd>{summary.rewarded}</dd>
              </div>
              <div>
                <dt>
                  <Clock3 size={16} aria-hidden="true" /> {t('Bekleyen')}
                </dt>
                <dd>{summary.pending}</dd>
              </div>
            </dl>
            {rewards && (
              <div className="social-terms">
                <h3>{t('Ödül koşulları')}</h3>
                <p>
                  {t(
                    '30 gün içinde en fazla {cap} ödül kazanabilirsin. Seninle yapılan görüşmeler sayılmaz.',
                    { cap: summary.monthlyCap },
                  )}
                </p>
                <p>
                  {t(
                    'Davet ettiğin kişi hakkında açık bir bildirim varsa ödül inceleme bitene kadar bekler. Koşullar 30 gün içinde sağlanmazsa davet geçersiz olur.',
                  )}
                </p>
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
}
