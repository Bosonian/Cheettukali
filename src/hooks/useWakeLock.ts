import { useEffect } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release(): Promise<void>;
}

/**
 * Keeps mobile phone screens awake while seated at an active card table.
 * Gracefully no-ops on unsupported browsers.
 */
export function useWakeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;

    let sentinel: WakeLockSentinelLike | null = null;
    let disposed = false;

    const requestLock = async () => {
      if (disposed || document.visibilityState !== 'visible') return;
      try {
        const nav = navigator as unknown as {
          wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> };
        };
        sentinel = (await nav.wakeLock?.request('screen')) ?? null;
      } catch {
        // Browser may deny wake lock if battery saver is active; ignore silently
      }
    };

    void requestLock();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void requestLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (sentinel && !sentinel.released) {
        void sentinel.release().catch(() => {});
      }
    };
  }, [enabled]);
}
