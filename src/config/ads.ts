/**
 * Environment-driven Google AdSense configuration.
 * Ads remain completely invisible until VITE_ADSENSE_CLIENT (ca-pub-...) is set
 * in your Cloudflare build environment variables after domain approval.
 */

export const ADSENSE_CONFIG = {
  client: (import.meta.env.VITE_ADSENSE_CLIENT ?? '').trim(),
  slots: {
    home: (import.meta.env.VITE_ADSENSE_SLOT_HOME ?? '').trim(),
    lobby: (import.meta.env.VITE_ADSENSE_SLOT_LOBBY ?? '').trim(),
    roundSummary: (import.meta.env.VITE_ADSENSE_SLOT_ROUND ?? '').trim(),
  },
} as const;

export type AdPlacement = keyof typeof ADSENSE_CONFIG.slots;

export function isAdSenseEnabled(): boolean {
  return ADSENSE_CONFIG.client.startsWith('ca-pub-');
}
