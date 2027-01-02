import { useState, type CSSProperties, type ReactNode } from 'react';
import {
  Cake,
  Check,
  Crown,
  Globe2,
  Languages,
  LocateFixed,
  Mars,
  RotateCcw,
  Users,
  Venus,
  VenusAndMars,
  type LucideIcon,
} from 'lucide-react';
import { api } from '../api';
import { BirthYearField, saveBirthYear } from '../components/BirthYear';
import { GhostBody, GhostEyes } from '../components/Ghosts';
import { Button, PageHeading } from '../components/ui';
import { t } from '../i18n';
import { shareLocation } from '../location';
import { useApp } from '../state/AppContext';
import type { MatchPreferences as Filters } from '../types';
import './settings.css';
import './match-preferences.css';

const MIN = 5;
const MAX = 50;
const STEP = 5;
/** The last stop of the slider, "50+ km", means no limit. */
const ANY = MAX + STEP;
const openFilters: Filters = {
  language: 'Tümü',
  country: 'Tümü',
  gender: 'Karışık',
  distance: null,
  ageMin: null,
  ageMax: null,
};
const YOUNGEST = 18;
/** The last stop, "60+", means no upper limit. */
const OLDEST = 60;
const AGE_GAP = 4;
/** "25–35", or an empty text when any age is fine. */
export const ageRange = ({ ageMin, ageMax }: Filters) =>
  ageMin || ageMax ? `${ageMin ?? YOUNGEST}–${ageMax ?? OLDEST + '+'}` : '';

function AgeSlider({
  form,
  onChange,
}: {
  form: Filters;
  onChange: (patch: Partial<Filters>) => void;
}) {
  const from = form.ageMin ?? YOUNGEST;
  const to = form.ageMax ?? OLDEST;
  const at = (age: number) => (age - YOUNGEST) / (OLDEST - YOUNGEST);
  const input = {
    type: 'range',
    min: YOUNGEST,
    max: OLDEST,
    'aria-describedby': 'age-help',
  } as const;
  return (
    <div className="age-slider" style={{ '--from': at(from), '--to': at(to) } as CSSProperties}>
      <input
        {...input}
        id="age-min"
        value={from}
        aria-label={t('En küçük yaş')}
        onChange={(e) => {
          const age = Math.min(Number(e.target.value), to - AGE_GAP);
          onChange({ ageMin: age > YOUNGEST ? age : null });
        }}
      />
      <input
        {...input}
        id="age-max"
        value={to}
        aria-label={t('En büyük yaş')}
        aria-valuetext={to === OLDEST ? t('60 ve üzeri, sınır yok') : undefined}
        onChange={(e) => {
          const age = Math.max(Number(e.target.value), from + AGE_GAP);
          onChange({ ageMax: age < OLDEST ? age : null });
        }}
      />
    </div>
  );
}

/** The two halves of the logo: a heart when close, drifting apart with the distance. */
function DistanceGhosts({ reach }: { reach: number }) {
  const side = (direction: number) => ({
    transform: `translateX(${direction * reach * 400}px) rotate(${direction * reach * 16}deg)`,
  });
  return (
    <svg className="ghosts" data-mode="range" viewBox="-300 220 1854 820" aria-hidden="true">
      <line
        className="distance-path"
        x1={627 - reach * 300}
        x2={627 + reach * 300}
        y1="900"
        y2="900"
      />
      <g className="ghost ghost-left" style={side(-1)}>
        <GhostBody />
        <GhostEyes />
      </g>
      <g className="ghost ghost-right" style={side(1)}>
        <g transform="translate(1254 0) scale(-1 1)">
          <GhostBody />
          <GhostEyes />
        </g>
      </g>
      <g className="ghost-voice" style={{ opacity: Math.max(0, Math.min(1, reach * 4 - 1)) }}>
        {[90, 170, 230, 170, 90].map((height, i) => (
          <rect key={i} x={497 + i * 60} y={470 - height / 2} width="20" height={height} rx="10" />
        ))}
      </g>
    </svg>
  );
}

function Choices<T extends string>({
  name,
  legend,
  icon: Icon,
  value,
  options,
  onChange,
  children,
}: {
  name: string;
  legend: string;
  icon: LucideIcon;
  value: T;
  options: { value: T; hint?: string; icon?: LucideIcon; locked?: boolean }[];
  onChange: (value: T) => void;
  children?: ReactNode;
}) {
  return (
    <fieldset className="panel match-group">
      <legend>
        <span className="note-emblem" aria-hidden="true">
          <Icon size={20} />
        </span>
        {legend}
      </legend>
      <div className="match-choices" data-count={options.length}>
        {options.map(({ value: option, hint, icon: Mark, locked }) => (
          <label key={option} className="match-choice" data-locked={locked || undefined}>
            <input
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              disabled={locked}
              onChange={() => onChange(option)}
            />
            {Mark && <Mark size={20} aria-hidden="true" />}
            <span>{t(option)}</span>
            {locked ? (
              <small className="match-gold">
                <Crown size={13} aria-hidden="true" />
                Gold
              </small>
            ) : (
              hint && (
                <small aria-hidden="true" lang="">
                  {hint}
                </small>
              )
            )}
          </label>
        ))}
      </div>
      {children}
    </fieldset>
  );
}

export function MatchPreferences() {
  const { state, dispatch, notify, navigate, refresh, busy } = useApp();
  const { gold, locatedAt } = state.data;
  const [form, setForm] = useState<Filters>(state.data.matching);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const savedYear = state.data.birthYear ?? null;
  const [birthYear, setBirthYear] = useState(savedYear);
  const [ageError, setAgeError] = useState('');
  const ages = ageRange(form);
  const gender = gold ? form.gender : 'Karışık';
  const stop = form.distance ?? ANY;
  const reach = (stop - MIN) / (ANY - MIN);
  const waiting = busy || locating;
  const label = stop === ANY ? `${MAX}+ km` : `${stop} km`;

  async function locate(change: () => Promise<unknown>) {
    setLocating(true);
    setError('');
    try {
      await change();
      await refresh();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setLocating(false);
    }
  }
  return (
    <div className="settings-page match-page">
      <PageHeading
        eyebrow={t('HESABIM')}
        title={t('Kiminle merhabalaşalım?')}
        description={t('Tercihlerini seç; uygun kişiler arasından rastgele eşleşirsin.')}
      />
      <form
        className="match-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (waiting) return;
          setAgeError('');
          if (ages && !birthYear) {
            setAgeError(t('Yaş aralığı için önce doğum yılını seç.'));
            document.querySelector<HTMLElement>('[name="birth-year"]')?.focus();
            return;
          }
          if (birthYear !== savedYear)
            try {
              await saveBirthYear(birthYear);
              await refresh();
            } catch (error) {
              return setAgeError((error as Error).message);
            }
          if (form.distance && !locatedAt && !(await locate(shareLocation))) return;
          if (await dispatch({ type: 'MATCHING', patch: { ...form, gender } })) {
            notify(t('Eşleşme tercihleri kaydedildi.'));
            navigate('home');
          }
        }}
      >
        <section className="night-stage match-distance" aria-labelledby="distance-title">
          <div className="distance-art">
            <DistanceGhosts reach={reach} />
          </div>
          <div className="distance-control">
            <div className="distance-head">
              <h2 id="distance-title">{t('Ne kadar yakında?')}</h2>
              <output htmlFor="distance">{label}</output>
            </div>
            <input
              id="distance"
              type="range"
              min={MIN}
              max={ANY}
              step={STEP}
              value={stop}
              aria-labelledby="distance-title"
              aria-valuetext={stop === ANY ? t('50 km ve üzeri, sınır yok') : label}
              aria-describedby="distance-help"
              style={{ '--reach': reach } as CSSProperties}
              onChange={(e) => {
                const km = Number(e.target.value);
                setForm({ ...form, distance: km > MAX ? null : km });
              }}
            />
            <div className="distance-scale" aria-hidden="true">
              <span>{MIN} km</span>
              <span>{MAX}+ km</span>
            </div>
            <p id="distance-help">
              {stop === ANY
                ? t('Mesafe sınırı yok; uzaktakilerle de eşleşirsin.')
                : t('Yalnız konumunu paylaşan ve en fazla {km} km uzaktaki kişiler.', { km: stop })}
            </p>
          </div>
          <div className="distance-location">
            <LocateFixed size={20} aria-hidden="true" />
            <p>
              <strong aria-live="polite">
                {locating
                  ? t('Bekle…')
                  : locatedAt
                    ? t('Konumun paylaşılıyor')
                    : t('Konumun kapalı')}
              </strong>
              {locatedAt
                ? t('Yaklaşık 1 km hassasiyetle saklanır; kimseye gösterilmez.')
                : form.distance
                  ? t('Kaydederken konum iznin istenir. Yaklaşık konumun kimseye gösterilmez.')
                  : t('Paylaşırsan yakınındakiler de seninle eşleşebilir. Kimseye gösterilmez.')}
            </p>
            <div className="distance-buttons">
              <button
                type="button"
                disabled={waiting}
                onClick={async () => {
                  if (await locate(shareLocation)) notify(t('Konumun güncellendi.'));
                }}
              >
                {locatedAt ? t('Güncelle') : t('Konumumu paylaş')}
              </button>
              {locatedAt && (
                <button
                  type="button"
                  disabled={waiting}
                  onClick={async () => {
                    if (await locate(() => api('/location', 'DELETE'))) {
                      setForm((f) => ({ ...f, distance: null }));
                      notify(t('Konumun silindi.'));
                    }
                  }}
                >
                  {t('Konumumu kaldır')}
                </button>
              )}
            </div>
          </div>
          {error && (
            <p role="alert" className="distance-error">
              {error}
            </p>
          )}
        </section>
        <fieldset className="panel match-group age-group">
          <legend>
            <span className="note-emblem" aria-hidden="true">
              <Cake size={20} />
            </span>
            {t('Yaş aralığı')}
            <output htmlFor="age-min age-max">{ages || t('Fark etmez')}</output>
          </legend>
          <AgeSlider form={form} onChange={(patch) => setForm({ ...form, ...patch })} />
          <p id="age-help">
            {ages
              ? t('Yalnız yaşını ekleyen ve bu aralıktaki kişiler.')
              : t('Yaş sınırı yok; her yaştan kişiyle eşleşirsin.')}
          </p>
          <BirthYearField
            value={birthYear}
            onChange={(year) => {
              setAgeError('');
              setBirthYear(year);
            }}
          />
          {ageError && (
            <p role="alert" className="age-error">
              {ageError}
            </p>
          )}
        </fieldset>
        <Choices
          name="language"
          legend={t('Konuşma dili')}
          icon={Languages}
          value={form.language}
          options={[
            { value: 'Tümü', hint: t('Fark etmez') },
            { value: 'Türkçe', hint: 'Merhaba' },
            { value: 'Almanca', hint: 'Hallo' },
            { value: 'İngilizce', hint: 'Hello' },
          ]}
          onChange={(language) => setForm({ ...form, language })}
        />
        <Choices
          name="country"
          legend={t('Bölge')}
          icon={Globe2}
          value={form.country}
          options={[{ value: 'Tümü' }, { value: 'Türkiye' }, { value: 'Almanya' }]}
          onChange={(country) => setForm({ ...form, country })}
        />
        <Choices<Filters['gender']>
          name="gender"
          legend={t('Cinsiyet tercihi')}
          icon={Users}
          value={gender}
          options={[
            { value: 'Karışık', icon: VenusAndMars },
            { value: 'Kadın', icon: Venus, locked: !gold },
            { value: 'Erkek', icon: Mars, locked: !gold },
          ]}
          onChange={(value) => setForm({ ...form, gender: value })}
        >
          {!gold && (
            <div className="match-upsell">
              <p>{t('Kadın veya Erkek filtresi Gold üyelerine özeldir.')}</p>
              <button type="button" className="text-link" onClick={() => navigate('gold')}>
                {t('Gold’u incele')}
              </button>
            </div>
          )}
        </Choices>
        <p className="match-both">
          {t('Tercihler iki taraf için de uygulanır; geniş seçimler daha fazla eşleşme sunar.')}
        </p>
        <div className="match-actions">
          <Button
            type="button"
            variant="ghost"
            icon={RotateCcw}
            disabled={waiting}
            onClick={() => setForm(openFilters)}
          >
            {t('Filtreleri sıfırla')}
          </Button>
          <Button type="submit" icon={Check} disabled={waiting}>
            {locating ? t('Bekle…') : t('Tercihleri kaydet')}
          </Button>
        </div>
      </form>
    </div>
  );
}
