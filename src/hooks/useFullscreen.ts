import { useCallback, useEffect, useState } from 'react';
import { trackEvent } from '../utils/analytics.js';

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenEnabled?: boolean;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

export interface FullscreenState {
  isFullscreen: boolean;
  isStandalone: boolean;
  canNativeFullscreen: boolean;
  toggleFullscreen: (onFallbackPrompt?: () => void) => Promise<void>;
}

export function useFullscreen(): FullscreenState {
  const getIsStandalone = () => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  };

  const getIsFullscreen = () => {
    if (typeof document === 'undefined') return false;
    const doc = document as FullscreenDocument;
    return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
  };

  const getCanNativeFullscreen = () => {
    if (typeof document === 'undefined') return false;
    const doc = document as FullscreenDocument;
    const el = document.documentElement as FullscreenElement;
    return Boolean(
      (doc.fullscreenEnabled || doc.webkitFullscreenEnabled) &&
        (typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function')
    );
  };

  const [isFullscreen, setIsFullscreen] = useState<boolean>(getIsFullscreen);
  const [isStandalone, setIsStandalone] = useState<boolean>(getIsStandalone);
  const [canNativeFullscreen] = useState<boolean>(getCanNativeFullscreen);

  useEffect(() => {
    const onFsChange = () => {
      const next = getIsFullscreen();
      setIsFullscreen(next);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange as EventListener);

    const mq = window.matchMedia?.('(display-mode: standalone)');
    const onMqChange = () => setIsStandalone(getIsStandalone());
    mq?.addEventListener?.('change', onMqChange);

    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange as EventListener);
      mq?.removeEventListener?.('change', onMqChange);
    };
  }, []);

  const toggleFullscreen = useCallback(
    async (onFallbackPrompt?: () => void) => {
      const doc = document as FullscreenDocument;
      const el = document.documentElement as FullscreenElement;

      if (getIsFullscreen()) {
        try {
          if (doc.exitFullscreen) {
            await doc.exitFullscreen();
          } else if (doc.webkitExitFullscreen) {
            await doc.webkitExitFullscreen();
          }
          trackEvent('turup_fullscreen_toggled', { enabled: false });
        } catch {
          // ignore
        }
        return;
      }

      if (canNativeFullscreen) {
        try {
          if (el.requestFullscreen) {
            await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
          } else if (el.webkitRequestFullscreen) {
            await el.webkitRequestFullscreen();
          }
          trackEvent('turup_fullscreen_toggled', { enabled: true });
          return;
        } catch {
          // Fall through to iOS / install fullscreen tip
        }
      }

      // iPhone Safari does not allow arbitrary DOM fullscreen — guide user to Add to Home Screen
      onFallbackPrompt?.();
    },
    [canNativeFullscreen]
  );

  return {
    isFullscreen: isFullscreen || isStandalone,
    isStandalone,
    canNativeFullscreen,
    toggleFullscreen,
  };
}
