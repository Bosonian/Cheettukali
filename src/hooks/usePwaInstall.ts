import { useCallback, useEffect, useMemo, useState } from 'react';
import { trackEvent } from '../utils/analytics.js';

export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type MobilePlatform = 'android' | 'ios' | 'desktop';
export type BrowserFlavor = 'safari' | 'chrome' | 'inapp' | 'other';

const DISMISS_STORAGE_KEY = 'turup_install_banner_dismissed_until';

function detectPlatformInfo(): {
  platform: MobilePlatform;
  browser: BrowserFlavor;
  isStandalone: boolean;
} {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { platform: 'desktop', browser: 'other', isStandalone: false };
  }
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  const isInApp = /FBAN|FBAV|Instagram|WhatsApp|Line|Twitter|Snapchat|WebView|wv\)/i.test(ua);
  let browser: BrowserFlavor = 'other';
  if (isInApp) {
    browser = 'inapp';
  } else if (isIOS) {
    browser = /CriOS|FxiOS|EdgiOS/i.test(ua) ? 'chrome' : 'safari';
  } else if (/Chrome|Chromium|Edg/i.test(ua)) {
    browser = 'chrome';
  } else if (/Safari/i.test(ua)) {
    browser = 'safari';
  }

  return {
    platform: isIOS ? 'ios' : isAndroid ? 'android' : 'desktop',
    browser,
    isStandalone,
  };
}

export function usePwaInstall() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [info, setInfo] = useState(detectPlatformInfo);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [guideInitialTab, setGuideInitialTab] = useState<'android' | 'ios'>(() =>
    detectPlatformInfo().platform === 'ios' ? 'ios' : 'android'
  );
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => {
    try {
      const until = Number(localStorage.getItem(DISMISS_STORAGE_KEY) || '0');
      return until > Date.now();
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      setInstallPrompt(null);
      setShowGuideModal(false);
      setInfo((prev) => ({ ...prev, isStandalone: true }));
      trackEvent('turup_pwa_installed', { os: info.platform });
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [info.platform]);

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
    try {
      // Hide banner for 5 days so we never annoy returning players
      localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now() + 5 * 24 * 60 * 60 * 1000));
    } catch {
      // ignore
    }
  }, []);

  const openInstallGuide = useCallback(
    (preferredTab?: 'android' | 'ios') => {
      const tab = preferredTab ?? (info.platform === 'ios' ? 'ios' : 'android');
      setGuideInitialTab(tab);
      setShowGuideModal(true);
      trackEvent('turup_install_guide_opened', { os: tab, actual_platform: info.platform });
    },
    [info.platform]
  );

  const triggerInstall = useCallback(async () => {
    if (installPrompt) {
      trackEvent('turup_pwa_install_prompted', { os: info.platform, native: true });
      try {
        await installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setInstallPrompt(null);
        }
        return;
      } catch {
        // Fallback to visual guide
      }
    }
    openInstallGuide(info.platform === 'ios' ? 'ios' : 'android');
  }, [installPrompt, info.platform, openInstallGuide]);

  const shouldShowBanner = useMemo(() => {
    if (info.isStandalone || bannerDismissed) return false;
    // Show smart install bar on mobile (Android/iOS) or when native install prompt is available on desktop
    return info.platform === 'android' || info.platform === 'ios' || installPrompt !== null;
  }, [info.isStandalone, info.platform, bannerDismissed, installPrompt]);

  return {
    platform: info.platform,
    browser: info.browser,
    isStandalone: info.isStandalone,
    hasNativePrompt: installPrompt !== null,
    shouldShowBanner,
    showGuideModal,
    guideInitialTab,
    openInstallGuide,
    closeInstallGuide: () => setShowGuideModal(false),
    triggerInstall,
    dismissBanner,
  };
}
