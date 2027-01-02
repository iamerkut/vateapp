import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  Crown,
  Flag,
  Languages,
  MapPin,
  Phone,
  RotateCcw,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import { api } from '../api';
import { Badge, Button, EmptyState } from '../components/ui';
import { ReportDialog } from '../components/ReportDialog';
import { Photo } from '../components/Photo';
import { VateHourHint } from '../components/VateHour';
import { Ghosts } from '../components/Ghosts';
import { localeTag, t } from '../i18n';
import { refreshLocation } from '../location';
import { playSound } from '../sound';
import { useApp } from '../state/AppContext';
import type { Person } from '../types';
import './swipe.css';

const RENEW_MS = 10000;
const FLY_MS = 240;
const FAR = 100;
type Direction = 'left' | 'right';

// Kept for this visit only: passing on someone is never stored on the server.
const passed = new Set<string>();

function CardContent({ person }: { person: Person }) {
  const region = [person.city, person.country && t(person.country)].filter(Boolean).join(', ');
  const [failed, setFailed] = useState('');
  const photo = person.photo && person.photo !== failed ? person.photo : null;
  return (
    <>
      {photo ? (
        <Photo
          className="swipe-photo"
          path={'/swipe/photos/' + photo}
          alt=""
          draggable={false}
          onError={() => setFailed(photo)}
        />
      ) : (
        <div className="swipe-ghost" aria-hidden="true">
          <Ghosts mode="solo" />
        </div>
      )}
      <Badge tone="success">{t('Konuşmaya hazır')}</Badge>
      <h2 dir="auto">
        {person.name}
        {person.age && <span className="swipe-age">, {person.age}</span>}
      </h2>
      <ul className="swipe-facts">
        {person.gold && (
          <li>
            <Crown size={15} aria-hidden="true" />
            Gold
          </li>
        )}
        {region && (
          <li>
            <MapPin size={15} aria-hidden="true" />
            {region}
          </li>
        )}
        <li>
          <Languages size={15} aria-hidden="true" />
          {t(person.language)}
        </li>
        {person.reviews > 0 && (
          <li>
            <Star size={15} aria-hidden="true" />
            {person.rating.toLocaleString(localeTag(), {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            })}{' '}
            ({person.reviews})
          </li>
        )}
      </ul>
      {person.bio && (
        <p className="swipe-bio" dir="auto">
          {person.bio}
        </p>
      )}
    </>
  );
}

export function Swipe() {
  const { state, dispatch, navigate, notify, busy } = useApp();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState('');
  const [drag, setDrag] = useState<number | null>(null);
  const [leaving, setLeaving] = useState<Direction | null>(null);
  const [, redraw] = useState(0);
  const [reported, setReported] = useState<Person | null>(null);
  const [reporting, setReporting] = useState(false);
  const start = useRef<{ id: number; x: number; at: number } | null>(null);
  const deciding = useRef(false);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const { people: ready } = (await api('/swipe', 'POST')) as { people: Person[] };
      if (!alive.current) return;
      setError('');
      // Keep the order on screen: the card under the finger must not change on a refresh.
      setPeople((current) => {
        const fresh = new Map(ready.map((p) => [p.id, p]));
        const kept = (current ?? []).flatMap((p) => fresh.get(p.id) ?? []);
        const known = new Set(kept.map((p) => p.id));
        return [...kept, ...ready.filter((p) => !known.has(p.id))];
      });
    } catch (e) {
      if (alive.current) setError((e as Error).message);
    }
  }, []);

  useEffect(() => void refreshLocation(state.data.locatedAt), []);
  useEffect(() => {
    alive.current = true;
    const leave = () => void api('/swipe', 'DELETE').catch(() => {});
    const renew = () => {
      if (!document.hidden && !deciding.current && !start.current) void load();
    };
    // A hidden tab can't answer, so it must not look ready to others.
    const visibility = () => (document.hidden ? leave() : renew());
    renew();
    const timer = setInterval(renew, RENEW_MS);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      alive.current = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visibility);
      leave();
    };
  }, [load]);

  // An answered call leaves this screen; anything else brings the deck back.
  const ringing = state.callInvite?.kind === 'swipe' && state.callInvite.direction === 'outgoing';
  const wasRinging = useRef(false);
  useEffect(() => {
    if (wasRinging.current && !ringing) {
      notify(t('Görüşme başlamadı. Sıradaki kişiye geçebilirsin.'));
      void load();
    }
    wasRinging.current = ringing;
  }, [ringing, notify, load]);

  const deck = (people ?? []).filter((p) => !passed.has(p.id));
  const [top, next] = deck;
  const hiddenCount = (people?.length ?? 0) - deck.length;
  const locked = busy || !!state.callInvite || !!leaving;

  async function decide(direction: Direction) {
    if (!top || locked || deciding.current) return;
    deciding.current = true;
    start.current = null;
    setLeaving(direction);
    playSound('whoosh');
    await new Promise((resolve) => setTimeout(resolve, FLY_MS));
    // Leaving the screen mid-animation (Back, an incoming call) must not place a call.
    if (alive.current) {
      passed.add(top.id);
      setDrag(null);
      setLeaving(null);
      if (direction === 'right' && !(await dispatch({ type: 'CALL_SWIPE', id: top.id }))) {
        passed.delete(top.id);
        deciding.current = false;
        await load();
      }
      redraw((n) => n + 1);
    }
    deciding.current = false;
  }
  function down(e: PointerEvent) {
    if (locked || !e.isPrimary || e.button) return;
    start.current = { id: e.pointerId, x: e.clientX, at: e.timeStamp };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDrag(0);
  }
  function move(e: PointerEvent) {
    if (start.current?.id === e.pointerId) setDrag(e.clientX - start.current.x);
  }
  function up(e: PointerEvent) {
    const from = start.current;
    if (from?.id !== e.pointerId) return;
    start.current = null;
    const dx = e.clientX - from.x;
    const speed = Math.abs(dx) / Math.max(1, e.timeStamp - from.at);
    if (Math.abs(dx) > FAR || (Math.abs(dx) > 50 && speed > 0.6))
      void decide(dx > 0 ? 'right' : 'left');
    else setDrag(null);
  }
  function cancelDrag() {
    start.current = null;
    setDrag(null);
  }
  const x = leaving ? (leaving === 'right' ? 1 : -1) * 520 : (drag ?? 0);

  return (
    <section className="swipe-page" aria-labelledby="swipe-title">
      <h1 id="swipe-title">{t('Kiminle konuşmak istersin?')}</h1>
      {error && (
        <p role="alert" className="info-note">
          {error}
        </p>
      )}
      {top ? (
        <>
          <div className="swipe-deck">
            {next && (
              <div key={next.id} className="swipe-card night-stage swipe-next" aria-hidden="true">
                <CardContent person={next} />
              </div>
            )}
            <article
              key={top.id}
              className="swipe-card night-stage"
              data-dragging={(drag !== null && !leaving) || undefined}
              data-leaving={leaving || undefined}
              style={{ transform: `translateX(${x}px) rotate(${x / 22}deg)` }}
              tabIndex={0}
              aria-label={t('{name}: sağ ok arar, sol ok geçer', { name: top.name })}
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={cancelDrag}
              onKeyDown={(e) => {
                if (e.repeat || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
                e.preventDefault();
                void decide(e.key === 'ArrowRight' ? 'right' : 'left');
              }}
            >
              <CardContent person={top} />
              <span
                className="swipe-stamp swipe-stamp-call"
                style={{ opacity: Math.min(1, Math.max(0, x / FAR)) }}
                aria-hidden="true"
              >
                {t('Ara')}
              </span>
              <span
                className="swipe-stamp swipe-stamp-pass"
                style={{ opacity: Math.min(1, Math.max(0, -x / FAR)) }}
                aria-hidden="true"
              >
                {t('Geç')}
              </span>
            </article>
            <button
              type="button"
              className="swipe-report"
              aria-haspopup="dialog"
              aria-label={t('Şikâyet et / Engelle') + ': ' + top.name}
              title={t('Şikâyet et / Engelle')}
              disabled={locked}
              data-hidden={drag !== null || !!leaving || undefined}
              onClick={() => {
                setReported(top);
                setReporting(true);
              }}
            >
              <Flag size={16} aria-hidden="true" />
              {t('Bildir')}
            </button>
          </div>
          <div className="swipe-actions">
            <Button
              variant="secondary"
              icon={X}
              disabled={locked}
              onClick={() => void decide('left')}
            >
              {t('Geç')}
            </Button>
            <Button icon={Phone} disabled={locked} onClick={() => void decide('right')}>
              {t('Ara')}
            </Button>
          </div>
        </>
      ) : people ? (
        <div className="panel">
          <EmptyState
            icon={Phone}
            ghosts="solo"
            title={t('Şu an hazır başka kimse yok.')}
            description={t('Bu ekran açık kaldıkça yeni gelenler burada belirir.')}
          >
            <VateHourHint />
            {hiddenCount > 0 && (
              <Button
                icon={RotateCcw}
                onClick={() => {
                  passed.clear();
                  redraw((n) => n + 1);
                }}
              >
                {t('Geçtiklerimi yeniden göster')}
              </Button>
            )}
            <Button
              variant="secondary"
              icon={SlidersHorizontal}
              onClick={() => navigate('matching-preferences')}
            >
              {t('Eşleşme tercihleri')}
            </Button>
          </EmptyState>
        </div>
      ) : (
        !error && <p role="status">{t('Yükleniyor…')}</p>
      )}
      {/* Keeps its own person: the deck may refresh while the form is open. */}
      {reported && (
        <ReportDialog
          key={reported.id}
          open={reporting}
          onClose={() => setReporting(false)}
          path={'/swipe/' + reported.id}
          name={reported.name}
          onReported={() => {
            passed.add(reported.id);
            void load();
          }}
        />
      )}
      <p className="swipe-hint">
        {top && <strong>{t('Sağa kaydır: ara · Sola kaydır: geç')}</strong>}
        {t('Bu ekran açıkken sen de hazır görünürsün ve aranabilirsin.')}
      </p>
    </section>
  );
}
