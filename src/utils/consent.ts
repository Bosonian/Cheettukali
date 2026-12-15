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

  return next;
}
