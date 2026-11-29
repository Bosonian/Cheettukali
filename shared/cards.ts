export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export type Rank =
  | 'A'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K';

export interface Card {
  id: string; // e.g. "J-spades"
  suit: Suit;
  rank: Rank;
}

export const SUITS: readonly Suit[] = ['spades', 'hearts', 'clubs', 'diamonds'] as const;

export const SUIT_SYMBOL: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

export const SUIT_COLOR: Record<Suit, 'red' | 'black'> = {
  spades: 'black',
  clubs: 'black',
  hearts: 'red',
  diamonds: 'red',
};

export const SUIT_LABEL: Record<Suit, string> = {
  spades: 'Spades',
  hearts: 'Hearts',
  diamonds: 'Diamonds',
  clubs: 'Clubs',
};

export const STANDARD_RANKS: readonly Rank[] = [
  'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K',
] as const;

export const TWENTY_EIGHT_RANKS: readonly Rank[] = [
  'J', '9', 'A', '10', 'K', 'Q', '8', '7',
] as const;

export function makeCard(suit: Suit, rank: Rank): Card {
  return { id: `${rank}-${suit}`, suit, rank };
}

export function createDeck(ranks: readonly Rank[] = STANDARD_RANKS): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of ranks) {
      deck.push(makeCard(suit, rank));
    }
  }
  return deck;
}

export function shuffleCards(cards: readonly Card[], rng: () => number = Math.random): Card[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function sortHand(
  cards: readonly Card[],
  rankOrder: readonly Rank[],
  trumpSuit?: Suit | null
): Card[] {
  const suitPriority: Record<Suit, number> = {
    spades: 0,
    hearts: 1,
    clubs: 2,
    diamonds: 3,
  };
  return [...cards].sort((a, b) => {
    const aTrump = trumpSuit && a.suit === trumpSuit ? -1 : 0;
    const bTrump = trumpSuit && b.suit === trumpSuit ? -1 : 0;
    if (aTrump !== bTrump) return aTrump - bTrump;
    if (a.suit !== b.suit) return suitPriority[a.suit] - suitPriority[b.suit];
    return rankOrder.indexOf(a.rank) - rankOrder.indexOf(b.rank);
  });
}
