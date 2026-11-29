import React from 'react';

interface FloatingSigil {
  id: number;
  symbol: string;
  left: string;
  size: string;
  duration: string;
  delay: string;
  color: 'gold' | 'crimson' | 'teal';
  opacity: number;
}

const FLOATING_SIGILS: FloatingSigil[] = [
  { id: 1, symbol: '♠', left: '6%', size: '1.8rem', duration: '17s', delay: '-2s', color: 'gold', opacity: 0.16 },
  { id: 2, symbol: '♥', left: '16%', size: '1.35rem', duration: '21s', delay: '-9s', color: 'crimson', opacity: 0.15 },
  { id: 3, symbol: '♦', left: '28%', size: '1.5rem', duration: '19s', delay: '-5s', color: 'gold', opacity: 0.13 },
  { id: 4, symbol: '♣', left: '41%', size: '1.65rem', duration: '23s', delay: '-14s', color: 'teal', opacity: 0.14 },
  { id: 5, symbol: '♠', left: '56%', size: '1.25rem', duration: '16s', delay: '-7s', color: 'gold', opacity: 0.15 },
  { id: 6, symbol: '♥', left: '68%', size: '1.75rem', duration: '22s', delay: '-11s', color: 'crimson', opacity: 0.14 },
  { id: 7, symbol: '♦', left: '81%', size: '1.45rem', duration: '18s', delay: '-3s', color: 'gold', opacity: 0.16 },
  { id: 8, symbol: '♣', left: '92%', size: '1.9rem', duration: '24s', delay: '-16s', color: 'teal', opacity: 0.13 },
  { id: 9, symbol: '❖', left: '23%', size: '1.1rem', duration: '15s', delay: '-1s', color: 'gold', opacity: 0.18 },
  { id: 10, symbol: '❖', left: '74%', size: '1.15rem', duration: '20s', delay: '-8s', color: 'gold', opacity: 0.18 },
];

export const RoyalAmbientLayer: React.FC = () => {
  return (
    <div className="royal-ambient-layer" aria-hidden="true">
      {/* Subtle geometric royal Indian corner filigree brackets */}
      <svg className="royal-corner-filigree corner-tl" viewBox="0 0 120 120" fill="none">
        <path
          d="M6 114V18C6 11.4 11.4 6 18 6H114M18 82V26C18 21.6 21.6 18 26 18H82M34 54C34 42.9 42.9 34 54 34"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="18" cy="18" r="3.2" fill="currentColor" />
        <path d="M54 6L60 12L54 18L48 12L54 6Z" fill="currentColor" opacity="0.7" />
      </svg>

      <svg className="royal-corner-filigree corner-tr" viewBox="0 0 120 120" fill="none">
        <path
          d="M6 114V18C6 11.4 11.4 6 18 6H114M18 82V26C18 21.6 21.6 18 26 18H82M34 54C34 42.9 42.9 34 54 34"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="18" cy="18" r="3.2" fill="currentColor" />
        <path d="M54 6L60 12L54 18L48 12L54 6Z" fill="currentColor" opacity="0.7" />
      </svg>

      {/* Soft ambient golden oil-lamp aura */}
      <div className="royal-ambient-orb orb-a" />
      <div className="royal-ambient-orb orb-b" />

      {/* Gently drifting translucent playing-card suit sigils */}
      {FLOATING_SIGILS.map((s) => (
        <span
          key={s.id}
          className={`royal-float-sigil sigil-${s.color}`}
          style={
            {
              '--sx': s.left,
              '--ssize': s.size,
              '--sdur': s.duration,
              '--sdelay': s.delay,
              '--sopa': s.opacity,
            } as React.CSSProperties
          }
        >
          {s.symbol}
        </span>
      ))}
    </div>
  );
};
