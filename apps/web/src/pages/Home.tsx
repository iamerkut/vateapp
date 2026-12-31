import { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Crown,
  GalleryHorizontalEnd,
  Phone,
  ShieldCheck,
  SlidersHorizontal,
  X,
  Timer,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { api } from '../api';
import { endSearch, startSearch } from '../matching';
import { refreshLocation } from '../location';
import { playSound } from '../sound';
import { Button } from '../components/ui';
import { Resonance } from '../components/Resonance';
import { t } from '../i18n';
import type { AppData } from '../types';
import './home.css';

function filters({ matching, gold }: AppData) {
  return [
    matching.language === 'Tümü' ? t('Tüm diller') : t(matching.language),
    matching.country === 'Tümü' ? t('Tüm bölgeler') : t(matching.country),
    ...(matching.distance ? [t('{km} km içinde', { km: matching.distance })] : []),
    ...(gold && matching.gender !== 'Karışık' ? [t(matching.gender)] : []),
  ].join(' · ');
}
export function Home() {
  const { state, navigate, busy } = useApp();
  const d = state.data;
  return (
    <div className="home-page grid gap-section">
      <section className="discovery night-stage">
        <div className="discovery-art" aria-hidden="true">
          <Resonance />
        </div>
        <h1>
          {t('Bir merhaba,')}
          <br />
          <span>{t('bir kıvılcım.')}</span>
        </h1>
        <p className="discovery-lead">{t('Yeni biriyle sesli tanış.')}</p>
        <div className="hero-actions">
          <Button
            disabled={busy}
            icon={Phone}
            className="hero-cta"
            onClick={() => {
              playSound('tap');
              navigate('matching');
            }}
          >
            {t('Konuşmaya başla')}
          </Button>
          <Button
            disabled={busy}
            icon={GalleryHorizontalEnd}
            className="hero-swipe"
            onClick={() => navigate('swipe')}
          >
            {t('Swipe')}
          </Button>
        </div>
        <p className="voice-cost flex items-center gap-2">
          <Timer size={15} />
          <span>
            {t('İlk 2 dk ücretsiz')} · {d.gold ? t('Sınırsız uzatma') : t('Uzatma: 1 kredi / dk')}
          </span>
        </p>
      </section>
      <div className="discovery-notes grid gap-section sm:grid-cols-2">
        <button
          className="panel matching-note sm:col-span-2"
          disabled={busy}
          onClick={() => navigate('matching-preferences')}
        >
          <span className="note-emblem">
            <SlidersHorizontal size={22} />
          </span>
          <span>
            <strong>{t('Eşleşme tercihleri')}</strong>
            <small>{filters(d)}</small>
          </span>
          <ChevronRight size={18} />
        </button>
        <button className="panel" onClick={() => navigate('community')}>
          <span className="note-emblem">
            <ShieldCheck size={22} />
          </span>
          <span>
            <strong>{t('Kontrol sende.')}</strong>
            <small>{t('İstediğin an bitir, bildir veya engelle.')}</small>
          </span>
          <ChevronRight size={18} />
        </button>
        <button className="panel gold-teaser" onClick={() => navigate('gold')}>
          <span className="note-emblem">
            <Crown size={23} />
          </span>
          <span>
            <strong>
              {d.gold ? t('Gold’un keyfini çıkar') : t('Güzel sohbet yarım kalmasın.')}
            </strong>
            <small>
              {d.gold ? t('Sınırsız süre uzatma aktif.') : t('Gold ile sınırsız süre uzatma.')}
            </small>
          </span>
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}
export function Matching() {
  const { state, refresh, navigate } = useApp();
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const stopping = useRef(false);
  const search = useRef('');
  useEffect(() => void refreshLocation(state.data.locatedAt), []);
  useEffect(() => {
    let active = true;
    let running = false;
    const searchId = startSearch();
    search.current = searchId;
    async function join() {
      if (running || stopping.current) return;
      running = true;
      try {
        await api('/matching', 'POST', { searchId });
        if (active && !stopping.current) {
          setError('');
          await refresh();
        }
      } catch (e) {
        if (active && !stopping.current) setError((e as Error).message);
      } finally {
        running = false;
      }
    }
    const initialTimer = setTimeout(() => void join(), 1000);
    const timer = setInterval(() => void join(), 10000);
    const hintTimer = setTimeout(() => setWaiting(true), 15000);
    return () => {
      active = false;
      clearTimeout(initialTimer);
      clearTimeout(hintTimer);
      clearInterval(timer);
      endSearch();
    };
  }, [refresh]);
  async function cancel(next: 'home' | 'matching-preferences' = 'home') {
    if (stopping.current) return;
    stopping.current = true;
    setCancelling(true);
    try {
      await api('/matching', 'DELETE', { searchId: search.current });
      endSearch();
      await refresh();
      navigate(next);
    } catch (e) {
      stopping.current = false;
      setCancelling(false);
      setError((e as Error).message);
    }
  }
  return (
    <section className="panel matching-page text-center">
      <div className="night-stage">
        <Resonance searching />
        <h1 aria-live="polite">
          {cancelling
            ? t('Bekle…')
            : error
              ? t('Bağlantı bekleniyor')
              : t('Sesine bir ses arıyoruz.')}
        </h1>
        <p>{filters(state.data)}</p>
      </div>
      {error && <p role="alert">{error}</p>}
      <p className="subtle">
        {t('Eşleşince mikrofonun açılır. İkiniz de bağlanınca 2 dakikan başlar.')}{' '}
        {t('Ararken kartın Swipe’ta da görünür; oradan da arama gelebilir.')}
      </p>
      <Button disabled={cancelling} variant="secondary" icon={X} onClick={() => void cancel()}>
        {t('Eşleşmeyi iptal et')}
      </Button>
      {waiting && !error && (
        <div className="mt-4 px-4">
          <p role="status" className="text-sm text-quiet">
            {t(
              'Henüz uygun biri yok. Bekleyebilir veya aramayı durdurup tercihlerini değiştirebilirsin.',
            )}
          </p>
          <button
            className="text-link"
            disabled={cancelling}
            onClick={() => void cancel('matching-preferences')}
          >
            <SlidersHorizontal size={16} />
            {t('Eşleşme tercihleri')}
          </button>
        </div>
      )}
    </section>
  );
}
