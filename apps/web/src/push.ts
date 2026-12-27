import { api } from './api';
import { t } from './i18n';
import { native } from './native';

export type PushStatus = 'unsupported' | 'ios-install' | 'denied' | 'inactive' | 'active' | 'app';

function supported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** iOS only exposes Web Push to web apps added to the Home Screen. */
function iosBrowserTab() {
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return ios && !matchMedia('(display-mode: standalone)').matches;
}

function applicationServerKey(value: string) {
  const padded = value.padEnd(value.length + ((4 - (value.length % 4)) % 4), '=');
  const bytes = Uint8Array.from(atob(padded.replace(/-/g, '+').replace(/_/g, '/')), (character) =>
    character.charCodeAt(0),
  );
  return bytes.buffer;
}

export async function pushStatus(): Promise<PushStatus> {
  if (native) return 'app';
  if (!supported()) return iosBrowserTab() ? 'ios-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ? 'active' : 'inactive';
}

export async function enablePush(publicKey: string) {
  if (!supported()) throw new Error(t('Bu tarayıcı Web Push bildirimlerini desteklemiyor.'));
  if (!publicKey) throw new Error(t('Push bildirimleri sunucuda yapılandırılmadı.'));
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error(t('Bildirim izni verilmedi.'));
  const registration = await navigator.serviceWorker.register('/sw.js');
  const current = await registration.pushManager.getSubscription();
  const subscription =
    current ||
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey(publicKey),
    }));
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth)
    throw new Error(t('Push aboneliği oluşturulamadı.'));
  await api('/push/subscriptions', 'POST', {
    endpoint: json.endpoint,
    keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
  });
}

export async function disablePush() {
  if (!supported()) return;
  const registration = await navigator.serviceWorker.getRegistration('/');
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  await api('/push/subscriptions', 'DELETE', { endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}
