import React from 'react';
import { Card, SUIT_COLOR, SUIT_SYMBOL } from '../../shared/cards.js';
import { getCardPoints } from '../../shared/games/twentyEight.js';

interface PlayingCardProps {
  card?: Card | null;
  faceDown?: boolean;
  size?: 'md' | 'sm' | 'xs';
  playable?: boolean;
  disabled?: boolean;
  isTrump?: boolean;
  isWinner?: boolean;
  showPoints?: boolean;
  onClick?: () => void;
  title?: string;
}

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  faceDown = false,
  size = 'md',
  playable = false,
  disabled = false,
  isTrump = false,
  isWinner = false,
  showPoints = true,
  onClick,
  title,
}) => {
  const sizeClass = size === 'md' ? '' : `size-${size}`;

  if (faceDown || !card) {
    return (
      <div
        className={`pcard card-back ${sizeClass}`}
        title={title ?? 'Hidden Card'}
        aria-label="Face-down card"
      >
        <span style={{ fontSize: size === 'xs' ? '0.9rem' : '1.25rem' }}>✦</span>
      </div>
    );
  }

  const colorClass = SUIT_COLOR[card.suit] === 'red' ? 'suit-red' : 'suit-black';
  const symbol = SUIT_SYMBOL[card.suit];
  const pts = getCardPoints(card);

  const classes = [
    'pcard',
    sizeClass,
    colorClass,
    playable ? 'playable' : '',
    disabled ? 'disabled' : '',
    isWinner ? 'winner-glow' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const Element = playable && onClick ? 'button' : 'div';

  return (
    <Element
      type={Element === 'button' ? 'button' : undefined}
      className={classes}
      onClick={playable ? onClick : undefined}
      title={title ?? `${card.rank}${symbol}${pts > 0 ? ` (${pts} pt${pts > 1 ? 's' : ''})` : ''}`}
      aria-label={`${card.rank} of ${card.suit}`}
    >
      <div className="pcard-corner">
        <span className="pcard-rank">{card.rank}</span>
        <span className="pcard-suit-sm">{symbol}</span>
      </div>

      {showPoints && pts > 0 && size !== 'xs' && (
        <span className="pcard-pts-tag">{pts}p</span>
      )}

      <div className="pcard-center">{symbol}</div>

      {isTrump && (
        <span className="pcard-trump-tag" title="Trump suit">
          👑
        </span>
      )}
    </Element>
  );
};
