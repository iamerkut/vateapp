import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ChartColumn,
  FileX2,
  Flag,
  Headphones,
  ListChecks,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { api } from '../api';
import { Photo } from '../components/Photo';
import { useApp } from '../state/AppContext';
import { Badge, Button, Modal, PageHeading } from '../components/ui';
import { localeTag, t, tc } from '../i18n';
import { AdminMetrics } from '../components/AdminMetrics';

type Filter = 'open' | 'resolved' | 'all';
type Section = 'reports' | 'support' | 'contracts' | 'risk' | 'users' | 'metrics' | 'audit';
type Report = {
  id: string;
  reason: string;
  detail: string;
  status: 'open' | 'resolved';
  target_id: string;
  target_status: string;
  target_name: string;
  target_avatar: string | null;
  target_bio: string | null;
  reporter_name: string;
  created_at: string;
  call_created_at: string | null;
  call_duration: number;
  target_report_count: number;
  target_reporter_count: number;
  resolved_by_name: string;
  resolved_at: string;
  resolution_note: string;
};
type Ticket = {
  id: string;
  topic: string;
  name: string;
  email: string;
  message: string;
  created_at: string;
};
type Contract = {
  id: string;
  kind: 'cancel' | 'withdraw';
  name: string;
  email: string;
  contract: string;
  extraordinary: boolean;
  reason: string;
  effective_on: string | null;
  created_at: string;
};
type Risk = {
  id: string;
  name: string;
  email: string;
  reasons: string[];
  reporters: number;
  openReports: number;
  uncomfortable: number;
  blockers: number;
};
type Account = {
  id: string;
  email: string;
  role: string;
  credits: number;
  status: string;
  profile: { name: string };
  avatar: string | null;
  mfa_enabled: boolean;
  billing_hold: boolean;
  report_count: number;
  suspension_reason: string;
};
type Audit = {
  id: string;
  action: string;
  actor_name: string;
  target_name: string;
  created_at: string;
};
type Action = {
  kind:
    | 'resolve'
    | 'suspend'
    | 'mfa-reset'
    | 'support'
    | 'restore'
    | 'billing'
    | 'reopen'
    | 'avatar'
    | 'contract';
  id: string;
  title: string;
  subject?: string;
};
const minNote = {
  resolve: 0,
  suspend: 5,
  'mfa-reset': 10,
  support: 0,
  restore: 0,
  billing: 0,
  reopen: 0,
  avatar: 0,
  contract: 0,
};
const topicLabel: Record<string, string> = {
  account: 'Hesap ve giriş',
  payment: 'Ödeme, kredi ve Gold',
  safety: 'Güvenlik ve topluluk',
  technical: 'Teknik sorun',
  other: 'Diğer',
};
const auditLabel: Record<string, string> = {
  report_update: 'Bildirim güncellendi',
  account_review: 'Hesap incelendi',
  payment_review: 'Ödeme incelemesi',
  support_close: 'Destek talebi kapatıldı',
  contract_close: 'Fesih/cayma sonuçlandırıldı',
  referral_rewarded: 'Davet ödülü',
  oauth_linked: 'Giriş hesabı bağlandı',
  avatar_removed: 'Profil fotoğrafı kaldırıldı',
  mfa_enabled: '2FA etkinleştirildi',
  mfa_disabled: '2FA kapatıldı',
  mfa_reset: '2FA sıfırlandı',
  mfa_recovery_regenerated: 'Kurtarma kodları yenilendi',
  mfa_recovery_used: 'Kurtarma kodu kullanıldı',
};

const accountStatus = (status: string) =>
  status === 'active'
    ? t('Aktif')
    : status === 'suspended'
      ? t('askıda')
      : status === 'deleted'
        ? t('Silinmiş')
        : status;
const date = (value?: string) =>
  value
    ? new Date(value).toLocaleString(localeTag(), { dateStyle: 'medium', timeStyle: 'short' })
    : '—';
const duration = (seconds?: number) =>
  seconds
    ? t('{min} dk {sec} sn', { min: Math.floor(seconds / 60), sec: seconds % 60 })
    : t('Bağlanmadı');

function Records<T extends { id: string }>({
  path,
  empty,
  children,
}: {
  path: string;
  empty: string;
  children: (row: T) => ReactNode;
}) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    api<T[]>('/admin/' + path)
      .then((data) => {
        if (active) setRows(data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [path, attempt]);
  if (error)
    return (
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
    );
  if (!rows?.length)
    return (
      <p className="finance-empty" role="status">
        {rows ? empty : t('Yükleniyor…')}
      </p>
    );
  return <>{rows.map(children)}</>;
}

export function Admin() {
  const { notify, role, userId } = useApp();
  const [section, setSection] = useState<Section>('reports'),
    [filter, setFilter] = useState<Filter>('open'),
    [query, setQuery] = useState(''),
    [search, setSearch] = useState(''),
    [revision, reload] = useState(0),
    [action, setAction] = useState<Action | null>(null),
    [note, setNote] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const fromRisk = useRef(false);
  useEffect(() => {
    if (section === 'users' && fromRisk.current) {
      searchInput.current?.focus();
      fromRisk.current = false;
    }
  }, [section]);
  if (role !== 'admin') return <p>{t('Yetki gerekli.')}</p>;
  const sections = [
    ['reports', tc('report', 'Bildirimler'), Flag],
    ['support', t('Destek talepleri'), Headphones],
    ['contracts', t('Fesih ve cayma'), FileX2],
    ['risk', t('Risk sinyalleri'), ShieldAlert],
    ['users', t('Kullanıcılar'), Users],
    ['metrics', t('İstatistikler'), ChartColumn],
    ['audit', t('Denetim kaydı'), ListChecks],
  ] as const;
  const actionLabel = {
    suspend: t('Askıya al ve bildir'),
    'mfa-reset': t('2FA sıfırla ve bildir'),
    resolve: t('Çözüldü olarak kapat'),
    support: t('Kapat'),
    contract: t('Sonuçlandı olarak kapat'),
    restore: t('Askıyı kaldır'),
    billing: t('Ödeme incelemesini kapat'),
    reopen: t('Yeniden aç'),
    avatar: t('Fotoğrafı kaldır'),
  };
  const showNote =
    action && ['suspend', 'mfa-reset', 'resolve', 'support', 'contract'].includes(action.kind);
  async function patch(path: string, body?: object, method: 'PATCH' | 'POST' | 'DELETE' = 'PATCH') {
    setBusy(true);
    setError('');
    try {
      await api('/admin/' + path, method, body);
      setAction(null);
      reload((n) => n + 1);
      notify(t('İşlem kaydedildi.'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function open(next: Action) {
    setNote('');
    setError('');
    setAction(next);
  }
  function confirm() {
    if (!action || busy || note.trim().length < minNote[action.kind]) return;
    const { kind, id } = action;
    const reason = note.trim();
    switch (kind) {
      case 'resolve':
        return patch('reports/' + id, { status: 'resolved', note: reason || undefined });
      case 'reopen':
        return patch('reports/' + id, { status: 'open' });
      case 'support':
        return patch('support/' + id, { note: reason || undefined });
      case 'contract':
        return patch('contracts/' + id, { note: reason || undefined });
      case 'suspend':
        return patch('users/' + id, { status: 'suspended', reason });
      case 'restore':
        return patch('users/' + id, { status: 'active' });
      case 'billing':
        return patch('users/' + id, { billingHold: false });
      case 'avatar':
        return patch('users/' + id + '/avatar', undefined, 'DELETE');
      case 'mfa-reset':
        return patch('users/' + id + '/mfa-reset', { reason }, 'POST');
    }
  }
  return (
    <div className="finance-admin">
      <PageHeading
        eyebrow={t('YÖNETİM')}
        title={t('Topluluk ve hesaplar')}
        description={t('Yetkili işlemler sunucuda denetlenir ve kaydedilir.')}
      />
      <div className="finance-sections" role="group" aria-label={t('Yönetim bölümleri')}>
        {sections.map(([id, label, Icon]) => (
          <button
            type="button"
            key={id}
            aria-pressed={section === id}
            aria-controls="finance-section"
            onClick={() => setSection(id)}
          >
            <Icon size={18} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      <div id="finance-section">
        {section === 'reports' && (
          <section className="panel finance-records">
            <div className="finance-heading">
              <h2>{tc('report', 'Bildirimler')}</h2>
              <label className="field compact-field">
                <span className="sr-only">{t('Durum filtresi')}</span>
                <select value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
                  <option value="open">{tc('report', 'Açık')}</option>
                  <option value="resolved">{t('Çözülmüş')}</option>
                  <option value="all">{t('Tümü')}</option>
                </select>
              </label>
            </div>
            <Records<Report>
              key={`${filter}-${revision}`}
              path={'reports?status=' + filter}
              empty={t('Bildirim yok.')}
            >
              {(r) => (
                <article className="finance-record" key={r.id}>
                  <strong>
                    {r.target_avatar && (
                      <Photo
                        className="finance-photo"
                        path={'/admin/avatars/' + r.target_avatar}
                        alt={t('Profil fotoğrafı')}
                      />
                    )}
                    {r.target_name} · {t(r.reason)}{' '}
                    <Badge tone={r.status === 'open' ? 'danger' : 'neutral'}>
                      {r.status === 'open' ? tc('report', 'Açık') : t('Çözüldü')}
                    </Badge>
                    {r.status === 'open' && r.reason === 'Reşit olmayan kullanıcı' && (
                      <Badge tone="danger">{t('Öncelikli')}</Badge>
                    )}
                  </strong>
                  <p>{r.detail || t('Açıklama yok.')}</p>
                  {r.target_bio && (
                    <p dir="auto">{t('Hakkında yazısı: {text}', { text: r.target_bio })}</p>
                  )}
                  <small>
                    {t('Bildiren: {name}', { name: r.reporter_name })} · {date(r.created_at)}
                    <br />
                    {r.call_created_at
                      ? t('Görüşme: {date}', { date: date(r.call_created_at) }) +
                        ' · ' +
                        duration(r.call_duration)
                      : t('Swipe kartından bildirildi; görüşme yok.')}
                    <br />
                    {t('Hakkındaki bildirim: {count} ({people} farklı kişi)', {
                      count: r.target_report_count,
                      people: r.target_reporter_count,
                    })}{' '}
                    ·{' '}
                    {t('Hesap: {status}', {
                      status: accountStatus(r.target_status),
                    })}
                  </small>
                  {r.status === 'resolved' && (
                    <small>
                      {t('Çözen: {name}', { name: r.resolved_by_name || '—' })} ·{' '}
                      {date(r.resolved_at)}
                      {r.resolution_note
                        ? ' · ' + t('Not: {note}', { note: r.resolution_note })
                        : ''}
                    </small>
                  )}
                  <div className="finance-actions">
                    {r.status === 'open' ? (
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() =>
                          open({
                            kind: 'resolve',
                            id: r.id,
                            title: t('Bildirimi çözüldü olarak kapat'),
                            subject: `${r.target_name} · ${t(r.reason)}`,
                          })
                        }
                      >
                        {t('Çözüldü olarak kapat')}
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() =>
                          open({
                            kind: 'reopen',
                            id: r.id,
                            title: t('Yeniden aç'),
                            subject: `${r.target_name} · ${t(r.reason)}`,
                          })
                        }
                      >
                        {t('Yeniden aç')}
                      </Button>
                    )}
                    {r.target_avatar && (
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() =>
                          open({
                            kind: 'avatar',
                            id: r.target_id,
                            title: t('{name} fotoğrafını kaldır', { name: r.target_name }),
                          })
                        }
                      >
                        {t('Fotoğrafı kaldır')}
                      </Button>
                    )}
                    {r.target_status === 'active' && r.target_id !== userId && (
                      <Button
                        variant="danger"
                        disabled={busy}
                        onClick={() =>
                          open({
                            kind: 'suspend',
                            id: r.target_id,
                            title: t('{name} hesabını askıya al', { name: r.target_name }),
                          })
                        }
                      >
                        {t('Hesabı askıya al')}
                      </Button>
                    )}
                  </div>
                </article>
              )}
            </Records>
          </section>
        )}
        {section === 'support' && (
          <section className="panel finance-records">
            <h2>{t('Destek talepleri')}</h2>
            <Records<Ticket> key={revision} path="support" empty={t('Açık destek talebi yok.')}>
              {(s) => (
                <article className="finance-record" key={s.id}>
                  <strong>
                    {t(topicLabel[s.topic] || s.topic)}{' '}
                    {s.topic === 'safety' && <Badge tone="danger">{t('Öncelikli')}</Badge>}
                  </strong>
                  <p>{s.message}</p>
                  <small>
                    {s.name} · {s.email} · {date(s.created_at)}
                  </small>
                  <div className="finance-actions">
                    <a className="text-link" href={'mailto:' + s.email}>
                      {t('E-postayla yanıtla')}
                    </a>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() =>
                        open({
                          kind: 'support',
                          id: s.id,
                          title: t('Destek talebini kapat'),
                          subject: `${s.name} · ${t(topicLabel[s.topic] || s.topic)}`,
                        })
                      }
                    >
                      {t('Kapat')}
                    </Button>
                  </div>
                </article>
              )}
            </Records>
          </section>
        )}
        {section === 'contracts' && (
          <section className="panel finance-records">
            <h2>{t('Fesih ve cayma')}</h2>
            <p className="subtle">
              {t(
                'Bildirimler otomatik işlem yapmaz: kişiyi doğrula, ödeme sağlayıcısında feshet veya iade et, sonucu e-postayla bildir ve sonra kapat.',
              )}
            </p>
            <Records<Contract> key={revision} path="contracts" empty={t('Açık bildirim yok.')}>
              {(c) => (
                <article className="finance-record" key={c.id}>
                  <strong>
                    {c.contract}{' '}
                    <Badge tone="danger">{c.kind === 'cancel' ? t('Fesih') : t('Cayma')}</Badge>
                  </strong>
                  {c.kind === 'cancel' && (
                    <p>
                      {c.extraordinary ? t('Haklı nedenle (olağanüstü)') : t('Olağan fesih')} ·{' '}
                      {c.effective_on || t('Mümkün olan en erken tarih')}
                    </p>
                  )}
                  {c.reason && <p>{c.reason}</p>}
                  <small>
                    {c.name} · {c.email} · {date(c.created_at)}
                    <br />
                    {c.id}
                  </small>
                  <div className="finance-actions">
                    <a className="text-link" href={'mailto:' + c.email}>
                      {t('E-postayla yanıtla')}
                    </a>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() =>
                        open({
                          kind: 'contract',
                          id: c.id,
                          title: t('Sonuçlandı olarak kapat'),
                          subject: `${c.name} · ${c.contract}`,
                        })
                      }
                    >
                      {t('Sonuçlandı olarak kapat')}
                    </Button>
                  </div>
                </article>
              )}
            </Records>
          </section>
        )}
        {section === 'risk' && (
          <section className="panel finance-records">
            <h2>{t('Risk sinyalleri')}</h2>
            <p className="subtle">
              {t(
                'Son 30 günde farklı kişilerden gelen bildirim, “rahatsız oldum” yanıtı ve engellemelere göre sıralanır. Otomatik işlem yapılmaz; karar senin.',
              )}
            </p>
            <Records<Risk> key={revision} path="risk" empty={t('Eşiği aşan hesap yok.')}>
              {(k) => (
                <article className="finance-record" key={k.id}>
                  <strong>
                    {k.name}{' '}
                    {k.reasons.includes('minor_report') && (
                      <Badge tone="danger">{t('Reşit olmayan bildirimi')}</Badge>
                    )}
                  </strong>
                  <p>
                    {k.email} ·{' '}
                    {t(
                      '{reporters} kişi bildirdi ({open} açık) · {uncomfortable} “rahatsız oldum” · {blockers} engelleme',
                      {
                        reporters: k.reporters,
                        open: k.openReports,
                        uncomfortable: k.uncomfortable,
                        blockers: k.blockers,
                      },
                    )}
                  </p>
                  <div className="finance-actions">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setQuery(k.email);
                        setSearch(k.email);
                        fromRisk.current = true;
                        setSection('users');
                      }}
                    >
                      {t('Kullanıcılarda göster')}
                    </Button>
                    {k.id !== userId && (
                      <Button
                        variant="danger"
                        disabled={busy}
                        onClick={() =>
                          open({
                            kind: 'suspend',
                            id: k.id,
                            title: t('{name} hesabını askıya al', { name: k.name }),
                          })
                        }
                      >
                        {t('Askıya al')}
                      </Button>
                    )}
                  </div>
                </article>
              )}
            </Records>
          </section>
        )}
        {section === 'users' && (
          <section className="panel finance-records">
            <h2>{t('Kullanıcılar')}</h2>
            <form
              className="finance-search"
              onSubmit={(e) => {
                e.preventDefault();
                setSearch(query.trim());
                reload((n) => n + 1);
              }}
            >
              <label className="field">
                {t('İsim / e-posta')}
                <input
                  ref={searchInput}
                  type="search"
                  maxLength={100}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <Button type="submit" icon={Search}>
                {t('Ara')}
              </Button>
            </form>
            {search && <p className="subtle">{t('Arama sonuçları: {query}', { query: search })}</p>}
            <Records<Account>
              key={revision}
              path={'users?q=' + encodeURIComponent(search)}
              empty={t('Kullanıcı bulunamadı.')}
            >
              {(u) => (
                <article className="finance-record" key={u.id}>
                  <strong>
                    {u.avatar && (
                      <Photo
                        className="finance-photo"
                        path={'/admin/avatars/' + u.avatar}
                        alt={t('Profil fotoğrafı')}
                      />
                    )}
                    {u.profile.name} {u.role === 'admin' && <Badge>{t('Yönetici')}</Badge>}
                    <Badge tone={u.status === 'active' ? 'success' : 'neutral'}>
                      {accountStatus(u.status)}
                    </Badge>
                    {u.billing_hold && <Badge tone="danger">{t('Ödeme incelemesi')}</Badge>}
                  </strong>
                  <p>
                    {u.email} · {t('{count} kredi', { count: u.credits })} ·{' '}
                    {t('{count} bildirim', { count: u.report_count })}
                    {u.role === 'admin' && !u.mfa_enabled ? ' · ' + t('2FA kapalı') : ''}
                  </p>
                  {u.suspension_reason && (
                    <small>{t('Askı gerekçesi: {reason}', { reason: u.suspension_reason })}</small>
                  )}
                  {u.status !== 'deleted' && (
                    <div className="finance-actions">
                      {u.status === 'suspended' ? (
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() =>
                            open({
                              kind: 'restore',
                              id: u.id,
                              title: t('Askıyı kaldır'),
                              subject: u.email,
                            })
                          }
                        >
                          {t('Askıyı kaldır')}
                        </Button>
                      ) : (
                        u.id !== userId && (
                          <Button
                            variant="danger"
                            disabled={busy}
                            onClick={() =>
                              open({
                                kind: 'suspend',
                                id: u.id,
                                title: t('{name} hesabını askıya al', { name: u.profile.name }),
                                subject: u.email,
                              })
                            }
                          >
                            {t('Askıya al')}
                          </Button>
                        )
                      )}
                      {u.avatar && (
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() =>
                            open({
                              kind: 'avatar',
                              id: u.id,
                              title: t('{name} fotoğrafını kaldır', { name: u.profile.name }),
                              subject: u.email,
                            })
                          }
                        >
                          {t('Fotoğrafı kaldır')}
                        </Button>
                      )}
                      {u.billing_hold && (
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() =>
                            open({
                              kind: 'billing',
                              id: u.id,
                              title: t('Ödeme incelemesini kapat'),
                              subject: u.email,
                            })
                          }
                        >
                          {t('Ödeme incelemesini kapat')}
                        </Button>
                      )}
                      {u.mfa_enabled && u.id !== userId && (
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() =>
                            open({
                              kind: 'mfa-reset',
                              id: u.id,
                              title: t('{name} için 2FA sıfırla', { name: u.profile.name }),
                              subject: u.email,
                            })
                          }
                        >
                          {t('2FA sıfırla')}
                        </Button>
                      )}
                    </div>
                  )}
                </article>
              )}
            </Records>
          </section>
        )}
        {section === 'metrics' && <AdminMetrics />}
        {section === 'audit' && (
          <section className="panel finance-records">
            <h2>{t('Denetim kaydı')}</h2>
            <Records<Audit> path="audit" empty={t('Kayıt yok.')}>
              {(a) => (
                <article className="finance-record" key={a.id}>
                  <strong>{t(auditLabel[a.action] || a.action)}</strong>
                  <small>
                    {a.actor_name || t('Sistem')} → {a.target_name || '—'} · {date(a.created_at)}
                  </small>
                </article>
              )}
            </Records>
          </section>
        )}
      </div>
      <Modal
        open={!!action}
        dismissible={!busy}
        onClose={() => setAction(null)}
        title={action?.title || ''}
      >
        <div className="finance-confirm">
          {action?.subject && (
            <p>
              <strong>{action.subject}</strong>
            </p>
          )}
          {action?.kind === 'billing' && (
            <p>{t('Yalnızca ödeme sağlayıcısındaki kaydı doğruladıysan incelemeyi kapat.')}</p>
          )}
          {action?.kind === 'reopen' && <p>{t('Yeniden açarsan önceki çözüm notu kaldırılır.')}</p>}
          {action?.kind === 'mfa-reset' && (
            <p>
              {t(
                'Yalnız kimliğini doğruladığın hesap sahibinin talebiyle kullan. Hesabın tüm oturumları kapanır ve kullanıcıya e-posta gider.',
              )}
            </p>
          )}
          {showNote && (
            <label className="field">
              {action?.kind === 'suspend'
                ? t('Gerekçe (kullanıcıya e-postayla gönderilir)')
                : action?.kind === 'mfa-reset'
                  ? t('Kimlik nasıl doğrulandı? (en az 10 karakter, denetim kaydına yazılır)')
                  : t('Çözüm notu (isteğe bağlı, yalnız yöneticiler görür)')}
              <textarea
                rows={3}
                disabled={busy}
                required={minNote[action.kind] > 0}
                minLength={minNote[action.kind]}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <span className="field-counter">
                {minNote[action.kind] > 0 &&
                  t('En az {count} karakter', { count: minNote[action.kind] }) + ' · '}
                {note.length}/500
              </span>
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="dialog-actions">
            <Button variant="secondary" disabled={busy} onClick={() => setAction(null)}>
              {t('Vazgeç')}
            </Button>
            <Button
              variant={
                action?.kind === 'resolve' ||
                action?.kind === 'support' ||
                action?.kind === 'restore'
                  ? 'primary'
                  : 'danger'
              }
              disabled={busy || note.trim().length < (action ? minNote[action.kind] : 0)}
              onClick={() => void confirm()}
            >
              {busy ? t('İşleniyor…') : action && actionLabel[action.kind]}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
