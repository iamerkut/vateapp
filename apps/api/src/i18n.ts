import { messages } from './messages.js';

export type Locale = 'tr' | 'de' | 'en';
export function localeOf(req: any): Locale {
  const value = String(req?.headers?.['x-locale'] || '');
  return value === 'de' || value === 'en' ? value : 'tr';
}
const PREFIXES = ['Alanları kontrol et: '];
/** Translates a Turkish API message; unknown messages are returned unchanged. */
export function translate(message: unknown, locale: Locale) {
  if (typeof message !== 'string' || locale === 'tr') return message;
  const exact = messages[locale][message];
  if (exact) return exact;
  for (const prefix of PREFIXES)
    if (message.startsWith(prefix) && messages[locale][prefix])
      return messages[locale][prefix] + message.slice(prefix.length);
  return message;
}
