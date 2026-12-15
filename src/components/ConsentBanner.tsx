import React, { useState } from 'react';
import { CookieConsent } from '../utils/consent.js';

interface ConsentBannerProps {
  inline?:boolean; isEuVisitor: boolean;
  initialConsent: CookieConsent | null;
  onAcceptAll: () => void;
  onEssentialOnly: () => void;
  onSaveCustom: (analytics: boolean, ads: boolean) => void;
  onClose?: () => void;
}

export const ConsentBanner: React.FC<ConsentBannerProps> = ({
  inline, isEuVisitor,
  initialConsent,
  onAcceptAll,
  onEssentialOnly,
  onSaveCustom,
  onClose,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [analyticsOn, setAnalyticsOn] = useState(initialConsent?.analytics ?? false);
  

  return (
    <aside
      className={inline?"consent-banner-shell inline":"consent-banner-shell"}
      role="dialog"
      aria-label="Cookie and Privacy Preferences"
      aria-live="polite"
    >
      <div className="consent-banner-card">
        <div className="consent-banner-head">
          <div className="consent-title-row">
            <span style={{ fontSize: '1.15rem' }} aria-hidden="true">🍪</span>
            <strong>Privacy &amp; Cookie Settings {isEuVisitor ? '(EU / GDPR)' : ''}</strong>
          </div>
          {onClose && !inline && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onClose}
              aria-label="Close cookie preferences"
            >
              ✕
            </button>
          )}
        </div>

        <p className="consent-banner-text">
          We remember your seat and preferences here. Allow Google Analytics to measure games and returning visits? You can change this anytime.{' '}
          <a href="/privacy" target="_blank" rel="noopener noreferrer">
            Privacy Policy
          </a>
        </p>

        {expanded && (
          <div className="consent-options-list">
            <label className="consent-option-row">
              <div>
                <strong>Essential Storage</strong>
                <div className="muted" style={{ fontSize: '0.74rem' }}>
                  Required for room reconnect tokens, language &amp; sound preferences. Always active.
                </div>
              </div>
              <input type="checkbox" checked disabled aria-label="Essential cookies always active" />
            </label>

            <label className="consent-option-row">
              <div>
                <strong>Analytics (Google Analytics 4)</strong>
                <div className="muted" style={{ fontSize: '0.74rem' }}>
                  Measure play using a browser identifier.
                </div>
              </div>
              <input
                type="checkbox"
                checked={analyticsOn}
                onChange={(e) => setAnalyticsOn(e.target.checked)}
              />
            </label>

          </div>
        )}

        <div className="consent-actions-row">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onEssentialOnly}
          >
            Essential Only
          </button>

          {expanded ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onSaveCustom(analyticsOn, false)}
            >
              Save Preferences
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setExpanded(true)}
            >
              Customize
            </button>
          )}

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onAcceptAll}
          >
            Allow analytics
          </button>
        </div>
      </div>
    </aside>
  );
};
