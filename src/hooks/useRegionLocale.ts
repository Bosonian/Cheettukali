import { useCallback, useEffect, useState } from 'react';
import {
  REGION_PROFILES,
  RegionLocale,
  RegionProfile,
  inferLocaleFromNavigator,
} from '../../shared/regions.js';

const LOCALE_STORAGE_KEY = 'turup_region_locale';

function readSavedLocale(): RegionLocale | null {
  try {
    const val = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (val && val in REGION_PROFILES) return val as RegionLocale;
  } catch {
    // ignore
  }
  return null;
}

export function useRegionLocale() {
  const [locale, setLocaleState] = useState<RegionLocale>(() => {
    const saved = readSavedLocale();
    if (saved) return saved;
    const fromPhone = inferLocaleFromNavigator(
      typeof navigator !== 'undefined' ? navigator.language : null
    );
    return fromPhone ?? 'en';
  });
  const [detectedRegion, setDetectedRegion] = useState<string | null>(null);
  const [detectedCountry, setDetectedCountry] = useState<string | null>(null);

  useEffect(() => {
    // Only auto-apply IP geo suggestion if the user hasn't manually picked a language
    const alreadySaved = readSavedLocale();
    let cancelled = false;

    fetch('/api/geo')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            country?: string | null;
            region?: string | null;
            suggestedLocale?: RegionLocale | null;
          } | null
        ) => {
          if (cancelled || !data) return;
          if (data.country) setDetectedCountry(data.country);
          if (data.region) setDetectedRegion(data.region);
          if (!alreadySaved && data.suggestedLocale && data.suggestedLocale in REGION_PROFILES) {
            setLocaleState(data.suggestedLocale);
          }
        }
      )
      .catch(() => {
        // Offline — phone language / English fallback already active
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const setLocale = useCallback((next: RegionLocale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const profile: RegionProfile = REGION_PROFILES[locale];

  return { locale, profile, detectedRegion, detectedCountry, setLocale };
}
