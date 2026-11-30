import { useEffect, useRef, useState } from 'react';

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: 'landscape') => Promise<void>;
};

const phoneViewport = '(max-width: 600px) and (orientation: portrait), '
  + '(max-width: 1000px) and (max-height: 500px) and (orientation: landscape)';

export function useTableOrientation(
  gameId: string | undefined,
  canNativeFullscreen: boolean,
  isStandalone: boolean,
) {
  const shellRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const [needsLandscape, setNeedsLandscape] = useState(false);
  const orientation: LockableOrientation | undefined = window.screen.orientation;
  const prefersLandscape = gameId === 'rummy' || gameId === 'callbreak' || gameId === 'donkey';
  const canEnterLandscape = Boolean(
    orientation?.lock && canNativeFullscreen && document.documentElement.requestFullscreen,
  );

  useEffect(() => {
    const table = shellRef.current?.querySelector<HTMLElement>('.table-screen');
    if (!gameId || !table) {
      setNeedsLandscape(false);
      return;
    }

    const portraitPhone = window.matchMedia('(max-width: 600px) and (orientation: portrait)');
    const measure = () => {
      const hand = table.querySelector('.hand-dock');
      if (!hand) return;
      const requiredHeight = hand.getBoundingClientRect().bottom
        - table.getBoundingClientRect().top + table.scrollTop;
      // Measure against the space available before the prompt appeared.
      const availableHeight = table.clientHeight + (hintRef.current?.offsetHeight ?? 0);
      setNeedsLandscape(portraitPhone.matches && (prefersLandscape || requiredHeight > availableHeight + 1));
    };

    const observer = new ResizeObserver(measure);
    observer.observe(table);
    for (const section of table.querySelectorAll('.table-topbar, main, .action-strip, .hand-dock')) {
      observer.observe(section);
    }
    portraitPhone.addEventListener('change', measure);
    measure();
    return () => {
      observer.disconnect();
      portraitPhone.removeEventListener('change', measure);
    };
  }, [gameId, prefersLandscape]);

  useEffect(() => {
    // A launch tap can authorize fullscreen on browsers that require it for orientation lock.
    // A remote start or rejoin may have no user activation, so the table also offers a button.
    if (!prefersLandscape || !canEnterLandscape || isStandalone || document.fullscreenElement
      || !navigator.userActivation?.isActive || !window.matchMedia(phoneViewport).matches
      || !window.matchMedia('(pointer: coarse)').matches) {
      return;
    }

    const root = document.documentElement;
    const fullscreenRequest = root.requestFullscreen({ navigationUI: 'hide' });
    void fullscreenRequest.catch(() => {});
    return () => {
      void fullscreenRequest.then(async () => {
        if (document.fullscreenElement === root) await document.exitFullscreen();
      }).catch(() => {});
    };
  }, [prefersLandscape, canEnterLandscape, isStandalone]);

  useEffect(() => {
    if (!gameId || !orientation?.lock) return;
    const lockIfNeeded = () => {
      if (needsLandscape || (prefersLandscape && window.matchMedia(phoneViewport).matches)) {
        void orientation.lock?.('landscape').catch(() => {
          // Browsers can require fullscreen or allow only manual rotation.
        });
      }
    };
    lockIfNeeded();
    document.addEventListener('fullscreenchange', lockIfNeeded);
    return () => document.removeEventListener('fullscreenchange', lockIfNeeded);
  }, [gameId, needsLandscape, orientation, prefersLandscape]);

  useEffect(() => {
    if (gameId && orientation?.lock) {
      return () => orientation.unlock?.();
    }
  }, [gameId, orientation]);

  return {
    shellRef,
    hintRef,
    needsLandscape: Boolean(gameId && needsLandscape),
    canEnterLandscape,
    enterLandscape: async () => {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        }
        await orientation?.lock?.('landscape');
      } catch {
        // The rotation hint and scrollable table remain available.
      }
    },
  };
}
