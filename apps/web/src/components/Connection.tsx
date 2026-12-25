import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Heart, HeartHandshake, LockKeyhole, Mic, UserPlus } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../state/AppContext';
import { t } from '../i18n';
import type { Person } from '../types';
import { Avatar, Button, Modal } from './ui';
import { Ghosts } from './Ghosts';
import './connection.css';

export function FriendAction({ person, recap = false }: { person: Person; recap?: boolean }) {
  const {
    state: { data },
    busy,
    dispatch,
    notify,
  } = useApp();
  const friend = data.friends.some((p) => p.id === person.id);
  const pending = data.requests.find((r) => r.person.id === person.id);
  if (recap && (friend || data.blocked.some((p) => p.id === person.id))) return null;
  const sent = pending?.direction === 'outgoing';
  const incoming = pending?.direction === 'incoming';
  async function addFriend() {
    const ok = await dispatch(
      incoming ? { type: 'ACCEPT', id: pending.id } : { type: 'REQUEST', person },
    );
    if (ok) notify(incoming ? t('Arkadaş isteği kabul edildi.') : t('İstek gönderildi'));
  }
  return (
    <Button
      variant="secondary"
      icon={friend || sent ? Check : UserPlus}
      disabled={busy || friend || sent}
      onClick={addFriend}
    >
      {friend
        ? t('Arkadaşın')
        : sent
          ? t('İstek gönderildi')
          : incoming
            ? t('İsteği kabul et')
            : t('Arkadaş ekle')}
    </Button>
  );
}

export function HeartButton({
  person,
  callId,
  compact,
  micLive,
  disabled,
}: {
  person: Person;
  callId: string;
  compact?: boolean;
  micLive?: boolean;
  disabled?: boolean;
}) {
  const {
    state: { data },
    refresh,
    notify,
    loadError,
  } = useApp();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [intro, setIntro] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const heart = data.hearts.find((h) => h.person.id === person.id);
  const card = heart?.card;
  const label = card ? t('Özel kartı aç') : heart ? t('Kalp gönderildi') : t('Kalp gönder');
  const region = [person.city, person.country && t(person.country)].filter(Boolean).join(', ');
  if (data.blocked.some((p) => p.id === person.id)) return null;

  function close() {
    setOpen(false);
    setIntro('');
    setError('');
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }
  async function update() {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const url = `/calls/${heart?.callId ?? callId}/heart`;
      if (heart) await api(url, 'DELETE');
      else await api(url, 'POST', { intro: intro.trim() });
      await refresh();
      if (heart) {
        close();
        notify(t('Kalbin geri çekildi.'));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="heart-trigger"
        disabled={disabled}
        data-state={card ? 'mutual' : heart ? 'sent' : 'new'}
        aria-label={compact ? `${label} · ${person.name}` : label}
        title={label}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {card ? (
          <HeartHandshake size={21} aria-hidden />
        ) : (
          <Heart size={20} fill={heart ? 'currentColor' : 'none'} aria-hidden />
        )}
        {!compact && <span>{label}</span>}
      </button>
      {open &&
        createPortal(
          <Modal open onClose={close} title={card ? t('Birbirinizi beğendiniz!') : label}>
            <div className="heart-sheet grid gap-3">
              <div className="heart-profile" data-mutual={!!card}>
                {card && (
                  <div className="empty-ghosts">
                    <Ghosts />
                  </div>
                )}
                <div className="flex items-center justify-center gap-3">
                  {card && (
                    <Avatar
                      person={{
                        name: data.profile.name,
                        color: 'coral',
                        avatar: data.profile.avatar,
                      }}
                    />
                  )}
                  {card && <Heart size={24} fill="currentColor" aria-hidden />}
                  <Avatar person={person} crown={person.gold} />
                </div>
                <h3 dir="auto">{person.name}</h3>
                {card && (
                  <>
                    <p>{[t(person.language), region].filter(Boolean).join(' · ')}</p>
                    {card.intro && <blockquote dir="auto">{card.intro}</blockquote>}
                  </>
                )}
              </div>
              {micLive && (
                <p className="heart-notice">
                  <Mic size={16} aria-hidden /> {t('Mikrofonun açık. Karşı taraf seni duyabilir.')}
                </p>
              )}
              {!card && (
                <p className="heart-hint">
                  <LockKeyhole size={16} aria-hidden />{' '}
                  {t(
                    'Kalbin gizli kalır. İkiniz de kalp gönderirseniz özel kartlarınız ve notlarınız açılır.',
                  )}
                </p>
              )}
              {heart ? (
                <>
                  {heart.intro && (
                    <p className="heart-own">
                      <strong>{t('Senin notun')}</strong> <bdi>{heart.intro}</bdi>
                    </p>
                  )}
                  {card && <FriendAction person={person} recap />}
                  <Button disabled={pending} onClick={close}>
                    {t('Tamam')}
                  </Button>
                  <button type="button" disabled={pending} className="text-link" onClick={update}>
                    {t('Kalbi geri çek')}
                  </button>
                </>
              ) : (
                <>
                  <label className="field">
                    <span className="flex justify-between gap-2">
                      {t('Özel not (isteğe bağlı)')}{' '}
                      <span className="field-counter">{intro.length}/160</span>
                    </span>
                    <textarea
                      rows={3}
                      maxLength={160}
                      value={intro}
                      onChange={(e) => setIntro(e.target.value)}
                      placeholder={t('Sohbeti başlatacak birkaç kelime…')}
                    />
                  </label>
                  {data.profile.bio?.trim() && !intro && (
                    <button
                      className="text-link"
                      type="button"
                      onClick={() => setIntro(data.profile.bio)}
                    >
                      {t('Hakkında yazımı kopyala')}
                    </button>
                  )}
                  <Button icon={Heart} disabled={pending} onClick={update}>
                    {t('Kalp gönder')}
                  </Button>
                </>
              )}
              {(error || loadError) && (
                <p role="alert" className="danger-text">
                  {error || loadError}
                </p>
              )}
            </div>
          </Modal>,
          document.body,
        )}
    </>
  );
}
