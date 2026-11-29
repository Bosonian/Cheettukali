import React, { useEffect, useRef, useState } from 'react';
import { RegionProfile } from '../../shared/regions.js';
import { soundEngine } from '../utils/sound.js';

interface StageCardSpec {
  rank: string;
  suit: '♠' | '♥' | '♦' | '♣';
  isRed: boolean;
  pts?: string;
  isTurup?: boolean;
}

interface GameShowcasePreset {
  badge: string;
  royalTag: string;
  cards: StageCardSpec[];
  hiddenTrumpReveal: { rank: string; suit: '♠' | '♥' | '♦' | '♣'; isRed: boolean; label: string };
}

const SHOWCASE_BY_GAME: Record<string, GameShowcasePreset> = {
  'twenty-eight': {
    badge: '4P Partnership • Hidden Turup',
    royalTag: 'J = 3 pts • 9 = 2 pts • A = 1 • 10 = 1',
    cards: [
      { rank: '10', suit: '♣', isRed: false, pts: '1' },
      { rank: '9', suit: '♥', isRed: true, pts: '2' },
      { rank: 'J', suit: '♠', isRed: false, pts: '3', isTurup: true },
      { rank: 'A', suit: '♦', isRed: true, pts: '1' },
      { rank: 'K', suit: '♠', isRed: false },
    ],
    hiddenTrumpReveal: { rank: 'J', suit: '♠', isRed: false, label: 'TURUP REVEALED!' },
  },
  'twenty-nine': {
    badge: '4P Bengal Classic • +1 Last Trick',
    royalTag: 'Bid 16–29 • J=3 • 9=2 • 29 Total Points',
    cards: [
      { rank: '10', suit: '♦', isRed: true, pts: '1' },
      { rank: '9', suit: '♠', isRed: false, pts: '2' },
      { rank: 'J', suit: '♥', isRed: true, pts: '3', isTurup: true },
      { rank: 'A', suit: '♣', isRed: false, pts: '1' },
      { rank: 'Q', suit: '♥', isRed: true },
    ],
    hiddenTrumpReveal: { rank: 'J', suit: '♥', isRed: true, label: '29 TURUP!' },
  },
  donkey: {
    badge: '3–6 Players • Free-For-All Chaos',
    royalTag: 'Lead A♠ • Off-Suit Cut = Instant Vettu / Thulla!',
    cards: [
      { rank: 'Q', suit: '♣', isRed: false },
      { rank: 'K', suit: '♥', isRed: true },
      { rank: 'A', suit: '♠', isRed: false, isTurup: true },
      { rank: 'J', suit: '♦', isRed: true },
      { rank: '10', suit: '♠', isRed: false },
    ],
    hiddenTrumpReveal: { rank: 'A', suit: '♠', isRed: false, label: 'THULLA / VETTU!' },
  },
  callbreak: {
    badge: '4P Free-For-All • ♠ Always Trump',
    royalTag: 'Forced Beat & Over-Trump • 5-Round Match',
    cards: [
      { rank: '10', suit: '♠', isRed: false },
      { rank: 'J', suit: '♠', isRed: false },
      { rank: 'A', suit: '♠', isRed: false, isTurup: true },
      { rank: 'K', suit: '♠', isRed: false },
      { rank: 'Q', suit: '♠', isRed: false },
    ],
    hiddenTrumpReveal: { rank: 'A', suit: '♠', isRed: false, label: 'SPADE TRUMP!' },
  },
  'fifty-six': {
    badge: '6P 3v3 Grand Table • Double Deck',
    royalTag: '48 Cards • Bid 28–56 • First-Played Wins Ties',
    cards: [
      { rank: '9', suit: '♥', isRed: true, pts: '2' },
      { rank: 'J', suit: '♠', isRed: false, pts: '3' },
      { rank: 'J', suit: '♠', isRed: false, pts: '3', isTurup: true },
      { rank: '9', suit: '♣', isRed: false, pts: '2' },
      { rank: 'A', suit: '♦', isRed: true, pts: '1' },
    ],
    hiddenTrumpReveal: { rank: 'J', suit: '♠', isRed: false, label: 'DOUBLE JACK!' },
  },
};

interface RoyalCardStageProps {
  selectedGameId: string;
  selectedGameName: string;
  selectedGameShort: string;
  selectedTagline: string;
  regionProfile: RegionProfile;
  detectedRegion: string | null;
  wsConnected: boolean;
  onHostGame: () => void;
  onStartSolo: () => void;
}

export const RoyalCardStage: React.FC<RoyalCardStageProps> = ({
  selectedGameId,
  selectedGameName,
  selectedGameShort,
  selectedTagline,
  regionProfile,
  detectedRegion,
  wsConnected,
  onHostGame,
  onStartSolo,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [trumpFlipped, setTrumpFlipped] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const preset = SHOWCASE_BY_GAME[selectedGameId] ?? SHOWCASE_BY_GAME['twenty-eight'];

  // Reset flip animation smoothly when switching games
  useEffect(() => {
    setTrumpFlipped(false);
  }, [selectedGameId]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el || e.pointerType === 'touch') return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const ry = (nx - 0.5) * 14;
    const rx = (0.5 - ny) * 10;
    el.style.setProperty('--stage-rx', `${rx.toFixed(2)}deg`);
    el.style.setProperty('--stage-ry', `${ry.toFixed(2)}deg`);
    el.style.setProperty('--glare-x', `${(nx * 100).toFixed(1)}%`);
    el.style.setProperty('--glare-y', `${(ny * 100).toFixed(1)}%`);
  };

  const handlePointerLeave = () => {
    const el = stageRef.current;
    if (!el) return;
    el.style.setProperty('--stage-rx', '0deg');
    el.style.setProperty('--stage-ry', '0deg');
    el.style.setProperty('--glare-x', '50%');
    el.style.setProperty('--glare-y', '35%');
    setHoveredIdx(null);
  };

  const handleToggleFlip = () => {
    setTrumpFlipped((prev) => {
      const next = !prev;
      if (next) {
        soundEngine.playTrumpReveal();
        setBurstKey((k) => k + 1);
      } else {
        soundEngine.playCardSelect();
      }
      return next;
    });
  };

  return (
    <section
      ref={stageRef}
      className="royal-hero-stage"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-label="Interactive Royal Card Showcase"
    >
      {/* Dynamic specular glare that follows pointer */}
      <div className="royal-stage-glare" aria-hidden="true" />

      {/* Rotating Sacred Geometric Mandala / Chakra Filigree Halo */}
      <svg className="royal-mandala-halo" viewBox="0 0 320 320" fill="none" aria-hidden="true">
        <circle cx="160" cy="160" r="144" stroke="url(#goldRing)" strokeWidth="1.2" strokeDasharray="5 7" />
        <circle cx="160" cy="160" r="122" stroke="url(#goldRing)" strokeWidth="0.9" opacity="0.55" />
        <polygon
          points="160,24 195,125 296,160 195,195 160,296 125,195 24,160 125,125"
          stroke="url(#goldRing)"
          strokeWidth="0.9"
          opacity="0.34"
        />
        <polygon
          points="160,42 184,136 278,160 184,184 160,278 136,184 42,160 136,136"
          stroke="url(#goldRing)"
          strokeWidth="0.8"
          opacity="0.25"
          transform="rotate(45 160 160)"
        />
        <defs>
          <linearGradient id="goldRing" x1="0" y1="0" x2="320" y2="320">
            <stop offset="0%" stopColor="#f8da82" />
            <stop offset="50%" stopColor="#c5962c" />
            <stop offset="100%" stopColor="#38d9c0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="royal-hero-grid">
        {/* Left: Royal Narrative + Instant Play CTAs */}
        <div className="royal-hero-copy">
          <div className="royal-hero-eyebrow">
            <span className="royal-crown-pill">👑 {preset.badge}</span>
            {detectedRegion && (
              <span className="royal-geo-pill">📍 {detectedRegion}</span>
            )}
          </div>

          <h2 className="royal-hero-headline">
            <span className="royal-gold-gradient">{selectedGameName}</span>
          </h2>

          <p className="royal-hero-tagline">{selectedTagline}</p>

          <div className="royal-rule-pill">
            <span>❖</span>
            <span>{preset.royalTag}</span>
          </div>

          <div className="royal-hero-ctas">
            <button
              type="button"
              className="btn btn-primary btn-royal-cta"
              disabled={!wsConnected}
              onClick={onHostGame}
            >
              <span>👑 {regionProfile.ui.hostPrefix} {selectedGameShort}</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-royal-solo"
              onClick={onStartSolo}
            >
              <span>⚡ {regionProfile.ui.instantSoloTitle}</span>
            </button>
          </div>
        </div>

        {/* Right: Interactive 3D Fanned Royal Cards + Tap-to-Flip Hidden Turup */}
        <div className="royal-fan-deck-wrap">
          {burstKey > 0 && trumpFlipped && (
            <div key={burstKey} className="royal-flip-shockwave" aria-hidden="true">
              <span className="royal-flip-toast">{preset.hiddenTrumpReveal.label}</span>
            </div>
          )}

          <div className="royal-card-fan-3d" key={selectedGameId}>
            {preset.cards.map((card, idx) => {
              const offset = idx - 2; // -2, -1, 0, +1, +2
              const angle = offset * 13;
              const lift = Math.abs(offset) * 10;
              const isCenter = Boolean(card.isTurup);
              const isHovered = hoveredIdx === idx;

              if (isCenter) {
                return (
                  <button
                    key={`${selectedGameId}-center`}
                    type="button"
                    className={`royal-stage-card is-center-turup ${trumpFlipped ? 'is-flipped' : ''}`}
                    style={
                      {
                        '--fan-rot': '0deg',
                        '--fan-x': '0px',
                        '--fan-y': '-8px',
                        '--fan-z': '36px',
                      } as React.CSSProperties
                    }
                    onClick={handleToggleFlip}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    aria-label={
                      trumpFlipped
                        ? `Revealed trump card ${card.rank}${card.suit}. Tap to hide again.`
                        : 'Tap to flip and reveal the hidden Turup trump card'
                    }
                  >
                    <div className="royal-card-inner-3d">
                      {/* Front (Royal Maroon & Gold Back before flip — Hidden Turup!) */}
                      <div className="royal-card-face royal-card-back-face">
                        <div className="royal-back-ornament">
                          <span className="royal-back-crown">👑</span>
                          <span className="royal-back-spade">♠</span>
                          <span className="royal-back-label">TAP TURUP</span>
                        </div>
                      </div>

                      {/* Back (Revealed Golden Foil Trump Card!) */}
                      <div className={`royal-card-face royal-card-front-face ${card.isRed ? 'suit-red' : 'suit-black'} revealed-foil`}>
                        <div className="royal-card-corner top">
                          <span>{card.rank}</span>
                          <span>{card.suit}</span>
                        </div>
                        <div className="royal-card-emblem">
                          <span className="royal-card-crown-mini">👑</span>
                          <span>{card.suit}</span>
                        </div>
                        {card.pts && <span className="royal-card-pts">+{card.pts}</span>}
                        <div className="royal-card-corner bottom">
                          <span>{card.rank}</span>
                          <span>{card.suit}</span>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              }

              return (
                <div
                  key={`${selectedGameId}-${idx}`}
                  className={`royal-stage-card ${card.isRed ? 'suit-red' : 'suit-black'} ${isHovered ? 'is-lifted' : ''}`}
                  style={
                    {
                      '--fan-rot': `${angle}deg`,
                      '--fan-x': `${offset * 34}px`,
                      '--fan-y': `${lift}px`,
                      '--fan-z': `${20 - Math.abs(offset) * 8}px`,
                      '--entry-delay': `${idx * 55}ms`,
                    } as React.CSSProperties
                  }
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={handleToggleFlip}
                >
                  <div className="royal-card-face royal-card-front-face">
                    <div className="royal-card-corner top">
                      <span>{card.rank}</span>
                      <span>{card.suit}</span>
                    </div>
                    <div className="royal-card-emblem">
                      <span>{card.suit}</span>
                    </div>
                    {card.pts && <span className="royal-card-pts">+{card.pts}</span>}
                    <div className="royal-card-corner bottom">
                      <span>{card.rank}</span>
                      <span>{card.suit}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <button type="button" className="royal-flip-hint-btn" onClick={handleToggleFlip}>
            <span>{trumpFlipped ? '↺ Hide Turup Card' : '✨ Tap Center Card to Flip Turup!'}</span>
          </button>
        </div>
      </div>
    </section>
  );
};
