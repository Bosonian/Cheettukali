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
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 3v12" />
    <path d="m7 8 5-5 5 5" />
    <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
  </svg>
);

const AndroidMenuIcon: React.FC = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="12" cy="5" r="2.2" />
    <circle cx="12" cy="12" r="2.2" />
    <circle cx="12" cy="19" r="2.2" />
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

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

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
    <div className="modal-backdrop install-modal-backdrop" role="dialog" aria-modal="true" aria-label="Install Turup App" onClick={onClose}>
      <div className="modal-card install-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="install-modal-header">
          <div className="install-app-identity">
            <img
              src="/icons/icon-192.png"
              alt="Turup App Icon"
              className="install-app-icon-img"
              width={56}
              height={56}
            />
            <div>
              <h2 style={{ margin: 0, fontFamily: 'Georgia, serif', fontSize: '1.22rem', color: 'var(--kasavu-gold-bright)' }}>
                Install Turup App
              </h2>
              <div className="muted" style={{ fontSize: '0.78rem', marginTop: 2 }}>
                True Full-Screen • Offline AI • 0 MB App Store Bloat
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} aria-label="Close install guide">
            ✕
          </button>
        </div>

        <div className="install-webapp-explainer">
          <div className="install-webapp-explainer-title">
            What is a Web App? <span className="install-safe-badge">No Store Needed</span>
          </div>
          <p className="install-webapp-explainer-text">
            Turup is a lightweight <strong>Web App</strong> that installs directly from your
            browser—<strong>no Play Store, no Apple App Store, and no APK file</strong>. It places
            the Turup icon on your home screen, runs in full screen, and{' '}
            <strong>bridges iPhone &amp; Android friends at the exact same card table</strong>.
          </p>
        </div>

        <div className="install-platform-tabs" role="tablist" aria-label="Choose phone type">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'android'}
            className={`install-platform-tab ${tab === 'android' ? 'active' : ''}`}
            onClick={() => setTab('android')}
          >
            <span>🤖</span>
            <span>Android</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'ios'}
            className={`install-platform-tab ${tab === 'ios' ? 'active' : ''}`}
            onClick={() => setTab('ios')}
          >
            <span>🍎</span>
            <span>iPhone / iPad</span>
          </button>
        </div>

        {tab === 'android' ? (
          <div className="stack" style={{ gap: 12 }}>
            {hasNativePrompt && (
              <div className="install-quick-cta">
                <div style={{ fontSize: '0.84rem', color: 'var(--kasavu-cream)' }}>
                  Your browser supports <strong>1-tap instant install</strong>!
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  onClick={onTriggerNativeInstall}
                >
                  📲 Install Turup Now (1 Tap)
                </button>
              </div>
            )}

            {isInApp && (
              <div className="install-browser-tip">
                <strong>Opened inside WhatsApp / Instagram?</strong> Tap the top-right menu (⋮) and pick{' '}
                <strong>Open in Chrome</strong> first for 1-tap install.
              </div>
            )}

            <ol className="install-steps-list">
              <li className="install-step-item">
                <span className="install-step-badge">1</span>
                <div className="install-step-body">
                  <div className="install-step-title">
                    Tap the browser menu <span className="install-inline-chip"><AndroidMenuIcon /></span>
                  </div>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    Top-right corner of Chrome, Edge, Samsung Internet, or Brave.
                  </div>
                </div>
              </li>
              <li className="install-step-item">
                <span className="install-step-badge">2</span>
                <div className="install-step-body">
                  <div className="install-step-title">
                    Tap <strong>&ldquo;Add to Home screen&rdquo;</strong> or <strong>&ldquo;Install app&rdquo;</strong>
                  </div>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    Choose <strong>Install</strong> in the confirmation popup.
                  </div>
                </div>
              </li>
              <li className="install-step-item">
                <span className="install-step-badge">3</span>
                <div className="install-step-body">
                  <div className="install-step-title">
                    Launch <strong>Turup</strong> from your Home Screen
                  </div>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    Opens edge-to-edge in true full screen—even offline on trains &amp; flights!
                  </div>
                </div>
              </li>
            </ol>
          </div>
        ) : (
          <div className="stack" style={{ gap: 12 }}>
            {(isIosNonSafari || isInApp) && (
              <div className="install-browser-tip">
                <strong>Tip for iPhone:</strong> Apple enables full-screen Home Screen apps best in{' '}
                <strong>Safari</strong>. Tap Share → <strong>Open in Safari</strong> if you&apos;re in WhatsApp or Chrome.
              </div>
            )}

            <ol className="install-steps-list">
              <li className="install-step-item">
                <span className="install-step-badge">1</span>
                <div className="install-step-body">
                  <div className="install-step-title">
                    Tap Safari&apos;s <strong>Share</strong> button{' '}
                    <span className="install-inline-chip ios-blue">
                      <IosShareIcon />
                    </span>
                  </div>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    Centered at the bottom bar of your iPhone (or top-right on iPad).
                  </div>
                </div>
              </li>
              <li className="install-step-item">
                <span className="install-step-badge">2</span>
                <div className="install-step-body">
                  <div className="install-step-title">
                    Scroll down &amp; tap <span className="install-inline-chip">＋ Add to Home Screen</span>
                  </div>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    You&apos;ll see the royal gold &amp; emerald Turup icon ready to add.
                  </div>
                </div>
              </li>
              <li className="install-step-item">
                <span className="install-step-badge">3</span>
                <div className="install-step-body">
                  <div className="install-step-title">
                    Tap <strong>Add</strong> (top-right) for <strong>True Full Screen</strong>
                  </div>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    Opening Turup from your iPhone Home Screen hides Safari&apos;s URL bar completely!
                  </div>
                </div>
              </li>
            </ol>
          </div>
        )}

        <div className="install-perks-row">
          <span>⚡ Instant Launch</span>
          <span>⛶ Edge-to-Edge Table</span>
          <span>✈ Offline Bots</span>
        </div>

        <button type="button" className="btn btn-secondary" style={{ width: '100%' }} onClick={onClose}>
          Got It — Back to Table
        </button>
      </div>
    </div>
  );
};
