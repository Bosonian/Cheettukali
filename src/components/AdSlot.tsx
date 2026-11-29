import React, { useEffect, useRef } from 'react';
import { ADSENSE_CONFIG, AdPlacement, isAdSenseEnabled } from '../config/ads.js';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

interface AdSlotProps {
  placement: AdPlacement;
  compact?: boolean;
}

let scriptInjected = false;

function ensureAdSenseScript(client: string): void {
  if (scriptInjected || typeof document === 'undefined') return;
  if (document.querySelector('script[data-cheettukali-adsense="true"]')) {
    scriptInjected = true;
    return;
  }
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  script.dataset.cheettukaliAdsense = 'true';
  document.head.appendChild(script);
  scriptInjected = true;
}

/**
 * Graceful, non-intrusive AdSense container.
 * - Renders nothing until VITE_ADSENSE_CLIENT is configured (no ugly placeholder boxes).
 * - Never shown during active trick play; only placed on Home, Lobby, and Round Summary.
 * - Automatically hidden when offline.
 */
export const AdSlot: React.FC<AdSlotProps> = ({ placement, compact = false }) => {
  const pushedRef = useRef(false);
  const slotId = ADSENSE_CONFIG.slots[placement];
  const online = typeof navigator === 'undefined' ? true : navigator.onLine;
  const shouldRender = isAdSenseEnabled() && Boolean(slotId) && online;

  useEffect(() => {
    if (!shouldRender || pushedRef.current) return;
    ensureAdSenseScript(ADSENSE_CONFIG.client);
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
      pushedRef.current = true;
    } catch {
      // Ad blocker or pending script load — fail gracefully without affecting gameplay
    }
  }, [shouldRender]);

  if (!shouldRender) return null;

  return (
    <aside
      className={`ad-slot-shell ${compact ? 'ad-slot-compact' : ''}`}
      aria-label="Sponsored advertisement"
    >
      <div className="ad-slot-label">Sponsored</div>
      <ins
        className="adsbygoogle"
        style={{ display: 'block', minHeight: compact ? 60 : 90 }}
        data-ad-client={ADSENSE_CONFIG.client}
        data-ad-slot={slotId}
        data-ad-format={compact ? 'horizontal' : 'auto'}
        data-full-width-responsive="true"
      />
    </aside>
  );
};
