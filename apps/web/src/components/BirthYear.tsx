import { Cake, X } from 'lucide-react';
import { api } from '../api';
import { t } from '../i18n';
import { useApp } from '../state/AppContext';
import { IconButton } from './ui';

/** Null removes the year, and with it the person's own age range. */
export const saveBirthYear = (year: number | null) =>
  year ? api('/birth-year', 'PUT', { year }) : api('/birth-year', 'DELETE');

export function BirthYearField({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (year: number | null) => void;
}) {
  const newest = new Date().getFullYear() - 18;
  return (
    <label className="field">
      {t('Doğum yılın (isteğe bağlı)')}
      <select
        name="birth-year"
        autoComplete="bday-year"
        value={value ?? ''}
        onChange={(e) => onChange(Number(e.target.value) || null)}
      >
        <option value="">{t('Belirtmek istemiyorum')}</option>
        {Array.from({ length: 82 }, (_, i) => newest - i).map((year) => (
          <option key={year}>{year}</option>
        ))}
      </select>
      <small>{t('Kartında ve görüşmede yalnız yaşın görünür, yılın görünmez.')}</small>
    </label>
  );
}

/** Asks accounts from before ages existed, until they answer or close it. */
export function BirthYearCard() {
  const { state, busy, navigate, dispatch } = useApp();
  // Undefined means an older server that does not know ages yet.
  if (state.data.birthYear !== null || state.data.preferences.ageAsked) return null;
  return (
    <section className="panel age-note sm:col-span-2" aria-label={t('Yaşını ekle')}>
      <button type="button" disabled={busy} onClick={() => navigate('matching-preferences')}>
        <span className="note-emblem">
          <Cake size={22} />
        </span>
        <span>
          <strong>{t('Yaşını ekle')}</strong>
          <small>{t('Yaş aralığı seçenler de seninle eşleşebilsin.')}</small>
        </span>
      </button>
      <IconButton
        icon={X}
        label={t('Bir daha sorma')}
        disabled={busy}
        onClick={() => void dispatch({ type: 'PREFERENCES', patch: { ageAsked: true } })}
      />
    </section>
  );
}
