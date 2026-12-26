import { destinationFor } from './navigation';
import type { PageId } from './types';
import { t } from './i18n';

// Screens that only make sense inside a live session have no address of their own.
const transient: PageId[] = ['home', 'matching', 'call', 'summary'];
const pages: Record<Exclude<PageId, 'home' | 'matching' | 'call' | 'summary'>, true> = {
  login: true,
  signup: true,
  install: true,
  cancel: true,
  withdraw: true,
  swipe: true,
  friends: true,
  history: true,
  credits: true,
  gold: true,
  profile: true,
  preferences: true,
  'matching-preferences': true,
  privacy: true,
  terms: true,
  community: true,
  cookies: true,
  payments: true,
  imprint: true,
  security: true,
  blocked: true,
  delete: true,
  help: true,
  invite: true,
  admin: true,
};
/** Readable without an account. */
export const publicPages: PageId[] = [
  'install',
  'cancel',
  'withdraw',
  'privacy',
  'terms',
  'community',
  'cookies',
  'payments',
  'imprint',
  'security',
];
export const pathFor = (page: PageId) => (transient.includes(page) ? '/' : '/' + page);
export function pageFromPath(path = location.pathname): PageId {
  const id = path.replace(/^\/+|\/+$/g, '');
  return Object.hasOwn(pages, id) ? (id as PageId) : 'home';
}
export function titleFor(page: PageId) {
  const label =
    page === 'login'
      ? 'Giriş yap'
      : page === 'signup'
        ? 'Hesap oluştur'
        : transient.includes(page)
          ? null
          : destinationFor(page)?.label;
  return label
    ? 'Vateapp — ' + t(label)
    : 'Vateapp — ' + t('Bir merhaba,') + ' ' + t('bir kıvılcım.');
}
