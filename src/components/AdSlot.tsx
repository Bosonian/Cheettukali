import React, { useEffect, useRef } from 'react';
import {
  ADSENSE_CONFIG,
  AdPlacement,
  ensureAdSenseScript,
  isAdSenseEnabled,
} from '../config/ads.js';

interface AdSlotProps {
  placement: AdPlacement;
  compact?: boolean;
}

export const AdSlot: React.FC<AdSlotProps> = ({ placement, compact = false }) => {
  const pushedRef = useRef(false);
  const slotId = ADSENSE_CONFIG.slots[placement];
  const online = typeof navigator === 'undefined' ? true : navigator.onLine;
  const shouldRender = isAdSenseEnabled() && Boolean(slotId) && online;

  useEffect(() => {
    if (!shouldRender || pushedRef.current) return;
    ensureAdSenseScript();
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
      pushedRef.current = true;
    } catch {
      // Ad blocker or pending script — fail silently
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
