/**
 * Google AdSense Display + AdSense H5 Games (adBreak) configuration for Turup (turup.app).
 * Completely dormant & invisible until VITE_ADSENSE_CLIENT (ca-pub-...) is configured
 * in Cloudflare build environment variables after domain approval.
 */

export const ADSENSE_CONFIG = {
  client: (import.meta.env.VITE_ADSENSE_CLIENT ?? 'ca-pub-5991349975228396').trim(),
  slots: {
    home: (import.meta.env.VITE_ADSENSE_SLOT_HOME ?? '').trim(),
    lobby: (import.meta.env.VITE_ADSENSE_SLOT_LOBBY ?? '').trim(),
    roundSummary: (import.meta.env.VITE_ADSENSE_SLOT_ROUND ?? '').trim(),
  },
} as const;

export type AdPlacement = keyof typeof ADSENSE_CONFIG.slots;

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
    adBreak?: (opts: Record<string, unknown>) => void;
    adConfig?: (opts: Record<string, unknown>) => void;
  }
}

export function isAdSenseEnabled(): boolean {
  return ADSENSE_CONFIG.client.startsWith('ca-pub-');
}

import { getSavedConsent } from '../utils/consent.js';

let scriptLoaded = false;

export function ensureAdSenseScript(): void {
  if (!isAdSenseEnabled() || scriptLoaded || typeof document === 'undefined') return;
  if (document.querySelector('script[data-turup-adsense="true"]')) {
    scriptLoaded = true;
    return;
  }
  const saved = getSavedConsent();
  const win = window as Window & { adsbygoogle?: Array<Record<string, unknown>> & { requestNonPersonalizedAds?: number } };
  win.adsbygoogle = win.adsbygoogle || [];
  if (saved && !saved.ads) {
    win.adsbygoogle.requestNonPersonalizedAds = 1;
  }
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ADSENSE_CONFIG.client)}`;
  script.dataset.turupAdsense = 'true';
  document.head.appendChild(script);
  scriptLoaded = true;

  // Initialize H5 Games adConfig bridge safely if available
  window.adsbygoogle = window.adsbygoogle || [];
  if (typeof window.adConfig === 'function') {
    try {
      window.adConfig({ preloadAdBreaks: 'on', sound: 'off' });
    } catch {
      // ignore
    }
  }
}

/**
 * Fires a graceful, skippable Google H5 Games interstitial ONLY between finished matches.
 * Immediately invokes `onContinue()` if ads are unconfigured, blocked, or offline.
 */
export function showBetweenMatchAd(onContinue: () => void): void {
  if (
    !isAdSenseEnabled() ||
    typeof window === 'undefined' ||
    !navigator.onLine ||
    typeof window.adBreak !== 'function'
  ) {
    onContinue();
    return;
  }

  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    onContinue();
  };

  // Failsafe timeout so a slow ad network NEVER stalls a player
  const guard = window.setTimeout(done, 1500);
  try {
    window.adBreak({
      type: 'next',
      name: 'between_matches',
      afterAd: () => {
        window.clearTimeout(guard);
        done();
      },
      adBreakDone: () => {
        window.clearTimeout(guard);
        done();
      },
    });
  } catch {
    window.clearTimeout(guard);
    done();
  }
}
