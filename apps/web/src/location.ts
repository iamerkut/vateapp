import { Capacitor } from '@capacitor/core';
import { api } from './api';
import { t } from './i18n';

const STALE_MS = 3600000;
const coarse = (degrees: number) => Math.round(degrees * 100) / 100;

/** Mobile networks and Wi-Fi are quick and enough; phones without that service fall back to GPS. */
function position(gps = false): Promise<GeolocationPosition> {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation)
      return reject(new Error(t('Bu cihaz konum bilgisini desteklemiyor.')));
    navigator.geolocation.getCurrentPosition(
      resolve,
      (e) => {
        if (e.code !== e.PERMISSION_DENIED && !gps) return resolve(position(true));
        reject(
          new Error(
            e.code === e.PERMISSION_DENIED
              ? t('Konum izni kapalı. Cihazının veya tarayıcının ayarlarından Vateapp için aç.')
              : t('Konumun alınamadı. Konum servisinin açık olduğunu kontrol edip tekrar dene.'),
          ),
        );
      },
      { enableHighAccuracy: gps, timeout: gps ? 20000 : 8000, maximumAge: 600000 },
    );
  });
}
/** Asks for permission if needed. The exact position never leaves the device. */
export async function shareLocation() {
  const { coords } = await position();
  await api('/location', 'PUT', { lat: coarse(coords.latitude), lon: coarse(coords.longitude) });
}
/** Follows someone who already shares their location, without ever showing a permission prompt. */
export async function refreshLocation(locatedAt?: string | null) {
  if (!locatedAt || Date.now() - new Date(locatedAt).getTime() < STALE_MS) return;
  try {
    // Android's web view does not report the app's permission here.
    if (Capacitor.getPlatform() !== 'android') {
      const { state } = await navigator.permissions.query({ name: 'geolocation' });
      if (state !== 'granted') return;
    }
    await shareLocation();
  } catch {
    // The last shared place stays in use.
  }
}
