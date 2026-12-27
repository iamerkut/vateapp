import { useEffect, useState } from 'react';
import { native } from './native';

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};
// The browser fires this once, possibly before React mounts.
let deferred: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((fn) => fn());
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferred = event as InstallPrompt;
  changed();
});
window.addEventListener('appinstalled', () => {
  deferred = null;
  changed();
});

/** True when opened from the home screen rather than in a browser tab. */
export const isInstalled = () =>
  native ||
  matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const platform = (): 'ios' | 'android' | 'other' => {
  const agent = navigator.userAgent;
  // iPadOS reports itself as a Mac, but no Mac has a touch screen.
  if (/iPhone|iPad|iPod/.test(agent) || (/Mac/.test(agent) && navigator.maxTouchPoints > 1))
    return 'ios';
  return /Android/.test(agent) ? 'android' : 'other';
};

export function useInstallPrompt() {
  const [, update] = useState(0);
  useEffect(() => {
    const fn = () => update((n) => n + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  if (!deferred) return null;
  return async () => {
    const event = deferred;
    if (!event) return;
    deferred = null;
    await event.prompt();
    await event.userChoice;
    changed();
  };
}
