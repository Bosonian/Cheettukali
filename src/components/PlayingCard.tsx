import React from 'react';
import { Card, SUIT_COLOR, SUIT_SYMBOL } from '../../shared/cards.js';
import { getCardPoints } from '../../shared/games/twentyEight.js';

interface PlayingCardProps {
  card?: Card | null;
  faceDown?: boolean;
  size?: 'md' | 'sm' | 'xs';
  playable?: boolean;
  selected?: boolean;
  disabled?: boolean;
  isTrump?: boolean;
  isWinner?: boolean;
  isPrintedJoker?: boolean;
  isWildJoker?: boolean;
  flipReveal?: boolean;
  showPoints?: boolean;
  onClick?: () => void;
  title?: string;
}

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  faceDown = false,
  size = 'md',
  playable = false,
  selected = false,
  disabled = false,
  isTrump = false,
  isWinner = false,
  isPrintedJoker = false,
  isWildJoker = false,
  flipReveal = false,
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
        <span style={{ fontSize: size === 'xs' ? '0.9rem' : '1.35rem' }}>❖</span>
      </div>
    );
  }

  const colorClass = isPrintedJoker
    ? 'suit-joker'
    : SUIT_COLOR[card.suit] === 'red'
      ? 'suit-red'
      : 'suit-black';
  const symbol = isPrintedJoker ? '★' : SUIT_SYMBOL[card.suit];
  const displayRank = isPrintedJoker ? 'JK' : card.rank;
  const pts = showPoints ? getCardPoints(card) : 0;

  const classes = [
    'pcard',
    sizeClass,
    colorClass,
    playable ? 'playable' : '',
    selected ? 'selected' : '',
    disabled ? 'disabled' : '',
    isWinner ? 'winner-glow' : '',
    isWildJoker || isPrintedJoker ? 'joker-glow' : '',
    flipReveal ? 'trump-flip-in' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const Element = playable && onClick ? 'button' : 'div';

  return (
    <Element
      type={Element === 'button' ? 'button' : undefined}
      className={classes}
      onClick={playable ? onClick : undefined}
      title={
        title ??
        (isPrintedJoker
          ? 'Printed Joker (0 pts)'
          : `${card.rank}${symbol}${isWildJoker ? ' • Wild Joker' : ''}${pts > 0 ? ` (${pts} pt${pts > 1 ? 's' : ''})` : ''}`)
      }
      aria-label={
        isPrintedJoker
          ? 'Printed Joker'
          : `${card.rank} of ${card.suit}${isWildJoker ? ' wild joker' : ''}${selected ? ', selected' : ''}`
      }
      aria-pressed={playable ? selected : undefined}
    >
      <div className="pcard-corner">
        <span className="pcard-rank">{displayRank}</span>
        <span className="pcard-suit-sm">{symbol}</span>
      </div>

      {showPoints && pts > 0 && size !== 'xs' && !isPrintedJoker && (
        <span className="pcard-pts-tag">{pts}p</span>
      )}

      <div className="pcard-center">{isPrintedJoker ? '🃏' : symbol}</div>

      {size === 'md' && (
        <div className="pcard-corner pcard-corner-br" aria-hidden="true">
          <span className="pcard-rank">{displayRank}</span>
          <span className="pcard-suit-sm">{symbol}</span>
        </div>
      )}

      {(isTrump || isWildJoker) && (
        <span className="pcard-trump-tag" title={isWildJoker ? 'Wild Joker' : 'Trump suit'}>
          {isWildJoker ? '★' : '👑'}
        </span>
      )}
    </Element>
  );
};
