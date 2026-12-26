import { useEffect, useRef } from 'react';
import { playSound, setRing, setSoundsEnabled, unlockSounds } from '../sound';
import { useApp } from '../state/AppContext';

/** Rings while calling, searching or being called, and marks the start and end of a call. */
export function useSounds() {
  const { state, page, loading } = useApp();
  const enabled = state.data.preferences.sounds !== false;
  const callId = state.call?.id ?? null;
  const direction = state.callInvite?.direction;
  const ring = callId
    ? null
    : direction === 'incoming'
      ? 'incoming'
      : direction === 'outgoing' || page === 'matching'
        ? 'calling'
        : null;
  useEffect(unlockSounds, []);
  useEffect(() => setSoundsEnabled(enabled), [enabled]);
  useEffect(() => {
    setRing(ring);
    return () => setRing(null);
  }, [ring]);
  // The first loaded state is not an event: reloading during a call stays silent.
  const previous = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (loading) return;
    if (previous.current !== undefined && previous.current !== callId)
      playSound(callId ? 'matched' : 'ended');
    previous.current = callId;
  }, [callId, loading]);
}
