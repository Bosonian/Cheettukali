import React from 'react';
import { Rank, Suit, SUIT_COLOR, SUIT_SYMBOL } from '../../shared/cards.js';

interface CardFaceArtProps {
  rank: Rank;
  suit: Suit;
}

/**
 * Crisp inline-SVG Kerala royal court card faces (J, Q, K) & Kasavu mandala Ace (A).
 * Zero network assets; renders razor-sharp on any mobile screen.
 */
export const CardFaceArt: React.FC<CardFaceArtProps> = ({ rank, suit }) => {
  const isRed = SUIT_COLOR[suit] === 'red';
  const primary = isRed ? '#b91c2c' : '#1f2937';
  const accent = isRed ? '#7f1d1d' : '#144d37';
  const gold = '#d8a12e';
  const goldLight = '#f6da84';
  const skin = '#e7be93';
  const symbol = SUIT_SYMBOL[suit];

  if (rank === 'A') {
    return (
      <svg viewBox="0 0 60 80" className="pcard-face-svg" aria-hidden="true">
        <rect x="7" y="10" width="46" height="60" rx="5" fill="none" stroke={gold} strokeWidth="1.2" strokeOpacity="0.65" />
        {/* Kasavu lotus mandala halo */}
        <circle cx="30" cy="40" r="18" fill={goldLight} fillOpacity="0.22" stroke={gold} strokeWidth="1.2" />
        <circle cx="30" cy="40" r="13.5" fill="none" stroke={primary} strokeWidth="0.7" strokeDasharray="2 2" strokeOpacity="0.45" />
        <text x="30" y="47" textAnchor="middle" fontSize="22" fill={primary} fontFamily="Georgia, serif">
          {symbol}
        </text>
      </svg>
    );
  }

  if (rank === 'J') {
    // Jack (Gulan) — Kerala Royal Courtier with twirled mustache & kasavu cap
    return (
      <svg viewBox="0 0 60 80" className="pcard-face-svg" aria-hidden="true">
        <rect x="8" y="12" width="44" height="56" rx="5" fill={goldLight} fillOpacity="0.16" stroke={gold} strokeWidth="1.1" />
        {/* Royal shoulders / Kasavu robe */}
        <path d="M13 68 Q30 50 47 68 Z" fill={primary} />
        <path d="M21 68 Q30 56 39 68 Z" fill={gold} fillOpacity="0.88" />
        {/* Turban / Gulan cap */}
        <path d="M19 31 Q30 16 41 31 Z" fill={accent} stroke={gold} strokeWidth="1.2" />
        <circle cx="30" cy="24" r="2.6" fill={goldLight} />
        {/* Face */}
        <ellipse cx="30" cy="39" rx="9.5" ry="10.5" fill={skin} stroke="#9c6f44" strokeWidth="0.7" />
        {/* Eyes & Tilak */}
        <line x1="30" y1="32.5" x2="30" y2="35.5" stroke={primary} strokeWidth="1.3" strokeLinecap="round" />
        <circle cx="26.5" cy="37.5" r="1.2" fill="#1e1916" />
        <circle cx="33.5" cy="37.5" r="1.2" fill="#1e1916" />
        {/* Iconic twirled Kerala Gulan mustache */}
        <path d="M23 42.5 Q26.5 40 30 42.2 Q33.5 40 37 42.5 Q34.5 45 30 43.4 Q25.5 45 23 42.5 Z" fill="#1e1916" />
        {/* Small suit crest on chest */}
        <text x="30" y="64" textAnchor="middle" fontSize="11" fill="#fffaf0">
          {symbol}
        </text>
      </svg>
    );
  }

  if (rank === 'Q') {
    // Queen — Kerala Royal Queen with gold crown, jasmine bun & jhumkas
    return (
      <svg viewBox="0 0 60 80" className="pcard-face-svg" aria-hidden="true">
        <rect x="8" y="12" width="44" height="56" rx="5" fill={goldLight} fillOpacity="0.16" stroke={gold} strokeWidth="1.1" />
        {/* Hair & jasmine garland */}
        <circle cx="30" cy="37" r="12" fill="#1f1714" />
        <path d="M19 34 Q30 22 41 34" fill="none" stroke="#fffdf7" strokeWidth="2" strokeDasharray="2.2 1.8" />
        {/* Kasavu saree drape */}
        <path d="M13 68 Q30 50 47 68 Z" fill="#fbf3df" stroke={gold} strokeWidth="1.2" />
        <path d="M17 68 L32 54 L45 68 Z" fill={primary} fillOpacity="0.88" />
        {/* Golden Crown */}
        <path d="M21 28 L24 20 L30 25 L36 20 L39 28 Z" fill={gold} stroke="#8c6210" strokeWidth="0.7" />
        {/* Face */}
        <ellipse cx="30" cy="39" rx="8.8" ry="10" fill={skin} stroke="#9c6f44" strokeWidth="0.7" />
        {/* Bindi, eyes, smile */}
        <circle cx="30" cy="34.5" r="1.2" fill="#c82534" />
        <circle cx="26.8" cy="37.8" r="1.1" fill="#1e1916" />
        <circle cx="33.2" cy="37.8" r="1.1" fill="#1e1916" />
        <path d="M27.3 43 Q30 45.2 32.7 43" fill="none" stroke="#991b1b" strokeWidth="1.1" strokeLinecap="round" />
        {/* Gold Jhumka earrings */}
        <circle cx="20.5" cy="42" r="2" fill={gold} />
        <circle cx="39.5" cy="42" r="2" fill={gold} />
        <text x="30" y="64" textAnchor="middle" fontSize="11" fill="#fffaf0">
          {symbol}
        </text>
      </svg>
    );
  }

  if (rank === 'K') {
    // King — Kerala Maharaja with tall golden crown & royal beard
    return (
      <svg viewBox="0 0 60 80" className="pcard-face-svg" aria-hidden="true">
        <rect x="8" y="12" width="44" height="56" rx="5" fill={goldLight} fillOpacity="0.2" stroke={gold} strokeWidth="1.2" />
        {/* Royal cloak */}
        <path d="M12 68 Q30 48 48 68 Z" fill={accent} />
        <path d="M19 68 Q30 53 41 68 Z" fill={primary} />
        <path d="M24 55 L30 64 L36 55" fill="none" stroke={goldLight} strokeWidth="2" />
        {/* Ornate Maharaja Crown */}
        <path d="M18 29 L21 17 L26 23 L30 14 L34 23 L39 17 L42 29 Z" fill={gold} stroke="#8c6210" strokeWidth="0.8" />
        <circle cx="30" cy="23.5" r="2" fill={primary} />
        {/* Face & Royal Beard */}
        <ellipse cx="30" cy="38.5" rx="9.5" ry="10.2" fill={skin} stroke="#9c6f44" strokeWidth="0.7" />
        <path d="M21 41 Q30 52 39 41 Q36 48 30 49.5 Q24 48 21 41 Z" fill="#1e1916" />
        <circle cx="26.5" cy="36.8" r="1.2" fill="#1e1916" />
        <circle cx="33.5" cy="36.8" r="1.2" fill="#1e1916" />
        <path d="M24 41.8 Q30 39.2 36 41.8" fill="none" stroke="#1e1916" strokeWidth="1.5" strokeLinecap="round" />
        <text x="30" y="65" textAnchor="middle" fontSize="11" fill={goldLight}>
          {symbol}
        </text>
      </svg>
    );
  }

  return null;
};
