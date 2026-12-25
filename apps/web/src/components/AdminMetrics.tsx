import { useEffect, useState } from 'react';
import { api } from '../api';
import { localeTag, t } from '../i18n';
import { Button } from './ui';

const LABELS = {
  signups: 'Yeni hesap',
  activeCallers: 'Görüşen kişi',
  calls: 'Eşleşme',
  connectedCalls: 'Bağlanan görüşme',
  avgCallSeconds: 'Ort. süre (sn)',
  addedMinutes: 'Eklenen dakika',
  paidExtensions: 'Kredili uzatma',
  creditOrders: 'Kredi satışı',
  goldOrders: 'Gold başlangıcı',
  referralRewards: 'Davet ödülü',
  reports: 'Bildirim',
  safetyAnswers: 'Güvenlik sorusu yanıtı',
  safetyUncomfortable: '“Rahatsız oldum” yanıtı',
  supportTickets: 'Destek talebi',
};
type Metric = keyof typeof LABELS;
type Day = { day: string } & Partial<Record<Metric, number>>;
const TOTALS: Metric[] = ['signups', 'connectedCalls', 'creditOrders', 'goldOrders', 'reports'];

export function AdminMetrics() {
  const [days, setDays] = useState<Day[] | null>(null),
    [metric, setMetric] = useState<Metric>('connectedCalls'),
    [attempt, setAttempt] = useState(0),
    [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api<{ days: Day[] }>('/admin/metrics?days=14')
      .then((r) => {
        if (active) setDays(Array.isArray(r?.days) ? r.days : []);
      })
      .catch((e) => {
        if (active) setError((e as Error).message);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  // Dates are UTC buckets, newest first. Missing days must not pull older totals into the week.
  const latest = days?.length ? Date.parse(days[0].day) : 0;
  const week = days?.filter((d) => latest - Date.parse(d.day) < 7 * 86400000) ?? [];
  const maximum = Math.max(1, ...(days ?? []).map((d) => d[metric] ?? 0));
  const date = new Intl.DateTimeFormat(localeTag(), {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  return (
    <section className="panel finance-records finance-metrics">
      <h2>{t('İstatistikler')}</h2>
      <p className="subtle">
        {t(
          'Yalnız günlük toplamlar. Tarayıcıdan veri toplanmaz, çerez veya kişi bazlı izleme yoktur.',
        )}
      </p>
      {error ? (
        <div className="finance-notice">
          <p role="alert">{error}</p>
          <Button
            variant="secondary"
            onClick={() => {
              setError('');
              setAttempt((n) => n + 1);
            }}
          >
            {t('Yeniden dene')}
          </Button>
        </div>
      ) : (
        !days?.length && (
          <p className="finance-empty" role="status">
            {days ? t('Kayıt yok.') : t('Yükleniyor…')}
          </p>
        )
      )}
      {!!week.length && (
        <>
          <h3>{t('Son 7 gün')} · UTC</h3>
          <div className="finance-totals">
            {TOTALS.map((m) => (
              <button
                type="button"
                key={m}
                aria-pressed={metric === m}
                aria-controls="daily-metrics"
                onClick={() => setMetric(m)}
              >
                <strong>
                  {week.some((d) => d[m] != null)
                    ? week.reduce((sum, d) => sum + (d[m] ?? 0), 0).toLocaleString(localeTag())
                    : '—'}
                </strong>
                <small>{t(LABELS[m])}</small>
              </button>
            ))}
          </div>
          {week.length < 7 && (
            <small className="subtle">
              {t('Veri bulunan gün: {count}/7', { count: week.length })}
            </small>
          )}
        </>
      )}
      {!!days?.length && (
        <div id="daily-metrics">
          <div className="finance-heading">
            <h3>{t('Son 14 gün')} · UTC</h3>
            <label className="field">
              <span className="sr-only">{t('Günlük gösterge')}</span>
              <select value={metric} onChange={(e) => setMetric(e.target.value as Metric)}>
                {Object.entries(LABELS).map(([key, label]) => (
                  <option value={key} key={key}>
                    {t(label)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <table>
            <caption className="sr-only">
              {t('Son 14 gün')} · {t(LABELS[metric])}
            </caption>
            <thead>
              <tr>
                <th scope="col">{t('Gün')}</th>
                <th scope="col" aria-live="polite">
                  {t(LABELS[metric])}
                </th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.day}>
                  <th scope="row">
                    <time dateTime={d.day}>{date.format(new Date(d.day))}</time>
                  </th>
                  <td>
                    <div className="finance-value">
                      <span aria-hidden="true">
                        <i style={{ width: `${((d[metric] ?? 0) / maximum) * 100}%` }} />
                      </span>
                      {d[metric]?.toLocaleString(localeTag()) ?? '—'}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
