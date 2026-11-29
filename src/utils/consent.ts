/**
 * EU / EEA / UK / Switzerland GDPR & Google Consent Mode v2 manager for Turup (turup.app).
 * - Automatically detects EEA/UK/CH countries via Cloudflare /api/geo country code.
 * - Defaults ad & analytics cookies to 'denied' for EU/UK/CH until explicit user choice.
 * - Exposes equal-prominence "Accept All", "Essential Only", and granular preferences.
 */

export const EEA_UK_CH_COUNTRIES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR',
  'DE', 'GR', 'HU', 'IS', 'IE', 'IT', 'LV', 'LI', 'LT', 'LU',
  'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  'GB', 'CH',
]);

export interface CookieConsent {
  essential: true;
  analytics: boolean;
  ads: boolean;
  updatedAt: number;
  version: 1;
}

const CONSENT_STORAGE_KEY = 'turup_cookie_consent_v1';

export function isEuConsentCountry(countryCode: string | null | undefined): boolean {
  if (!countryCode) return false;
  return EEA_UK_CH_COUNTRIES.has(countryCode.trim().toUpperCase());
}

export function getSavedConsent(): CookieConsent | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookieConsent>;
    if (typeof parsed.analytics === 'boolean' && typeof parsed.ads === 'boolean') {
      return {
        essential: true,
        analytics: parsed.analytics,
        ads: parsed.ads,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
        version: 1,
      };
    }
  } catch {
    // ignore corrupted storage
  }
  return null;
}

export function saveConsent(analytics: boolean, ads: boolean): CookieConsent {
  const next: CookieConsent = {
    essential: true,
    analytics,
    ads,
    updatedAt: Date.now(),
    version: 1,
  };
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  applyGoogleConsentUpdate(next);
  return next;
}

export function ensureGtagStub(): void {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag() {
      // Google Tag / GTM requires the native `arguments` object in dataLayer
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer?.push(arguments);
    };
  }
}

/**
 * Sets Google Consent Mode v2 default state BEFORE GA4 / AdSense tags run.
 * In EU/UK/CH (or when user explicitly opted out), defaults to denied.
 */
export function applyGoogleConsentDefault(requiresExplicitConsent: boolean): void {
  if (typeof window === 'undefined') return;
  ensureGtagStub();
  const saved = getSavedConsent();
  const analyticsGranted = saved ? saved.analytics : !requiresExplicitConsent;
  const adsGranted = saved ? saved.ads : !requiresExplicitConsent;

  try {
    window.gtag?.('consent', 'default', {
      ad_storage: adsGranted ? 'granted' : 'denied',
      ad_user_data: adsGranted ? 'granted' : 'denied',
      ad_personalization: adsGranted ? 'granted' : 'denied',
      analytics_storage: analyticsGranted ? 'granted' : 'denied',
      functionality_storage: 'granted',
      security_storage: 'granted',
      wait_for_update: requiresExplicitConsent && !saved ? 500 : 0,
    });
  } catch {
    // ignore
  }
}

export function applyGoogleConsentUpdate(consent: CookieConsent): void {
  if (typeof window === 'undefined') return;
  ensureGtagStub();
  try {
    window.gtag?.('consent', 'update', {
      ad_storage: consent.ads ? 'granted' : 'denied',
      ad_user_data: consent.ads ? 'granted' : 'denied',
      ad_personalization: consent.ads ? 'granted' : 'denied',
      analytics_storage: consent.analytics ? 'granted' : 'denied',
      functionality_storage: 'granted',
      security_storage: 'granted',
    });

    // Signal AdSense non-personalized preference when ads personalization is declined
    const win = window as Window & { adsbygoogle?: Array<Record<string, unknown>> & { requestNonPersonalizedAds?: number } };
    if (win.adsbygoogle) {
      win.adsbygoogle.requestNonPersonalizedAds = consent.ads ? 0 : 1;
    }
  } catch {
    // ignore
  }
}
