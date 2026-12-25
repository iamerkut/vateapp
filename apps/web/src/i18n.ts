import { messages } from './i18n/index';

export type Locale = 'tr' | 'de' | 'en';
export const LOCALES: { id: Locale; label: string }[] = [
  { id: 'tr', label: 'Türkçe' },
  { id: 'de', label: 'Deutsch' },
  { id: 'en', label: 'English' },
];
const KEY = 'anrufix.locale';
function stored(): Locale {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'de' || value === 'en' ? value : 'tr';
  } catch {
    return 'tr';
  }
}
let current: Locale = stored();
if (typeof document !== 'undefined') document.documentElement.lang = current;

export const getLocale = () => current;
/** BCP 47 tag for Intl/Date formatting. */
export const localeTag = () => ({ tr: 'tr-TR', de: 'de-DE', en: 'en-GB' })[current];

/** Translates Turkish source text; untranslated text falls back to Turkish. `{name}` placeholders are filled from `vars`. */
export function t(text: string, vars?: Record<string, string | number>) {
  let out = current === 'tr' ? text : (messages[current][text] ?? text);
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return out;
}

/** Like `t`, for short Turkish words whose translation depends on context (catalog key `context|text`). */
export function tc(context: string, text: string, vars?: Record<string, string | number>) {
  if (current === 'tr') return t(text, vars);
  const key = context + '|' + text;
  return t(key in messages[current] ? key : text, vars);
}

export function setLocale(locale: Locale) {
  if (locale === current) return;
  try {
    localStorage.setItem(KEY, locale);
  } catch {}
  location.reload();
}
