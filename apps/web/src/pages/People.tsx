import { Fragment, useRef, useState, type ReactNode } from 'react';
import {
  AudioLines,
  Check,
  Clock3,
  Gift,
  Globe2,
  Heart,
  History as HistoryIcon,
  MapPin,
  Phone,
  Search,
  ShieldBan,
  ShieldCheck,
  Star,
  UserRoundMinus,
  UsersRound,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { Avatar, Button, EmptyState, IconButton, Modal, PageHeading } from '../components/ui';
import { HeartButton } from '../components/Connection';
import { formatTime } from '../config';
import type { FriendRequest, Person } from '../types';
import { localeTag, t } from '../i18n';
import './social.css';

const presenceOrder = { online: 0, busy: 1, offline: 2 };
const presenceLabel = { online: 'Çevrimiçi', busy: 'Görüşmede', offline: 'Çevrimdışı' };

function searchKey(value: string) {
  return value
    .trim()
    .toLocaleLowerCase(localeTag())
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('ı', 'i');
}

function SearchableList<T>({
  label,
  items,
  person,
  children,
  empty,
}: {
  label: string;
  items: T[];
  person: (item: T) => Person;
  children: (results: T[]) => ReactNode;
  empty: ReactNode;
}) {
  const [search, setSearch] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const query = searchKey(search);
  const results = query
    ? items.filter((item) => searchKey(person(item).name).includes(query))
    : items;
  function clear() {
    setSearch('');
    input.current?.focus();
  }
  return (
    <section className="panel social-list" aria-label={label}>
      {items.length > 0 && (
        <div className="social-search flex items-center gap-2">
          <Search size={19} aria-hidden="true" />
          <input
            ref={input}
            type="search"
            aria-label={label}
            placeholder={t('İsimle ara')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && <IconButton icon={X} label={t('Aramayı temizle')} onClick={clear} />}
          <span className="sr-only" role="status">
            {query && t('Sonuç sayısı: {count}', { count: results.length })}
          </span>
        </div>
      )}
      {!items.length ? (
        empty
      ) : results.length ? (
        children(results)
      ) : (
        <EmptyState
          icon={Search}
          title={t('Sonuç bulunamadı.')}
          description={t('Başka bir isim deneyebilirsin.')}
        >
          <Button variant="secondary" onClick={clear}>
            {t('Aramayı temizle')}
          </Button>
        </EmptyState>
      )}
    </section>
  );
}

function ConfirmPerson({
  person,
  action,
  onClose,
}: {
  person?: Person;
  action: 'REMOVE_FRIEND' | 'UNBLOCK';
  onClose: () => void;
}) {
  const { dispatch, busy, notify } = useApp();
  const [failed, setFailed] = useState(false);
  const remove = action === 'REMOVE_FRIEND';
  function close() {
    setFailed(false);
    onClose();
  }
  async function confirm() {
    if (!person || busy) return;
    setFailed(false);
    if (await dispatch({ type: action, id: person.id })) {
      onClose();
      notify(remove ? t('Arkadaş listenden çıkarıldı.') : t('Engel kaldırıldı.'));
    } else setFailed(true);
  }
  return (
    <Modal
      open={!!person}
      dismissible={!busy}
      onClose={close}
      title={remove ? t('Arkadaşlardan çıkar?') : t('Engeli kaldır?')}
    >
      <p className="subtle social-confirm">
        {remove
          ? t('{name} arkadaş listenden çıkarılacak.', { name: person?.name ?? '' })
          : t('{name} ile yeniden eşleşebilirsin.', { name: person?.name ?? '' })}
      </p>
      {failed && (
        <p role="alert" className="danger-text">
          {t('İşlem tamamlanamadı.')}
        </p>
      )}
      <div className="dialog-actions">
        <Button variant="secondary" disabled={busy} onClick={close}>
          {t('Vazgeç')}
        </Button>
        <Button variant={remove ? 'danger' : 'primary'} disabled={busy} onClick={confirm}>
          {remove ? t('Çıkar') : t('Engeli kaldır')}
        </Button>
      </div>
    </Modal>
  );
}

function Requests({ requests, incoming }: { requests: FriendRequest[]; incoming: boolean }) {
  const { dispatch, busy, notify } = useApp();
  if (!requests.length) return null;
  async function respond(id: string, accept: boolean) {
    if (await dispatch({ type: accept ? 'ACCEPT' : 'DECLINE', id })) {
      notify(
        accept
          ? t('Arkadaş isteği kabul edildi.')
          : incoming
            ? t('İstek reddedildi.')
            : t('İstek geri çekildi.'),
      );
    }
  }
  return (
    <section>
      <h2 className="social-group">{incoming ? t('Gelen istekler') : t('Gönderilen istekler')}</h2>
      {requests.map(({ id, person }) => (
        <article className="social-row social-request" key={id}>
          <Avatar person={person} />
          <div className="social-person">
            <strong>{person.name}</strong>
            <small>
              {incoming ? t('Sana arkadaşlık isteği gönderdi.') : t('İsteğin yanıt bekliyor.')}
            </small>
          </div>
          <div
            className="social-response flex flex-wrap items-center gap-2"
            role="group"
            aria-label={person.name}
          >
            {incoming && (
              <Button
                icon={Check}
                disabled={busy}
                aria-label={t('{name} isteğini kabul et', { name: person.name })}
                onClick={() => respond(id, true)}
              >
                {t('Kabul et')}
              </Button>
            )}
            <Button
              variant="secondary"
              disabled={busy}
              aria-label={incoming ? t('İsteği reddet') : t('İsteği geri çek')}
              onClick={() => respond(id, false)}
            >
              {incoming ? t('Reddet') : t('İsteği geri çek')}
            </Button>
          </div>
        </article>
      ))}
    </section>
  );
}

export function Friends() {
  const { state, dispatch, navigate, busy } = useApp();
  const { friends, requests, history, hearts } = state.data;
  const lastConversation = new Map<string, (typeof history)[number]>();
  // Bootstrap returns the most recent calls first. A missed call isn't a conversation.
  for (const call of history) {
    if (call.connected && !lastConversation.has(call.person.id))
      lastConversation.set(call.person.id, call);
  }
  const date = new Intl.DateTimeFormat(localeTag(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const incoming = requests.filter((r) => r.direction === 'incoming');
  const outgoing = requests.filter((r) => r.direction === 'outgoing');
  const [tab, setTab] = useState<'friends' | 'requests' | 'hearts'>(
    incoming.length ? 'requests' : 'friends',
  );
  const mutual = hearts.filter((h) => h.card);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const ordered = [...friends].sort(
    (a, b) =>
      presenceOrder[a.presence ?? 'offline'] - presenceOrder[b.presence ?? 'offline'] ||
      a.name.localeCompare(b.name, localeTag()),
  );
  return (
    <>
      <PageHeading
        eyebrow={t('BAĞLANTILARIN')}
        title={t('Bir merhabadan fazlası.')}
        description={t('Sohbetini devam ettirmek istediğin insanlar.')}
      />
      <div className="social-tabs" role="group" aria-label={t('BAĞLANTILARIN')}>
        <button type="button" aria-pressed={tab === 'friends'} onClick={() => setTab('friends')}>
          {t('Arkadaşlar')} <span>{friends.length}</span>
        </button>
        <button type="button" aria-pressed={tab === 'hearts'} onClick={() => setTab('hearts')}>
          {t('Kalpler')}{' '}
          <span className={mutual.length ? 'social-mutual' : ''}>{mutual.length}</span>
        </button>
        <button type="button" aria-pressed={tab === 'requests'} onClick={() => setTab('requests')}>
          {t('İstekler')}{' '}
          <span className={incoming.length ? 'social-incoming' : ''}>{requests.length}</span>
        </button>
      </div>
      {tab === 'hearts' ? (
        <section className="heart-list panel" aria-label={t('Kalpler')}>
          {!hearts.length ? (
            <EmptyState
              icon={Heart}
              ghosts="talk"
              title={t('Henüz kalp göndermedin.')}
              description={t('Görüşmede veya Geçmiş bölümünde kalp gönderebilirsin.')}
            >
              <Button icon={HistoryIcon} variant="secondary" onClick={() => navigate('history')}>
                {t('Geçmiş')}
              </Button>
            </EmptyState>
          ) : (
            [...mutual, ...hearts.filter((h) => !h.card)].map(({ person, callId, card }) => (
              <article key={person.id} className="social-row">
                <span className="romance-portrait">
                  <Avatar person={person} />
                </span>
                <div className="social-person">
                  <strong dir="auto">{person.name}</strong>
                  <small>{card ? t('Birbirinizi beğendiniz!') : t('Sadece sen görüyorsun.')}</small>
                </div>
                <HeartButton person={person} callId={callId} />
              </article>
            ))
          )}
        </section>
      ) : tab === 'friends' ? (
        <SearchableList
          label={t('Arkadaş ara')}
          items={ordered}
          person={(p) => p}
          empty={
            <EmptyState
              icon={UsersRound}
              ghosts="solo"
              title={t('Yeni arkadaşlıklara yer aç.')}
              description={t('Görüşme sırasında arkadaş isteği gönderebilirsin.')}
            >
              <Button icon={AudioLines} disabled={busy} onClick={() => navigate('matching')}>
                {t('Yeni biriyle tanış')}
              </Button>
              <Button variant="ghost" icon={Gift} onClick={() => navigate('invite')}>
                {t('Arkadaşını davet et')}
              </Button>
            </EmptyState>
          }
        >
          {(results) => (
            <div className="friend-cards grid gap-3">
              {results.map((p) => {
                const last = lastConversation.get(p.id);
                const region = [p.city, p.country && t(p.country)].filter(Boolean).join(', ');
                return (
                  <article className="friend-card" key={p.id}>
                    <span className="romance-portrait">
                      <Avatar person={p} crown={p.gold} />
                    </span>
                    <div className="social-person">
                      <strong dir="auto">{p.name}</strong>
                      <small className="social-presence" data-status={p.presence ?? 'offline'}>
                        {t(presenceLabel[p.presence || 'offline'])}
                      </small>
                    </div>
                    <div className="social-contact flex items-center gap-1">
                      <IconButton
                        icon={Phone}
                        label={
                          p.presence === 'busy'
                            ? t('{name} şu an görüşmede', { name: p.name })
                            : t('{name} kişisini ara', { name: p.name })
                        }
                        disabled={busy || !!state.callInvite || p.presence === 'busy'}
                        onClick={() => void dispatch({ type: 'CALL_FRIEND', id: p.id })}
                      />
                      <IconButton
                        icon={UserRoundMinus}
                        label={t('{name} kişisini arkadaşlardan çıkar', { name: p.name })}
                        disabled={busy}
                        onClick={() => setRemoveId(p.id)}
                      />
                    </div>
                    <div className="friend-details flex flex-wrap items-center gap-x-4 gap-y-2">
                      {region && (
                        <span>
                          <MapPin size={15} aria-hidden />
                          {region}
                        </span>
                      )}
                      {p.language && (
                        <span>
                          <Globe2 size={15} aria-hidden />
                          {t(p.language)}
                        </span>
                      )}
                    </div>
                    {last && (
                      <div className="friend-last">
                        <span>{t('Son sohbetiniz')}</span>
                        <time dateTime={last.date}>{date.format(new Date(last.date))}</time>
                        <span className="tabular-nums">
                          <Clock3 size={14} aria-hidden /> {formatTime(last.duration)}
                        </span>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </SearchableList>
      ) : (
        <section className="panel social-list" aria-label={t('İstekler')}>
          <Requests requests={incoming} incoming />
          <Requests requests={outgoing} incoming={false} />
          {!requests.length && (
            <EmptyState
              icon={UsersRound}
              title={t('Bekleyen istek yok.')}
              description={t('Gelen ve gönderdiğin arkadaş istekleri burada görünür.')}
            >
              <Button variant="secondary" icon={Gift} onClick={() => navigate('invite')}>
                {t('Arkadaşını davet et')}
              </Button>
            </EmptyState>
          )}
        </section>
      )}
      <ConfirmPerson
        action="REMOVE_FRIEND"
        person={friends.find((p) => p.id === removeId)}
        onClose={() => setRemoveId(null)}
      />
    </>
  );
}
export function History() {
  const { state, navigate, dispatch, busy, notify } = useApp();
  const [callId, setCallId] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [failed, setFailed] = useState(false);
  const selected = state.data.history.find((h) => h.id === callId && h.connected);
  const day = new Intl.DateTimeFormat(localeTag(), { dateStyle: 'long' });
  const time = new Intl.DateTimeFormat(localeTag(), { timeStyle: 'short' });
  async function save() {
    if (!selected || !rating || busy) return;
    setFailed(false);
    if (await dispatch({ type: 'RATE', id: selected.id, rating })) {
      setCallId(null);
      notify(t('Değerlendirmen kaydedildi.'));
    } else setFailed(true);
  }
  return (
    <>
      <PageHeading
        eyebrow={t('SOHBETLERİN')}
        title={t('Tanıştığın sesler.')}
        description={t('Geçmiş görüşmelerin ve bıraktığın değerlendirmeler.')}
      />
      <SearchableList
        label={t('Geçmişte ara')}
        items={state.data.history}
        person={(h) => h.person}
        empty={
          <EmptyState
            icon={HistoryIcon}
            title={t('Henüz görüşme yok.')}
            description={t(
              'Görüşme süreni burada görebilir ve sohbeti daha sonra puanlayabilirsin.',
            )}
          >
            <Button icon={AudioLines} disabled={busy} onClick={() => navigate('matching')}>
              {t('Yeni biriyle tanış')}
            </Button>
          </EmptyState>
        }
      >
        {(results) =>
          results.map((h, i) => {
            const date = new Date(h.date);
            const heading = day.format(date);
            return (
              <Fragment key={h.id}>
                {(!i || day.format(new Date(results[i - 1].date)) !== heading) && (
                  <h2 className="social-group">{heading}</h2>
                )}
                <article className="social-row">
                  <Avatar person={h.person} />
                  <div className="social-person">
                    <strong>{h.person.name}</strong>
                    <small className="social-time">
                      <time dateTime={h.date}>{time.format(date)}</time>
                      {h.connected ? (
                        <>
                          <span>
                            <Clock3 size={14} aria-hidden="true" /> {formatTime(h.duration)}
                          </span>
                          {h.addedMinutes > 0 && (
                            <span>{t('+{minutes} dk uzatma', { minutes: h.addedMinutes })}</span>
                          )}
                        </>
                      ) : (
                        <span>{t('Bağlantı kurulamadı')}</span>
                      )}
                    </small>
                  </div>
                  {h.connected && (
                    <div className="history-controls flex items-center gap-2">
                      {!h.safety && <HeartButton compact person={h.person} callId={h.id} />}
                      <button
                        type="button"
                        className="social-score"
                        data-rated={!!h.rating}
                        disabled={busy}
                        aria-label={`${h.rating ? t('{count} yıldız', { count: h.rating }) : t('Puan ver')} · ${h.person.name} · ${heading} · ${time.format(date)}`}
                        onClick={() => {
                          setFailed(false);
                          setRating(h.rating ?? 0);
                          setCallId(h.id);
                        }}
                      >
                        <Star
                          size={17}
                          aria-hidden="true"
                          fill={h.rating ? 'currentColor' : 'none'}
                        />
                        {h.rating ?? t('Puan ver')}
                      </button>
                    </div>
                  )}
                </article>
              </Fragment>
            );
          })
        }
      </SearchableList>
      <Modal
        open={!!selected}
        onClose={() => setCallId(null)}
        dismissible={!busy}
        title={t('Görüşmeyi değerlendir')}
      >
        {selected && (
          <>
            <p className="subtle social-confirm">
              {t('{name} ile {duration} konuştun.', {
                name: selected.person.name,
                duration: formatTime(selected.duration),
              })}
            </p>
            <div role="group" className="social-stars" aria-label={t('Görüşmeyi değerlendir')}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  type="button"
                  key={n}
                  disabled={busy}
                  aria-pressed={rating === n}
                  aria-label={t('{count} yıldız', { count: n })}
                  onClick={() => setRating(n)}
                >
                  <Star size={26} aria-hidden="true" fill={n <= rating ? 'currentColor' : 'none'} />
                </button>
              ))}
            </div>
            {failed && (
              <p role="alert" className="danger-text">
                {t('İşlem tamamlanamadı.')}
              </p>
            )}
            <div className="dialog-actions">
              <Button disabled={busy || !rating || rating === selected.rating} onClick={save}>
                {t('Değerlendirmeyi kaydet')}
              </Button>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
export function Blocked() {
  const { state, navigate, busy } = useApp();
  const [personId, setPersonId] = useState<string | null>(null);
  return (
    <>
      <PageHeading
        eyebrow={t('GÜVENLİK')}
        title={t('Engellenen kullanıcılar')}
        description={t('Bu kişilerle yeniden eşleştirilmezsin.')}
      />
      <SearchableList
        label={t('Engellenenlerde ara')}
        items={state.data.blocked}
        person={(p) => p}
        empty={
          <EmptyState
            icon={ShieldBan}
            title={t('Engellediğin kimse yok.')}
            description={t(
              'İhtiyaç duyarsan görüşme ekranından bir kullanıcıyı engelleyebilirsin.',
            )}
          >
            <Button variant="secondary" icon={ShieldCheck} onClick={() => navigate('security')}>
              {t('Güvenlik bildirimi')}
            </Button>
          </EmptyState>
        }
      >
        {(results) =>
          results.map((p) => (
            <article className="social-row social-request" key={p.id}>
              <Avatar person={p} />
              <div className="social-person">
                <strong>{p.name}</strong>
                <small>{t('Engellendi')}</small>
              </div>
              <Button
                className="social-response"
                variant="secondary"
                disabled={busy}
                aria-label={`${t('Engeli kaldır')} · ${p.name}`}
                onClick={() => setPersonId(p.id)}
              >
                {t('Engeli kaldır')}
              </Button>
            </article>
          ))
        }
      </SearchableList>
      <ConfirmPerson
        action="UNBLOCK"
        person={state.data.blocked.find((p) => p.id === personId)}
        onClose={() => setPersonId(null)}
      />
    </>
  );
}
