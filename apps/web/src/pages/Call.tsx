import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Crown,
  Flag,
  Infinity as InfinityIcon,
  MapPin,
  Mic,
  MicOff,
  PhoneMissed,
  PhoneOff,
  Plus,
  ShieldCheck,
  SkipForward,
  Star,
  Volume2,
  Zap,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { Button, Modal } from '../components/ui';
import { CallGhosts } from '../components/CallGhosts';
import { Ghosts } from '../components/Ghosts';
import { TalkCard } from '../components/TalkCard';
import { ReportDialog } from '../components/ReportDialog';
import { FriendAction, HeartButton } from '../components/Connection';
import { formatTime } from '../config';
import { api } from '../api';
import { useVoice } from '../hooks/useVoice';
import { PurchaseSheet } from './Wallet';
import { localeTag, t } from '../i18n';
import type { CallSession } from '../types';
import './call.css';

export function Call() {
  const {
    state: { call },
  } = useApp();
  return call && <CallRoom key={call.id} call={call} />;
}

function CallRoom({ call }: { call: CallSession }) {
  const {
    state: { data },
    dispatch,
    navigate,
    notify,
    config,
    offset,
    reaction,
    busy,
  } = useApp();
  const [now, setNow] = useState(Date.now);
  const [dialog, setDialog] = useState<'end' | 'next' | 'report' | 'buy' | null>(null);
  const [joining, setJoining] = useState(false);
  const [toggling, setToggling] = useState(false);
  const voice = useVoice(call.id);
  const mock = voice.mock || config?.mediaDriver === 'mock';
  const active = call.status === 'active';
  const auto = data.gold && data.preferences.goldAutoExtend;
  const topUp = !data.gold && data.credits < 1;
  // Both bounds come from the server. At zero we still wait for its next call state.
  const seconds = Math.max(
    0,
    Math.ceil((call.expiresAt - Math.max(call.startedAt, now + offset)) / 1000),
  );
  const waiting = active && !seconds;
  const warning = active && !auto && seconds <= 20;
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [active]);
  async function join() {
    autoJoin.current = false;
    setJoining(true);
    try {
      await voice.connect();
    } finally {
      setJoining(false);
    }
  }
  // A new call opens the microphone by itself, but only on a page somebody is looking at. After a
  // reload during a call it stays closed: the person may have muted it before.
  const autoJoin = useRef(!active);
  useEffect(() => {
    const start = () => {
      if (autoJoin.current && !document.hidden) void join();
    };
    start();
    document.addEventListener('visibilitychange', start);
    return () => document.removeEventListener('visibilitychange', start);
  }, []);
  const person = call.person;
  const location = [person.city, t(person.country)].filter(Boolean).join(', ');
  async function end(next: boolean) {
    const ended = await dispatch({ type: 'END' });
    setDialog(null);
    if (ended) navigate(next ? 'matching' : active ? 'summary' : 'home');
  }
  return (
    <div className="call-page">
      <section className="room flex flex-col" aria-labelledby="room-name">
        <div className="room-head flex items-center justify-between gap-3">
          <span className="room-status flex items-center gap-2" role="status">
            <span aria-hidden="true" />
            {voice.status}
          </span>
          <span className="room-balance flex items-center gap-1">
            {data.gold ? (
              <>
                <Crown size={15} aria-hidden="true" />
                {t('Gold · Sınırsız')}
              </>
            ) : (
              <>
                <Zap size={15} aria-hidden="true" />
                {data.credits === 1
                  ? t('1 kredi')
                  : t('{credits} kredi', { credits: data.credits })}
              </>
            )}
          </span>
        </div>
        <div className="room-person" data-active={active}>
          <CallGhosts
            me={data.profile}
            them={person}
            mode={active ? 'near' : 'apart'}
            ready={voice.connected}
            muted={voice.muted}
            speaking={voice.speaking}
            simulated={active && mock}
            reaction={active ? reaction : undefined}
          />
          <h1 id="room-name" dir="auto">
            {person.name}
            {person.age && `, ${person.age}`}
          </h1>
          <div className="room-meta flex flex-wrap items-center justify-center">
            {person.gold && (
              <span>
                <Crown size={14} aria-hidden="true" />
                Gold
              </span>
            )}
            {person.reviews > 0 && (
              <span>
                <Star size={14} fill="currentColor" aria-hidden="true" />
                {person.rating.toLocaleString(localeTag(), {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}{' '}
                {t('({count} değerlendirme)', { count: person.reviews })}
              </span>
            )}
            {location && (
              <span>
                <MapPin size={14} aria-hidden="true" />
                {location}
              </span>
            )}
          </div>
          {person.bio && (
            <p className="room-bio" dir="auto">
              {person.bio}
            </p>
          )}
        </div>
        <div className="room-clock" data-warning={warning}>
          <span id="room-time-label">{active ? t('KALAN SÜRE') : t('BAĞLANTI BEKLENİYOR')}</span>
          <p role="timer" aria-labelledby="room-time-label" aria-live="off">
            {active ? formatTime(seconds) : '02:00'}
          </p>
        </div>
        {active && <TalkCard callId={call.id} />}
        <div className="room-actions grid justify-items-center">
          <p role="status" className="room-hint" data-warning={warning}>
            {waiting
              ? t('Görüşme durumu güncelleniyor…')
              : !active
                ? voice.connected
                  ? t('Hazırsın. Diğer kişinin bağlanması bekleniyor.')
                  : t('İki kişi mikrofonunu bağlayınca süre başlar.')
                : warning
                  ? t('Sohbete devam etmek için süre ekleyebilirsin.')
                  : call.addedMinutes > 0
                    ? t('+{minutes} dk uzatma', { minutes: call.addedMinutes })
                    : t('İlk 2 dakika ücretsiz.')}
          </p>
          {voice.error && (
            <p role="alert" className="room-error">
              {voice.error}
            </p>
          )}
          {!voice.connected && (
            <Button
              className="room-primary"
              icon={voice.muted ? MicOff : Mic}
              disabled={joining || waiting}
              onClick={() => void join()}
            >
              {joining
                ? t('Bağlanıyor…')
                : voice.muted
                  ? t('Sessiz yeniden bağlan')
                  : t('Mikrofonu bağla')}
            </Button>
          )}
          {active &&
            (auto ? (
              <div className="room-auto flex items-center justify-center gap-2">
                <InfinityIcon size={20} aria-hidden="true" />
                {t('Gold · Otomatik uzatma açık')}
              </div>
            ) : (
              <>
                <Button
                  icon={topUp ? Zap : Plus}
                  className={voice.connected ? 'room-primary' : 'room-soft'}
                  disabled={busy || waiting}
                  aria-describedby="extension-terms"
                  onClick={() => {
                    if (topUp) setDialog('buy');
                    else void dispatch({ type: 'EXTEND' });
                  }}
                >
                  {data.gold
                    ? t('1 dakika uzat · Gold')
                    : topUp
                      ? t('Kredi yükle')
                      : t('1 dakika uzat · 1 kredi')}
                </Button>
                <p className="room-note" id="extension-terms">
                  {data.gold
                    ? t('Uzatmalar kredi bakiyeni etkilemez.')
                    : t('Ortak süre uzar. Yalnızca sen 1 kredi ödersin.')}
                </p>
              </>
            ))}
          {mock ? (
            <p className="room-note">{t('Deneme modu · Gerçek ses aktarılmaz.')}</p>
          ) : (
            voice.connected && (
              <div className="room-output flex items-center justify-center gap-2">
                <Button variant="ghost" icon={Volume2} onClick={() => void voice.startAudio()}>
                  {t('Sesi başlat')}
                </Button>
                {voice.outputs.length > 1 && (
                  <select
                    aria-label={t('Ses çıkışı')}
                    value={voice.output}
                    onChange={(e) => void voice.changeOutput(e.target.value)}
                  >
                    {voice.outputs.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || t('Ses cihazı')}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )
          )}
        </div>
        {active && (
          <div
            className="room-reactions flex items-center justify-center"
            role="group"
            aria-label={t('Tepki gönder')}
          >
            <HeartButton
              person={person}
              callId={call.id}
              disabled={waiting}
              micLive={!mock && voice.connected && !voice.muted}
            />
            {[
              { emoji: '👋', label: 'El salla' },
              { emoji: '😂', label: 'Gül' },
              { emoji: '👏', label: 'Alkışla' },
              { emoji: '🔥', label: 'Ateş gönder' },
            ].map((r) => (
              <button
                key={r.label}
                aria-label={t(r.label)}
                title={t(r.label)}
                disabled={waiting}
                onClick={() => {
                  void api('/calls/' + call.id + '/reaction', 'POST', { emoji: r.emoji }).catch(
                    (e) => notify(e.message),
                  );
                }}
              >
                {r.emoji}
              </button>
            ))}
          </div>
        )}
        <div className="room-social grid grid-cols-2 gap-2">
          <FriendAction person={person} />
          <Button variant="secondary" icon={SkipForward} onClick={() => setDialog('next')}>
            {t('Sonraki kişi')}
          </Button>
        </div>
        <div className="room-dock grid items-center" data-connected={voice.connected}>
          {voice.connected && (
            <button
              className="room-tool"
              disabled={toggling}
              data-muted={voice.muted}
              title={voice.muted ? t('Mikrofonu aç') : t('Mikrofonu sessize al')}
              onClick={async () => {
                setToggling(true);
                try {
                  await voice.toggle();
                } finally {
                  setToggling(false);
                }
              }}
            >
              {voice.muted ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
              <span>{voice.muted ? t('Mikrofon kapalı') : t('Mikrofon açık')}</span>
            </button>
          )}
          <Button
            className="room-end"
            variant="danger"
            icon={PhoneOff}
            aria-haspopup="dialog"
            onClick={() => setDialog('end')}
          >
            {t('Görüşmeyi bitir')}
          </Button>
          <button
            className="room-tool"
            aria-haspopup="dialog"
            title={t('Şikâyet et / Engelle')}
            onClick={() => setDialog('report')}
          >
            <Flag size={21} aria-hidden="true" />
            {t('Bildir')}
          </button>
        </div>
      </section>
      {!mock && voice.connected && (
        <p className="microcopy">
          {t('Ses çıkışını cihazının ses ayarlarından da değiştirebilirsin.')}
        </p>
      )}
      <Modal
        open={dialog === 'end' || dialog === 'next'}
        onClose={() => setDialog(null)}
        title={dialog === 'next' ? t('Yeni biriyle tanışalım mı?') : t('Görüşmeyi bitir?')}
      >
        <p className="subtle">
          {dialog === 'next'
            ? t('Mevcut görüşme sona erecek ve yeni bir eşleşme aranacak.')
            : t('Bu sesli görüşme sona erecek.')}
        </p>
        <div className="room-confirm grid gap-2">
          <Button variant="secondary" onClick={() => setDialog(null)}>
            {t('Sohbete dön')}
          </Button>
          <Button
            variant={dialog === 'next' ? 'primary' : 'danger'}
            icon={dialog === 'next' ? SkipForward : PhoneOff}
            disabled={busy}
            onClick={() => end(dialog === 'next')}
          >
            {dialog === 'next' ? t('Sonraki kişiye geç') : t('Görüşmeyi bitir')}
          </Button>
        </div>
      </Modal>
      <ReportDialog
        open={dialog === 'report'}
        onClose={() => setDialog(null)}
        path={'/calls/' + call.id}
        name={person.name}
        inCall
        micLive={!mock && voice.connected && !voice.muted}
      />
      {dialog === 'buy' && <PurchaseSheet open onClose={() => setDialog(null)} />}
    </div>
  );
}
export function Summary() {
  const { state, dispatch, navigate, notify, refresh, busy } = useApp();
  const item = state.lastCall;
  const [rating, setRating] = useState(item?.rating ?? 0);
  const [answering, setAnswering] = useState(false);
  const [reporting, setReporting] = useState(false);
  const pending = busy || answering;
  async function answer(uncomfortable: boolean) {
    if (!item) return;
    setAnswering(true);
    try {
      await api('/calls/' + item.id + '/safety', 'POST', { uncomfortable });
      await refresh();
      if (uncomfortable) setReporting(true);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setAnswering(false);
    }
  }
  if (!item || !item.connected)
    return (
      <section className="panel room-recap grid justify-items-center">
        <div className="room-finale night-stage">
          <div className="room-missed">
            <Ghosts mode="solo" />
          </div>
          <span className="room-outcome">
            <PhoneMissed size={15} aria-hidden="true" />
            {t('Görüşme başlamadı')}
          </span>
          <h1>{t('Bu sefer bağlanamadınız.')}</h1>
        </div>
        <p className="lead">{t('Süre başlamadı, kredi kullanılmadı.')}</p>
        <Button className="full-width" icon={SkipForward} onClick={() => navigate('matching')}>
          {t('Yeni biriyle tanış')}
        </Button>
        <Button variant="ghost" onClick={() => navigate('home')}>
          {t('Keşfet’e dön')}
        </Button>
      </section>
    );
  return (
    <section className="panel room-recap grid justify-items-center">
      <div className="room-finale night-stage">
        <CallGhosts me={state.data.profile} them={item.person} mode="joined" />
        <span className="room-outcome">
          <Check size={15} aria-hidden="true" />
          {t('Görüşme tamamlandı')}
        </span>
        <h1>{t('Sohbet nasıldı?')}</h1>
      </div>
      <p className="lead">
        {t('{name} ile {duration} konuştun.', {
          name: item.person.name,
          duration: formatTime(item.duration),
        })}
      </p>
      {!item.safety && !answering && !state.data.blocked.some((p) => p.id === item.person.id) && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <HeartButton person={item.person} callId={item.id} />
          <FriendAction person={item.person} recap />
        </div>
      )}
      <div className="room-stars flex" role="group" aria-label={t('Görüşmeyi değerlendir')}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            aria-label={t('{count} yıldız', { count: n })}
            aria-pressed={rating === n}
            data-filled={n <= rating}
            disabled={pending}
            onClick={() => setRating(n)}
          >
            <Star size={30} aria-hidden="true" fill={n <= rating ? 'currentColor' : 'none'} />
          </button>
        ))}
      </div>
      <Button
        className="full-width"
        disabled={!rating || pending}
        onClick={async () => {
          if (await dispatch({ type: 'RATE', id: item.id, rating })) {
            notify(t('Değerlendirmen kaydedildi.'));
            navigate('home');
          }
        }}
      >
        {t('Değerlendirmeyi kaydet')}
      </Button>
      <div className="room-safety grid">
        {item.safety == null ? (
          <div role="group" aria-labelledby="safety-question">
            <p id="safety-question">
              <ShieldCheck size={18} aria-hidden="true" />
              {t('Bu görüşmede seni rahatsız eden bir şey oldu mu?')}
            </p>
            <small className="subtle">{t('Cevabını karşı taraf görmez.')}</small>
            <div className="room-answers grid gap-2">
              <Button variant="secondary" disabled={pending} onClick={() => void answer(false)}>
                {t('Hayır, her şey yolundaydı')}
              </Button>
              <Button variant="secondary" disabled={pending} onClick={() => void answer(true)}>
                {t('Evet')}
              </Button>
            </div>
          </div>
        ) : (
          <p role="status" className="subtle">
            <ShieldCheck size={18} aria-hidden="true" />
            {t('Yanıtın kaydedildi. Karşı taraf yanıtını göremez.')}
          </p>
        )}
        <button className="text-link" aria-haspopup="dialog" onClick={() => setReporting(true)}>
          <Flag size={15} aria-hidden="true" />
          {t('Şikâyet et / Engelle')}
        </button>
      </div>
      <ReportDialog
        open={reporting}
        onClose={() => setReporting(false)}
        path={'/calls/' + item.id}
        name={item.person.name}
        blocked={state.data.blocked.some((p) => p.id === item.person.id)}
      />
      <Button
        className="full-width"
        variant="secondary"
        icon={SkipForward}
        disabled={pending}
        onClick={() => navigate('matching')}
      >
        {t('Yeni biriyle tanış')}
      </Button>
      <Button variant="ghost" disabled={pending} onClick={() => navigate('home')}>
        {t('Şimdi değil')}
      </Button>
    </section>
  );
}
