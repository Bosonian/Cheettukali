import React from 'react';

export type HeroicStyle = 'slash-gold' | 'crimson-impact' | 'kasavu-burst' | 'emerald-wind';

export interface HeroicMoment {
  id: number;
  style: HeroicStyle;
  kicker: string;
  headline: string;
  subline?: string;
  emblem: string;
}

const CUTIN_PREF_KEY = 'cheettukali_heroic_cutins';

export function readHeroicEnabled(): boolean {
  try {
    return localStorage.getItem(CUTIN_PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

export function writeHeroicEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(CUTIN_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export const HEROIC_LINES = {
  jackCut: [
    'GULAN VETT!',
    'JACK SLICED!',
    'PAVANAYI SHAVAMAYI!',
  ],
  highBid: [
    'SAVARI GIRI GIRI!',
    'FEARLESS CALL!',
    'ALL IN ON THE VERANDA!',
  ],
  monsterTrick: [
    'ITHU NJAN INGU EDUKKUA!',
    'MASSIVE HAUL!',
    'POLI SWEEP!',
  ],
  vettuStrike: [
    'VETTU STRIKE!',
    'NO MERCY!',
    'PAVANAYI SHAVAMAYI!',
  ],
  firstEscape: [
    'CLEAN ESCAPE!',
    'UNTOUCHABLE!',
    'FREE FROM KAZHUTHA!',
  ],
} as const;

export function pickRotatingLine(lines: readonly string[], seed: number): string {
  return lines[Math.abs(seed) % lines.length];
}

interface HeroicCutInProps {
  moment: HeroicMoment | null;
}

/**
 * Non-blocking (~1.35s) anime-inspired diagonal cut-in overlay for rare,
 * heroic moments. Pointer-events disabled so players can keep tapping freely.
 */
export const HeroicCutIn: React.FC<HeroicCutInProps> = ({ moment }) => {
  if (!moment) return null;

  return (
    <div
      key={moment.id}
      className={`heroic-cutin-layer heroic-${moment.style}`}
      role="status"
      aria-live="polite"
    >
      {/* Animated manga speed-lines SVG */}
      <svg
        className="heroic-speedlines"
        viewBox="0 0 400 180"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <g stroke="currentColor" strokeOpacity="0.28" strokeLinecap="round">
          <line x1="0" y1="18" x2="170" y2="32" strokeWidth="2.5" />
          <line x1="20" y1="54" x2="145" y2="58" strokeWidth="1.5" />
          <line x1="0" y1="126" x2="160" y2="112" strokeWidth="2" />
          <line x1="15" y1="162" x2="185" y2="140" strokeWidth="3" />
          <line x1="400" y1="22" x2="225" y2="38" strokeWidth="2.5" />
          <line x1="380" y1="68" x2="255" y2="72" strokeWidth="1.5" />
          <line x1="400" y1="120" x2="240" y2="108" strokeWidth="2.2" />
          <line x1="385" y1="158" x2="215" y2="138" strokeWidth="3" />
        </g>
      </svg>

      {/* Diagonal slash light streak */}
      <div className="heroic-slash-beam" aria-hidden="true" />

      {/* Slanted anime banner */}
      <div className="heroic-ribbon">
        <div className="heroic-emblem" aria-hidden="true">
          {moment.emblem}
        </div>
        <div className="heroic-copy">
          <div className="heroic-kicker">{moment.kicker}</div>
          <div className="heroic-headline">{moment.headline}</div>
          {moment.subline && <div className="heroic-subline">{moment.subline}</div>}
        </div>
      </div>
    </div>
  );
};
