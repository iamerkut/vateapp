import { useEffect, useState } from 'react';
import { Bell, BellRing, ChevronRight, Clock } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { enablePush, pushStatus, type PushStatus } from '../push';
import { localeTag, t } from '../i18n';
import './vate-hour.css';

const clock = (at: number) =>
  new Date(at).toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' });

/** The daily hour as the server sees it, shown in the visitor's own time zone. */
function useVateHour() {
  const { state, offset } = useApp();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
  const hour = state.vateHour;
  const left = hour ? hour.startsAt - (now + offset) : 0;
  // Right after the end, the next refresh brings tomorrow's hour.
  if (!hour || now + offset >= hour.endsAt) return null;
  return { times: { from: clock(hour.startsAt), to: clock(hour.endsAt) }, live: left <= 0, left };
}

function countdown(ms: number) {
  const minutes = Math.ceil(ms / 60000);
  const vars = { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
  return vars.hours
    ? t('{hours} sa {minutes} dk sonra', vars)
    : t('{minutes} dk sonra', { minutes });
}

/** Shown when nobody is there right now, so people know when to come back. */
export function VateHourHint() {
  const hour = useVateHour();
  if (!hour || hour.live) return null;
  return (
    <p className="vate-hour-hint">
      {t('Vate Saati her gün {from}–{to}. O saatte yeniden dene.', hour.times)}
    </p>
  );
}

export function VateHourCard() {
  const { state, config, busy, dispatch, navigate, notify } = useApp();
  const hour = useVateHour();
  const [push, setPush] = useState<PushStatus | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    void pushStatus()
      .then(setPush)
      .catch(() => setPush('unsupported'));
  }, []);
  if (!hour) return null;
  const { preferences } = state.data;
  const on = push === 'active' && preferences.notifications && !!preferences.vateHour;
  // Offer the reminder only where this device can really show it.
  const offered = !!config?.pushPublicKey && !!push && push !== 'app' && push !== 'unsupported';
  async function remind() {
    if (push === 'ios-install' || push === 'denied')
      return notify(
        push === 'denied'
          ? t('Tarayıcı bildirim iznini engellemiş. Site ayarlarından izin vermelisin.')
          : t(
              'iPhone ve iPad’de bildirimler için Safari’de Paylaş > Ana Ekrana Ekle ile Vateapp’i ekle ve oradan aç.',
            ),
      );
    setSaving(true);
    try {
      if (!on) {
        await enablePush(config?.pushPublicKey || '');
        setPush('active');
      }
      const patch = on ? { vateHour: false } : { vateHour: true, notifications: true };
      if (await dispatch({ type: 'PREFERENCES', patch }))
        notify(
          on
            ? t('Vate Saati hatırlatması kapatıldı.')
            : t('Başlamadan 10 dakika önce haber vereceğiz.'),
        );
    } catch (e) {
      notify((e as Error).message);
      setPush(await pushStatus().catch((): PushStatus => 'unsupported'));
    } finally {
      setSaving(false);
    }
  }
  const text = (
    <>
      <span className="note-emblem">
        <Clock size={22} />
      </span>
      <span className="vate-hour-text">
        <strong>{hour.live ? t('Vate Saati başladı!') : t('Vate Saati')}</strong>
        <small>
          {hour.live
            ? t('Bitiş {to}. Hemen katıl.', hour.times)
            : t('Her gün {from}–{to} birlikte tanışıyoruz.', hour.times)}
        </small>
        {!hour.live && <small className="vate-hour-left">{countdown(hour.left)}</small>}
      </span>
    </>
  );
  return hour.live ? (
    <button
      className="panel vate-hour sm:col-span-2"
      data-live
      disabled={busy}
      onClick={() => navigate('matching')}
    >
      {text}
      <ChevronRight size={18} />
    </button>
  ) : (
    <section className="panel vate-hour sm:col-span-2" aria-label={t('Vate Saati')}>
      {text}
      {offered && (
        <button
          type="button"
          className="vate-hour-remind"
          aria-pressed={on}
          disabled={busy || saving}
          onClick={() => void remind()}
        >
          {on ? <BellRing size={17} aria-hidden="true" /> : <Bell size={17} aria-hidden="true" />}
          {on ? t('Hatırlatılacak') : t('Hatırlat')}
        </button>
      )}
    </section>
  );
}
