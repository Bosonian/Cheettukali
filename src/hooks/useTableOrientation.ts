import { getMeta } from '../../shared/games/catalog.js';
import { useEffect, useRef, useState } from 'react';

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: 'landscape') => Promise<void>;
};

const phoneViewport =
  '(max-width: 600px) and (orientation: portrait), ' +
  '(max-width: 1000px) and (max-height: 500px) and (orientation: landscape)';

export function useTableOrientation(
  gameId: string | undefined,
  canNativeFullscreen: boolean,
  isStandalone: boolean,
) {
  const shellRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(0);
  const [needsLandscape, setNeedsLandscape] = useState(false);
  const orientation: LockableOrientation | undefined = window.screen.orientation;
  const prefersLandscape = gameId === 'rummy' || gameId === 'callbreak' || gameId === 'donkey';
  const canEnterLandscape = Boolean(
    orientation?.lock && canNativeFullscreen && document.documentElement.requestFullscreen,
  );

  useEffect(() => {
    if (gameId === 'bluff' || (gameId && getMeta(gameId)?.board)) {
      setNeedsLandscape(false);
      return;
    }
    const table = shellRef.current?.querySelector<HTMLElement>('.table-screen');
    if (gameId && !table && shellRef.current) {
      const observer = new MutationObserver(() => {
        if (shellRef.current?.querySelector('.table-screen')) setLoaded((n) => n + 1);
      });
      observer.observe(shellRef.current, { childList: true, subtree: true });
      return () => observer.disconnect();
    }
    if (!gameId || !table) {
      setNeedsLandscape(false);
      return;
    }

    const portraitPhone = window.matchMedia('(max-width: 600px) and (orientation: portrait)');
    const measure = () => {
      const hand = table.querySelector('.hand-dock');
      if (!hand) return;
      const requiredHeight =
        hand.getBoundingClientRect().bottom - table.getBoundingClientRect().top + table.scrollTop;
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
  }, [gameId, prefersLandscape, loaded]);

  useEffect(() => {
    if (!gameId || !orientation?.lock || (!isStandalone && !document.fullscreenElement)) return;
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
  }, [isStandalone, gameId, needsLandscape, orientation, prefersLandscape]);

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
      const wasFullscreen = !!document.fullscreenElement;
      try {
        if (!wasFullscreen) {
          await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        }
        await orientation?.lock?.('landscape');
      } catch {
        if (!wasFullscreen && document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      }
    },
  };
}
