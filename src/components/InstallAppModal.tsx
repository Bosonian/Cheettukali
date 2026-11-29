import React, { useEffect, useState } from 'react';
import { BrowserFlavor, MobilePlatform } from '../hooks/usePwaInstall.js';

interface InstallAppModalProps {
  initialTab: 'android' | 'ios';
  detectedPlatform: MobilePlatform;
  detectedBrowser: BrowserFlavor;
  hasNativePrompt: boolean;
  onTriggerNativeInstall: () => void;
  onClose: () => void;
}

const IosShareIcon: React.FC = () => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.3"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 3v12" />
    <path d="m7 8 5-5 5 5" />
    <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
  </svg>
);

export const InstallAppModal: React.FC<InstallAppModalProps> = ({
  initialTab,
  detectedPlatform,
  detectedBrowser,
  hasNativePrompt,
  onTriggerNativeInstall,
  onClose,
}) => {
  const [tab, setTab] = useState<'android' | 'ios'>(initialTab);
  const [showManualSteps, setShowManualSteps] = useState(!hasNativePrompt);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!hasNativePrompt) setShowManualSteps(true);
  }, [hasNativePrompt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const isInApp = detectedBrowser === 'inapp';
  const isIosNonSafari = detectedPlatform === 'ios' && detectedBrowser !== 'safari';

  return (
    <div
      className="modal-backdrop install-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Install Turup Web App"
      onClick={onClose}
    >
      <div className="modal-card install-modal-card install-modal-compact" onClick={(e) => e.stopPropagation()}>
        <div className="install-modal-header">
          <div className="install-app-identity">
            <img
              src="/icons/icon-192.png"
              alt="Turup"
              className="install-app-icon-img"
              width={48}
              height={48}
            />
            <div>
              <h2 className="install-compact-title">Install Turup Web App</h2>
              <div className="muted" style={{ fontSize: '0.75rem' }}>
                No Play Store • No App Store • No APK
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <p className="install-short-blurb">
          Installs straight from your browser in seconds. Runs <strong>full-screen</strong>, works{' '}
          <strong>offline</strong>, and <strong>connects iPhone &amp; Android friends</strong> at the
          same card table.
        </p>

        {/* Conspicuous 1-Click Install CTA when supported by browser */}
        {hasNativePrompt && (
          <button
            type="button"
            className="btn install-hero-btn"
            onClick={onTriggerNativeInstall}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3v12" />
              <path d="m7 11 5 5 5-5" />
              <path d="M5 20h14" />
            </svg>
            <span>Install Turup Now (1 Click)</span>
          </button>
        )}

        {/* Compact 2-Step Fallback for iPhone Safari or Browsers without 1-Click Prompt */}
        {showManualSteps ? (
          <div className="install-mini-guide">
            <div className="install-mini-guide-head">
              <span>{tab === 'ios' ? '🍎 iPhone / iPad (2 Taps)' : '🤖 Android (2 Taps)'}</span>
              <button
                type="button"
                className="clean-text-link"
                style={{ margin: 0, fontSize: '0.74rem' }}
                onClick={() => setTab((t) => (t === 'ios' ? 'android' : 'ios'))}
              >
                Switch to {tab === 'ios' ? 'Android' : 'iPhone'}
              </button>
            </div>

            {tab === 'ios' ? (
              <div className="install-two-steps">
                {(isInApp || isIosNonSafari) && (
                  <div className="install-tiny-note">Open in <strong>Safari</strong> first if inside WhatsApp/Chrome.</div>
                )}
                <div className="install-two-step-row">
                  <span className="install-step-num">1</span>
                  <span>
                    Tap <strong>Share</strong>{' '}
                    <span className="install-inline-chip ios-blue"><IosShareIcon /></span> at the bottom bar
                  </span>
                </div>
                <div className="install-two-step-row">
                  <span className="install-step-num">2</span>
                  <span>
                    Tap <strong>＋ Add to Home Screen</strong> → <strong>Add</strong>
                  </span>
                </div>
              </div>
            ) : (
              <div className="install-two-steps">
                {isInApp && (
                  <div className="install-tiny-note">Tap <strong>⋮ → Open in Chrome</strong> first if inside WhatsApp.</div>
                )}
                <div className="install-two-step-row">
                  <span className="install-step-num">1</span>
                  <span>
                    Tap the browser menu <strong>⋮</strong> (top-right)
                  </span>
                </div>
                <div className="install-two-step-row">
                  <span className="install-step-num">2</span>
                  <span>
                    Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>
                  </span>
                </div>
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            className="clean-pass-toggle"
            onClick={() => setShowManualSteps(true)}
          >
            Installing on iPhone or another browser? View 2-tap steps ▾
          </button>
        )}

        <button type="button" className="btn btn-secondary btn-sm" style={{ width: '100%' }} onClick={onClose}>
          {hasNativePrompt ? 'Maybe Later' : 'Got It — Back to Turup'}
        </button>
      </div>
    </div>
  );
};
