/**
 * Robust Google Analytics 4 (GA4) + optional Cloudflare Web Analytics telemetry for Turup (turup.app).
 *
 * Configure via environment variables at build time (Cloudflare Workers / Vite):
 *   - VITE_GA_MEASUREMENT_ID=G-XXXXXXXXXX
 *   - VITE_CF_ANALYTICS_TOKEN=<optional-cloudflare-web-analytics-token>
 *
 * Safe no-op when unconfigured (no broken requests, no console errors, zero offline impact).
 */

export type TurupAnalyticsEvent =
  | 'turup_geo_detected'
  | 'turup_locale_changed'
  | 'turup_game_selected'
  | 'turup_room_created'
  | 'turup_room_joined'
  | 'turup_solo_started'
  | 'turup_pass_play_started'
  | 'turup_match_started'
  | 'turup_round_completed'
  | 'turup_match_completed'
  | 'turup_invite_shared'
  | 'turup_fullscreen_toggled'
  | 'turup_install_guide_opened'
  | 'turup_pwa_install_prompted'
  | 'turup_pwa_installed'
  | 'turup_rules_opened'
  | 'turup_ad_impression';

export interface AnalyticsRecord {
  ts: number;
  event: string;
  params: Record<string, string | number | boolean>;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __TURUP_GA_ID__?: string;
    __TURUP_ANALYTICS_LOG__?: AnalyticsRecord[];
  }
}

function getGaMeasurementId(): string {
  const fromEnv = (import.meta.env.VITE_GA_MEASUREMENT_ID ?? '').trim();
  if (fromEnv.startsWith('G-')) return fromEnv;
  if (typeof window !== 'undefined' && window.__TURUP_GA_ID__?.startsWith('G-')) {
    return window.__TURUP_GA_ID__.trim();
  }
  if (typeof document !== 'undefined') {
    const meta = document.querySelector('meta[name="turup-ga-id"]')?.getAttribute('content')?.trim() ?? '';
    if (meta.startsWith('G-')) return meta;
  }
  return '';
}

function getCloudflareAnalyticsToken(): string {
  return (import.meta.env.VITE_CF_ANALYTICS_TOKEN ?? '').trim();
}

export function isAnalyticsEnabled(): boolean {
  return getGaMeasurementId().length > 0;
}

export function detectDevicePlatform(): 'android_pwa' | 'ios_pwa' | 'android_web' | 'ios_web' | 'desktop_pwa' | 'desktop_web' {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'desktop_web';
  const ua = navigator.userAgent || '';
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const isIOS = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);

  if (isIOS) return isStandalone ? 'ios_pwa' : 'ios_web';
  if (isAndroid) return isStandalone ? 'android_pwa' : 'android_web';
  return isStandalone ? 'desktop_pwa' : 'desktop_web';
}

import { applyGoogleConsentDefault } from './consent.js';

let initialized = false;

export function initAnalytics(requiresExplicitConsent = true): void {
  if (initialized || typeof window === 'undefined' || typeof document === 'undefined') return;
  initialized = true;

  // Set Google Consent Mode v2 default BEFORE gtag config/script runs
  applyGoogleConsentDefault(requiresExplicitConsent);

  const gaId = getGaMeasurementId();
  if (gaId) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
    window.gtag('js', new Date());
    window.gtag('config', gaId, {
      send_page_view: false,
      anonymize_ip: true,
      allow_google_signals: true,
      custom_map: {
        dimension1: 'turup_locale',
        dimension2: 'turup_region',
        dimension3: 'turup_platform',
      },
    });
    window.gtag('set', 'user_properties', {
      turup_platform: detectDevicePlatform(),
    });

    if (!document.querySelector('script[data-turup-ga4="true"]')) {
      const script = document.createElement('script');
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
      script.dataset.turupGa4 = 'true';
      document.head.appendChild(script);
    }
  }

  const cfToken = getCloudflareAnalyticsToken();
  if (cfToken && !document.querySelector('script[data-turup-cf-beacon="true"]')) {
    const cfScript = document.createElement('script');
    cfScript.defer = true;
    cfScript.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    cfScript.setAttribute('data-cf-beacon', JSON.stringify({ token: cfToken }));
    cfScript.dataset.turupCfBeacon = 'true';
    document.head.appendChild(cfScript);
  }
}

export function setAnalyticsUserContext(props: {
  locale?: string;
  region?: string | null;
}): void {
  if (typeof window === 'undefined') return;
  initAnalytics();
  const payload: Record<string, string> = {
    turup_platform: detectDevicePlatform(),
  };
  if (props.locale) payload.turup_locale = props.locale;
  if (props.region) payload.turup_region = props.region;

  if (typeof window.gtag === 'function') {
    try {
      window.gtag('set', 'user_properties', payload);
    } catch {
      // ignore
    }
  }
}

export function trackEvent(
  event: TurupAnalyticsEvent,
  params: Record<string, string | number | boolean | null | undefined> = {}
): void {
  if (typeof window === 'undefined') return;
  initAnalytics();

  const cleanParams: Record<string, string | number | boolean> = {
    platform: detectDevicePlatform(),
  };
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && v !== undefined) {
      cleanParams[k] = v;
    }
  }

  // Keep a small in-memory debug trail (last 50 events) for easy QA verification
  const log = (window.__TURUP_ANALYTICS_LOG__ = window.__TURUP_ANALYTICS_LOG__ || []);
  log.push({ ts: Date.now(), event, params: cleanParams });
  if (log.length > 50) log.shift();

  if (typeof window.gtag === 'function') {
    try {
      window.gtag('event', event, cleanParams);
    } catch {
      // ignore
    }
  }
}

export function trackScreenView(
  screen: 'home' | 'lobby' | 'table',
  meta: { gameId?: string; mode?: string; locale?: string } = {}
): void {
  if (typeof window === 'undefined') return;
  initAnalytics();

  const path = meta.gameId ? `/${screen}/${meta.gameId}` : `/${screen}`;
  const title =
    screen === 'home'
      ? 'Turup — Home'
      : screen === 'lobby'
        ? `Turup — Lobby (${meta.gameId ?? 'card-game'})`
        : `Turup — Table (${meta.gameId ?? 'card-game'})`;

  const params: Record<string, string> = {
    page_path: path,
    page_title: title,
    screen_name: screen,
    platform: detectDevicePlatform(),
  };
  if (meta.gameId) params.game_id = meta.gameId;
  if (meta.mode) params.play_mode = meta.mode;
  if (meta.locale) params.turup_locale = meta.locale;

  const log = (window.__TURUP_ANALYTICS_LOG__ = window.__TURUP_ANALYTICS_LOG__ || []);
  log.push({ ts: Date.now(), event: 'page_view', params });
  if (log.length > 50) log.shift();

  if (typeof window.gtag === 'function') {
    try {
      window.gtag('event', 'page_view', params);
    } catch {
      // ignore
    }
  }
}
