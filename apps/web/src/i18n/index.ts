import app from './app';
import authHome from './auth-home';
import callPeople from './call-people';
import settings from './settings';
import walletAdmin from './wallet-admin';
import help from './help';
import social from './social';
import publicPages from './public';
import swipe from './swipe';
import age from './age';
import talk from './talk';
import vateHour from './vate-hour';

export type Catalog = { de: Record<string, string>; en: Record<string, string> };
const parts: Catalog[] = [
  app,
  authHome,
  callPeople,
  settings,
  walletAdmin,
  help,
  social,
  publicPages,
  swipe,
  age,
  talk,
  vateHour,
];
export const messages: Catalog = {
  de: Object.assign({}, ...parts.map((p) => p.de)),
  en: Object.assign({}, ...parts.map((p) => p.en)),
};
