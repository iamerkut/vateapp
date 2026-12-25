import { localeTag } from './i18n';

export type PackageId = 'small' | 'medium' | 'large';
export const money = (value: number, currency = 'TRY') =>
  new Intl.NumberFormat(localeTag(), {
    style: 'currency',
    currency: currency.toUpperCase(),
  }).format(value);
export const formatTime = (seconds: number) =>
  Math.floor(Math.max(0, seconds) / 60)
    .toString()
    .padStart(2, '0') +
  ':' +
  (Math.floor(Math.max(0, seconds)) % 60).toString().padStart(2, '0');
