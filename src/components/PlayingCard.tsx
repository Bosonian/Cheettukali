import React from 'react';
import { Card, SUIT_COLOR, SUIT_SYMBOL } from '../../shared/cards.js';
import { getCardPoints } from '../../shared/games/twentyEight.js';
import { CardFaceArt } from './CardFaceArt.js';

interface PlayingCardProps {
  card?: Card | null;
  faceDown?: boolean;
  size?: 'md' | 'sm' | 'xs';
  playable?: boolean;
  selected?: boolean;
  disabled?: boolean;
  isTrump?: boolean;
  isWinner?: boolean;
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

  const colorClass = SUIT_COLOR[card.suit] === 'red' ? 'suit-red' : 'suit-black';
  const symbol = SUIT_SYMBOL[card.suit];
  const pts = getCardPoints(card);

  const classes = [
    'pcard',
    sizeClass,
    colorClass,
    playable ? 'playable' : '',
    selected ? 'selected' : '',
    disabled ? 'disabled' : '',
    isWinner ? 'winner-glow' : '',
    flipReveal ? 'trump-flip-in' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const Element = playable && onClick ? 'button' : 'div';

  const hasFaceArt =
    size !== 'xs' && (card.rank === 'J' || card.rank === 'Q' || card.rank === 'K' || card.rank === 'A');

  return (
    <Element
      type={Element === 'button' ? 'button' : undefined}
      className={classes}
      onClick={playable ? onClick : undefined}
      title={title ?? `${card.rank}${symbol}${pts > 0 ? ` (${pts} pt${pts > 1 ? 's' : ''})` : ''}`}
      aria-label={`${card.rank} of ${card.suit}${selected ? ', selected — tap again to play' : ''}`}
      aria-pressed={playable ? selected : undefined}
    >
      <div className="pcard-corner">
        <span className="pcard-rank">{card.rank}</span>
        <span className="pcard-suit-sm">{symbol}</span>
      </div>

      {showPoints && pts > 0 && size !== 'xs' && (
        <span className="pcard-pts-tag">{pts}p</span>
      )}

      {hasFaceArt ? (
        <div className="pcard-art-wrap">
          <CardFaceArt rank={card.rank} suit={card.suit} />
        </div>
      ) : (
        <div className="pcard-center">{symbol}</div>
      )}

      {size === 'md' && (
        <div className="pcard-corner pcard-corner-br" aria-hidden="true">
          <span className="pcard-rank">{card.rank}</span>
          <span className="pcard-suit-sm">{symbol}</span>
        </div>
      )}

      {isTrump && (
        <span className="pcard-trump-tag" title="Trump suit">
          👑
        </span>
      )}
    </Element>
  );
};
