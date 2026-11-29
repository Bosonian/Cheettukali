import React from 'react';
import { MobilePlatform } from '../hooks/usePwaInstall.js';

interface InstallAppBannerProps {
  platform: MobilePlatform;
  hasNativePrompt: boolean;
  onInstall: () => void;
  onOpenPlatformGuide: (tab: 'android' | 'ios') => void;
  onDismiss: () => void;
}

export const InstallAppBanner: React.FC<InstallAppBannerProps> = ({
  platform,
  hasNativePrompt,
  onInstall,
  onOpenPlatformGuide,
  onDismiss,
}) => {
  const isIos = platform === 'ios';

  return (
    <section className="install-smart-banner" aria-label="Install Turup App">
      <div className="install-smart-left">
        <img
          src="/icons/icon-192.png"
          alt="Turup"
          className="install-banner-icon"
          width={42}
          height={42}
        />
        <div className="install-smart-copy">
          <div className="install-smart-title">
            {isIos
              ? 'Get Turup Full-Screen on iPhone'
              : hasNativePrompt
                ? 'Install Turup App (1 Tap)'
                : 'Install Turup for Full-Screen Play'}
          </div>
          <div className="install-smart-sub">
            {isIos
              ? 'Add to Home Screen — hides Safari bar & works offline'
              : 'Zero Play Store download • Instant Home Screen icon & offline AI'}
          </div>
        </div>
      </div>

      <div className="install-smart-actions">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={isIos ? () => onOpenPlatformGuide('ios') : onInstall}
        >
          {isIos ? '🍎 Add to iPhone' : hasNativePrompt ? '📲 Install Now' : '🤖 Android Guide'}
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm install-dismiss-btn"
          onClick={onDismiss}
          aria-label="Dismiss install banner"
          title="Dismiss"
        >
          ✕
        </button>
      </div>
    </section>
  );
};
