import { Card, Rank, STANDARD_RANKS, SUITS, Suit, shuffleCards } from '../cards.js';
import { ActionResult, CardGameCatalogEntry, CardGameDefinition, SeatMeta } from '../engine.js';

export interface RummyCard extends Card {
  isPrintedJoker?: boolean;
}

export type RummyPhase = 'drawing' | 'discarding' | 'round_over';

export type RummyMeldKind = 'pure_sequence' | 'impure_sequence' | 'set';

export interface RummyMeld {
  kind: RummyMeldKind;
  cards: RummyCard[];
}

export interface RummyHandEvaluation {
  validShow: boolean;
  hasPureSequence: boolean;
  sequenceCount: number;
  melds: RummyMeld[];
  deadwood: RummyCard[];
  points: number; // Official Indian Rummy penalty points (capped at 80)
}

export interface RummySeatSummary {
  seat: number;
  name: string;
  isBot: boolean;
  connected: boolean;
  cardCount: number;
  dropped: boolean;
  hasTakenTurn: boolean;
  totalPoints: number;
  roundsWon: number;
  lastRoundDelta: number;
}

export interface RummyRoundBreakdown {
  seat: number;
  name: string;
  isWinner: boolean;
  dropped: boolean;
  deltaPoints: number;
  totalPoints: number;
  evaluation: RummyHandEvaluation;
}

export interface RummyState {
  gameId: 'rummy';
  phase: RummyPhase;
  roundNumber: number;
  dealerSeat: number;
  currentSeat: number;
  players: SeatMeta[];
  seats: RummySeatSummary[];
  hands: RummyCard[][];
  stock: RummyCard[];
  discardPile: RummyCard[];
  wildJokerCard: RummyCard;
  wildJokerRank: Rank;
  drawnFromOpenCardId: string | null;
  winnerSeat: number | null;
  finishCard: RummyCard | null;
  roundBreakdown: RummyRoundBreakdown[];
  statusMessage: string;
  turnCount: number;
}

export type RummyAction =
  | { type: 'draw_closed' }
  | { type: 'draw_open' }
  | { type: 'discard'; cardId: string }
  | { type: 'declare'; cardId: string }
  | { type: 'drop' }
  | { type: 'next_round' };

export interface RummyPlayerView {
  gameId: 'rummy';
  phase: RummyPhase;
  roundNumber: number;
  dealerSeat: number;
  currentSeat: number;
  viewerSeat: number;
  seats: RummySeatSummary[];
  myHand: RummyCard[];
  myEvaluation: RummyHandEvaluation;
  winningDiscardIds: string[];
  stockCount: number;
  topDiscard: RummyCard | null;
  discardCount: number;
  wildJokerCard: RummyCard;
  wildJokerRank: Rank;
  drawnFromOpenCardId: string | null;
  canDrop: boolean;
  dropCost: number;
  winnerSeat: number | null;
  finishCard: RummyCard | null;
  roundBreakdown: RummyRoundBreakdown[];
  statusMessage: string;
}

export const RUMMY_MAX_PENALTY = 80;
export const RUMMY_FIRST_DROP_POINTS = 20;
export const RUMMY_MIDDLE_DROP_POINTS = 40;

const RANK_INDEX_LOW: Record<Rank, number> = {
  A: 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  J: 11,
  Q: 12,
  K: 13,
};

export function isRummyJoker(card: RummyCard, wildJokerRank: Rank): boolean {
  return Boolean(card.isPrintedJoker) || card.rank === wildJokerRank;
}

export function getRummyCardPoints(card: RummyCard, wildJokerRank: Rank): number {
  if (isRummyJoker(card, wildJokerRank)) return 0;
  if (card.rank === 'A' || card.rank === 'K' || card.rank === 'Q' || card.rank === 'J' || card.rank === '10') {
    return 10;
  }
  return Number(card.rank) || 0;
}

export function sortRummyHandBySuit(cards: readonly RummyCard[], wildJokerRank: Rank): RummyCard[] {
  const suitOrder: Record<Suit, number> = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 };
  return [...cards].sort((a, b) => {
    const aJkr = a.isPrintedJoker ? 1 : 0;
    const bJkr = b.isPrintedJoker ? 1 : 0;
    if (aJkr !== bJkr) return aJkr - bJkr;
    const aWild = a.rank === wildJokerRank ? 1 : 0;
    const bWild = b.rank === wildJokerRank ? 1 : 0;
    if (aWild !== bWild) return aWild - bWild;
    if (a.suit !== b.suit) return suitOrder[a.suit] - suitOrder[b.suit];
    return RANK_INDEX_LOW[a.rank] - RANK_INDEX_LOW[b.rank];
  });
}

function createRummyDeck(playerCount: number): RummyCard[] {
  const numDecks = playerCount <= 2 ? 1 : 2;
  const deck: RummyCard[] = [];
  for (let d = 0; d < numDecks; d++) {
    for (const suit of SUITS) {
      for (const rank of STANDARD_RANKS) {
        deck.push({
          id: `d${d}_${rank}-${suit}`,
          suit,
          rank,
        });
      }
    }
    // 2 Printed Jokers per standard deck
    for (let j = 0; j < 2; j++) {
      deck.push({
        id: `d${d}_JKR-${j}`,
        suit: j === 0 ? 'spades' : 'hearts',
        rank: 'A',
        isPrintedJoker: true,
      });
    }
  }
  return deck;
}

interface CandidateMeld {
  mask: number;
  kind: RummyMeldKind;
  indices: number[];
}

function generateCandidateMelds(cards: readonly RummyCard[], wildJokerRank: Rank): CandidateMeld[] {
  const n = cards.length;
  const jokerIndices: number[] = [];
  const naturalBySuit: Record<Suit, number[]> = {
    spades: [],
    hearts: [],
    diamonds: [],
    clubs: [],
  };
  const nonJokerByRank: Partial<Record<Rank, number[]>> = {};

  for (let i = 0; i < n; i++) {
    const c = cards[i];
    if (isRummyJoker(c, wildJokerRank)) {
      jokerIndices.push(i);
    } else {
      const list = (nonJokerByRank[c.rank] = nonJokerByRank[c.rank] || []);
      list.push(i);
    }
    // Printed jokers can NEVER be natural cards in a pure sequence,
    // while wild-rank suited cards CAN participate naturally in a pure sequence!
    if (!c.isPrintedJoker) {
      naturalBySuit[c.suit].push(i);
    }
  }

  const seenMaskKind = new Set<string>();
  const melds: CandidateMeld[] = [];

  const addCandidate = (kind: RummyMeldKind, indices: number[]) => {
    let mask = 0;
    for (const idx of indices) mask |= 1 << idx;
    const key = `${kind}:${mask}`;
    if (seenMaskKind.has(key)) return;
    seenMaskKind.add(key);
    melds.push({ mask, kind, indices });
  };

  // 1. Pure Sequences (length 3..5, same suit, consecutive natural ranks, A low or A high)
  for (const suit of SUITS) {
    const suitIdx = naturalBySuit[suit];
    if (suitIdx.length < 3) continue;

    for (const highAce of [false, true]) {
      const byVal = new Map<number, number[]>();
      for (const idx of suitIdx) {
        const r = cards[idx].rank;
        const v = highAce && r === 'A' ? 14 : RANK_INDEX_LOW[r];
        const bucket = byVal.get(v) ?? [];
        bucket.push(idx);
        byVal.set(v, bucket);
      }
      const minV = highAce ? 2 : 1;
      const maxV = highAce ? 14 : 13;

      for (let start = minV; start <= maxV - 2; start++) {
        for (let len = 3; len <= 5 && start + len - 1 <= maxV; len++) {
          let ok = true;
          const chosen: number[] = [];
          for (let v = start; v < start + len; v++) {
            const b = byVal.get(v);
            if (!b || b.length === 0) {
              ok = false;
              break;
            }
            chosen.push(b[0]);
          }
          if (ok) {
            addCandidate('pure_sequence', chosen);
          }
        }
      }
    }
  }

  // 2. Impure Sequences (length 3..5, same suit, using >= 1 joker to fill gaps)
  if (jokerIndices.length > 0) {
    for (const suit of SUITS) {
      const suitNonJokers = naturalBySuit[suit].filter((idx) => !isRummyJoker(cards[idx], wildJokerRank));
      if (suitNonJokers.length === 0) continue;

      for (const highAce of [false, true]) {
        const byVal = new Map<number, number>();
        for (const idx of suitNonJokers) {
          const r = cards[idx].rank;
          const v = highAce && r === 'A' ? 14 : RANK_INDEX_LOW[r];
          if (!byVal.has(v)) byVal.set(v, idx);
        }

        const minV = highAce ? 2 : 1;
        const maxV = highAce ? 14 : 13;
        for (let start = minV; start <= maxV - 2; start++) {
          for (let len = 3; len <= 5 && start + len - 1 <= maxV; len++) {
            const present: number[] = [];
            for (let v = start; v < start + len; v++) {
              const found = byVal.get(v);
              if (found !== undefined) present.push(found);
            }
            const missing = len - present.length;
            if (present.length >= 1 && missing >= 1 && missing <= jokerIndices.length) {
              const chosen = [...present, ...jokerIndices.slice(0, missing)];
              addCandidate('impure_sequence', chosen);
            }
          }
        }
      }
    }

    // Pure-joker 3-card sequence fallback if holding 3+ jokers
    if (jokerIndices.length >= 3) {
      addCandidate('impure_sequence', jokerIndices.slice(0, 3));
    }
  }

  // 3. Sets (3 or 4 cards of identical rank, ALL DISTINCT SUITS, jokers allowed)
  for (const rank of STANDARD_RANKS) {
    const list = nonJokerByRank[rank] ?? [];
    if (list.length === 0) continue;
    // Deduplicate by suit (one card per distinct suit)
    const distinctSuitCards: number[] = [];
    const seenSuit = new Set<Suit>();
    for (const idx of list) {
      const s = cards[idx].suit;
      if (!seenSuit.has(s)) {
        seenSuit.add(s);
        distinctSuitCards.push(idx);
      }
    }

    // Natural 3-card or 4-card sets
    if (distinctSuitCards.length >= 3) {
      if (distinctSuitCards.length === 3) {
        addCandidate('set', distinctSuitCards);
      } else {
        addCandidate('set', distinctSuitCards); // 4-card set
        for (let skip = 0; skip < 4; skip++) {
          addCandidate(
            'set',
            distinctSuitCards.filter((_, idx) => idx !== skip)
          );
        }
      }
    }

    // Sets completed with 1 or 2 jokers
    if (jokerIndices.length >= 1 && distinctSuitCards.length >= 2) {
      // Pick 2 distinct-suit cards + 1 joker = 3-card set
      for (let a = 0; a < distinctSuitCards.length; a++) {
        for (let b = a + 1; b < distinctSuitCards.length; b++) {
          addCandidate('set', [distinctSuitCards[a], distinctSuitCards[b], jokerIndices[0]]);
        }
      }
      // 3 distinct-suit cards + 1 joker = 4-card set
      if (distinctSuitCards.length >= 3) {
        addCandidate('set', [...distinctSuitCards.slice(0, 3), jokerIndices[0]]);
      }
    }
    if (jokerIndices.length >= 2 && distinctSuitCards.length >= 1) {
      for (let a = 0; a < distinctSuitCards.length; a++) {
        addCandidate('set', [distinctSuitCards[a], jokerIndices[0], jokerIndices[1]]);
      }
    }
  }

  return melds;
}

/**
 * Computes the official optimal Indian 13-Card Rummy partition and penalty score.
 * Fast bitmask search with branch-and-bound memoization.
 */
export function evaluateRummyHand(
  cards: readonly RummyCard[],
  wildJokerRank: Rank
): RummyHandEvaluation {
  const n = cards.length;
  const fullMask = (1 << n) - 1;
  const cardPoints = cards.map((c) => getRummyCardPoints(c, wildJokerRank));
  const totalRawPoints = Math.min(
    RUMMY_MAX_PENALTY,
    cardPoints.reduce((acc, p) => acc + p, 0)
  );

  const candidates = generateCandidateMelds(cards, wildJokerRank);
  // Sort sequences first and larger melds first to find optimal solutions early
  candidates.sort((a, b) => {
    const prio = (k: RummyMeldKind) => (k === 'pure_sequence' ? 0 : k === 'impure_sequence' ? 1 : 2);
    if (prio(a.kind) !== prio(b.kind)) return prio(a.kind) - prio(b.kind);
    return b.indices.length - a.indices.length;
  });

  // Track best partition under Indian Rummy rules
  let bestScore = totalRawPoints;
  let bestValidShow = false;
  let bestHasPure = false;
  let bestSeqCount = 0;
  let bestChosen: CandidateMeld[] = [];

  // Map each card index to candidates containing it (for fast branching)
  const visited = new Set<string>();
  const currentChosen: CandidateMeld[] = [];
  let pureUsedMask = 0;

  const evaluateCurrent = (usedMask: number, hasPure: boolean, seqCount: number) => {
    const remMask = fullMask ^ usedMask;
    let remPts = 0;
    for (let i = 0; i < n; i++) {
      if (remMask & (1 << i)) remPts += cardPoints[i];
    }

    let score: number;
    let isValidShow = false;

    if (hasPure && seqCount >= 2) {
      score = Math.min(RUMMY_MAX_PENALTY, remPts);
      if (remMask === 0) {
        score = 0;
        isValidShow = true;
      }
    } else if (hasPure) {
      // Only pure sequences are protected until a 2nd sequence is formed
      const nonPureMask = fullMask ^ pureUsedMask;
      let nonPurePts = 0;
      for (let i = 0; i < n; i++) {
        if (nonPureMask & (1 << i)) nonPurePts += cardPoints[i];
      }
      score = Math.min(RUMMY_MAX_PENALTY, nonPurePts);
    } else {
      score = totalRawPoints;
    }

    const isBetter =
      (isValidShow && !bestValidShow) ||
      (isValidShow === bestValidShow &&
        (score < bestScore ||
          (score === bestScore && hasPure && !bestHasPure) ||
          (score === bestScore && hasPure === bestHasPure && seqCount > bestSeqCount) ||
          (score === bestScore &&
            hasPure === bestHasPure &&
            seqCount === bestSeqCount &&
            currentChosen.length > bestChosen.length)));

    if (isBetter) {
      bestScore = score;
      bestValidShow = isValidShow;
      bestHasPure = hasPure;
      bestSeqCount = seqCount;
      bestChosen = [...currentChosen];
    }
  };

  let steps = 0;
  const MAX_STEPS = 4500;

  const dfs = (startIdx: number, usedMask: number, hasPure: boolean, seqCount: number) => {
    if (bestValidShow || steps > MAX_STEPS) return;
    steps++;

    evaluateCurrent(usedMask, hasPure, seqCount);

    const stateKey = `${usedMask}:${hasPure ? 1 : 0}:${Math.min(seqCount, 2)}:${startIdx}`;
    if (visited.has(stateKey)) return;
    visited.add(stateKey);

    for (let i = startIdx; i < candidates.length; i++) {
      const m = candidates[i];
      if ((usedMask & m.mask) !== 0) continue;

      const prevPureMask = pureUsedMask;
      const nextHasPure = hasPure || m.kind === 'pure_sequence';
      const nextSeqCount =
        seqCount + (m.kind === 'pure_sequence' || m.kind === 'impure_sequence' ? 1 : 0);
      if (m.kind === 'pure_sequence') {
        pureUsedMask |= m.mask;
      }

      currentChosen.push(m);
      dfs(i + 1, usedMask | m.mask, nextHasPure, nextSeqCount);
      currentChosen.pop();
      pureUsedMask = prevPureMask;

      if (bestValidShow) return;
    }
  };

  dfs(0, 0, false, 0);

  let usedMask = 0;
  const melds: RummyMeld[] = bestChosen.map((m) => {
    usedMask |= m.mask;
    return {
      kind: m.kind,
      cards: m.indices.map((idx) => cards[idx]),
    };
  });

  const deadwood: RummyCard[] = [];
  for (let i = 0; i < n; i++) {
    if ((usedMask & (1 << i)) === 0) {
      deadwood.push(cards[i]);
    }
  }

  return {
    validShow: bestValidShow,
    hasPureSequence: bestHasPure,
    sequenceCount: bestSeqCount,
    melds,
    deadwood: sortRummyHandBySuit(deadwood, wildJokerRank),
    points: bestScore,
  };
}

export function findWinningDiscardIds(hand14: readonly RummyCard[], wildJokerRank: Rank): string[] {
  if (hand14.length !== 14) return [];
  const winners: string[] = [];
  for (let i = 0; i < hand14.length; i++) {
    const remaining = hand14.filter((_, idx) => idx !== i);
    const ev = evaluateRummyHand(remaining, wildJokerRank);
    if (ev.validShow) {
      winners.push(hand14[i].id);
    }
  }
  return winners;
}

function nextActiveSeat(seats: readonly RummySeatSummary[], fromSeat: number): number {
  const total = seats.length;
  for (let offset = 1; offset <= total; offset++) {
    const s = (fromSeat + offset) % total;
    if (!seats[s].dropped) return s;
  }
  return fromSeat;
}

function startRummyRound(
  players: SeatMeta[],
  seats: RummySeatSummary[],
  roundNumber: number,
  dealerSeat: number,
  rng: () => number = Math.random
): RummyState {
  const playerCount = seats.length;
  const fullDeck = shuffleCards(createRummyDeck(playerCount), rng) as RummyCard[];

  const hands: RummyCard[][] = Array.from({ length: playerCount }, () => []);
  let cursor = 0;
  for (let r = 0; r < 13; r++) {
    for (let s = 0; s < playerCount; s++) {
      hands[s].push(fullDeck[cursor++]);
    }
  }

  // Flip Wild Joker card
  const wildJokerCard = fullDeck[cursor++];
  const wildJokerRank: Rank = wildJokerCard.isPrintedJoker ? 'A' : wildJokerCard.rank;

  // Flip 1st open discard card
  const firstOpen = fullDeck[cursor++];
  const stock = fullDeck.slice(cursor);

  const freshSeats: RummySeatSummary[] = seats.map((s, idx) => ({
    ...s,
    cardCount: hands[idx].length,
    dropped: false,
    hasTakenTurn: false,
    lastRoundDelta: 0,
  }));

  const sortedHands = hands.map((h) => sortRummyHandBySuit(h, wildJokerRank));
  const starterSeat = (dealerSeat + 1) % playerCount;

  return {
    gameId: 'rummy',
    phase: 'drawing',
    roundNumber,
    dealerSeat,
    currentSeat: starterSeat,
    players,
    seats: freshSeats,
    hands: sortedHands,
    stock,
    discardPile: [firstOpen],
    wildJokerCard,
    wildJokerRank,
    drawnFromOpenCardId: null,
    winnerSeat: null,
    finishCard: null,
    roundBreakdown: [],
    statusMessage: `Round ${roundNumber} • Wild Joker: ${wildJokerCard.isPrintedJoker ? 'A (Printed Joker)' : wildJokerRank} • ${freshSeats[starterSeat].name} to draw`,
    turnCount: 0,
  };
}

function finalizeRummyRound(
  state: RummyState,
  winnerSeat: number,
  finishCard: RummyCard | null
): RummyState {
  const breakdown: RummyRoundBreakdown[] = [];
  const nextSeats = state.seats.map((seatInfo, idx) => {
    const ev = evaluateRummyHand(state.hands[idx], state.wildJokerRank);
    let delta = 0;
    if (idx === winnerSeat) {
      delta = 0;
    } else if (seatInfo.dropped) {
      delta = seatInfo.lastRoundDelta; // already set when dropped
    } else {
      delta = ev.points;
    }
    const nextTotal = seatInfo.totalPoints + (seatInfo.dropped ? 0 : delta);
    breakdown.push({
      seat: idx,
      name: seatInfo.name,
      isWinner: idx === winnerSeat,
      dropped: seatInfo.dropped,
      deltaPoints: delta,
      totalPoints: nextTotal,
      evaluation: ev,
    });
    return {
      ...seatInfo,
      totalPoints: nextTotal,
      roundsWon: seatInfo.roundsWon + (idx === winnerSeat ? 1 : 0),
      lastRoundDelta: delta,
      cardCount: state.hands[idx].length,
    };
  });

  const winnerName = nextSeats[winnerSeat].name;
  return {
    ...state,
    phase: 'round_over',
    seats: nextSeats,
    winnerSeat,
    finishCard,
    roundBreakdown: breakdown,
    drawnFromOpenCardId: null,
    statusMessage: `🏆 ${winnerName} declared valid Indian Rummy Show! (0 pts)`,
  };
}

function replenishStockIfNeeded(state: RummyState): { stock: RummyCard[]; discardPile: RummyCard[] } {
  if (state.stock.length > 0) {
    return { stock: state.stock, discardPile: state.discardPile };
  }
  if (state.discardPile.length <= 1) {
    return { stock: [], discardPile: state.discardPile };
  }
  const top = state.discardPile[state.discardPile.length - 1];
  const rest = shuffleCards(state.discardPile.slice(0, -1)) as RummyCard[];
  return {
    stock: rest,
    discardPile: [top],
  };
}

export const RUMMY_META: CardGameCatalogEntry = {
  id: 'rummy',
  name: 'Indian Rummy (13-Card)',
  shortName: 'Rummy',
  tagline: 'India’s classic 13-card Points Rummy • Pure Sequence, Jokers & Zero Real Money',
  description:
    'Free social 13-Card Indian Rummy for 2–6 players! Form a Pure Sequence, a 2nd Sequence, and valid Sets using Wild & Printed Jokers, then Declare Show for 0 points.',
  minPlayers: 2,
  maxPlayers: 6,
  teamBased: false,
  playable: true,
  badge: '2–6 Players • Free',
  rules: [
    {
      title: 'Objective (100% Free Social Rummy)',
      bullets: [
        'Every player is dealt 13 cards. One card is flipped as the Wild Joker (all cards of that rank become Jokers).',
        'Arrange all 13 cards into valid Sequences & Sets, then discard your 14th card onto the Finish Slot to Declare Show!',
      ],
    },
    {
      title: 'Mandatory Sequences & Valid Sets',
      bullets: [
        'Pure Sequence (Mandatory): 3+ consecutive cards of the same suit with NO jokers (e.g., 5♥-6♥-7♥ or Q♠-K♠-A♠).',
        '2nd Sequence (Mandatory): Another 3+ card same-suit sequence (Pure or Impure with Wild/Printed Jokers).',
        'Sets: 3 or 4 cards of the same rank in DIFFERENT suits (e.g., 8♠-8♥-8♦), jokers allowed.',
      ],
    },
    {
      title: 'Turn Flow & Scoring',
      bullets: [
        'Draw 1 card from either the Closed Deck or Open Discard Pile, then discard 1 card.',
        'Winner gets 0 penalty points. Opponents score their ungrouped cards (J/Q/K/A = 10, 2–10 = face value, Jokers = 0, capped at 80 pts).',
        'First-Turn Drop costs 20 pts; Middle Drop costs 40 pts. Lowest cumulative score leads!',
      ],
    },
  ],
};

export const rummyGame: CardGameDefinition<RummyState, RummyAction, RummyPlayerView> = {
  meta: RUMMY_META,

  createMatch(players: SeatMeta[], options?: { rng?: () => number }): RummyState {
    const seats: RummySeatSummary[] = players.map((p) => ({
      seat: p.seat,
      name: p.name,
      isBot: p.isBot,
      connected: p.connected,
      cardCount: 13,
      dropped: false,
      hasTakenTurn: false,
      totalPoints: 0,
      roundsWon: 0,
      lastRoundDelta: 0,
    }));
    return startRummyRound(players, seats, 1, 0, options?.rng ?? Math.random);
  },

  getActiveSeat(state: RummyState): number | null {
    if (state.phase === 'round_over') return null;
    return state.currentSeat;
  },

  getPlayerView(state: RummyState, seat: number): RummyPlayerView {
    const myHand = state.hands[seat] ?? [];
    const myEvaluation = evaluateRummyHand(myHand, state.wildJokerRank);
    const winningDiscardIds =
      state.phase === 'discarding' && state.currentSeat === seat
        ? findWinningDiscardIds(myHand, state.wildJokerRank)
        : [];
    const seatInfo = state.seats[seat];
    const activePlayers = state.seats.filter((s) => !s.dropped).length;
    const canDrop =
      state.phase === 'drawing' &&
      state.currentSeat === seat &&
      !seatInfo?.dropped &&
      activePlayers > 1;
    const dropCost = seatInfo?.hasTakenTurn ? RUMMY_MIDDLE_DROP_POINTS : RUMMY_FIRST_DROP_POINTS;

    return {
      gameId: 'rummy',
      phase: state.phase,
      roundNumber: state.roundNumber,
      dealerSeat: state.dealerSeat,
      currentSeat: state.currentSeat,
      viewerSeat: seat,
      seats: state.seats,
      myHand,
      myEvaluation,
      winningDiscardIds,
      stockCount: state.stock.length,
      topDiscard:
        state.discardPile.length > 0 ? state.discardPile[state.discardPile.length - 1] : null,
      discardCount: state.discardPile.length,
      wildJokerCard: state.wildJokerCard,
      wildJokerRank: state.wildJokerRank,
      drawnFromOpenCardId: state.currentSeat === seat ? state.drawnFromOpenCardId : null,
      canDrop,
      dropCost,
      winnerSeat: state.winnerSeat,
      finishCard: state.finishCard,
      roundBreakdown: state.roundBreakdown,
      statusMessage: state.statusMessage,
    };
  },

  applyAction(state: RummyState, seat: number, action: RummyAction): ActionResult<RummyState> {
    if (action.type === 'next_round') {
      if (state.phase !== 'round_over') {
        return { ok: false, state, error: 'Round is still in progress.' };
      }
      const nextDealer = (state.dealerSeat + 1) % state.seats.length;
      return {
        ok: true,
        state: startRummyRound(state.players, state.seats, state.roundNumber + 1, nextDealer),
      };
    }

    if (state.phase === 'round_over') {
      return { ok: false, state, error: 'Round is over. Tap Next Round.' };
    }
    if (seat !== state.currentSeat) {
      return { ok: false, state, error: 'Wait for your turn.' };
    }

    if (action.type === 'drop') {
      if (state.phase !== 'drawing') {
        return { ok: false, state, error: 'You can only drop before drawing a card.' };
      }
      const seatInfo = state.seats[seat];
      const penalty = seatInfo.hasTakenTurn ? RUMMY_MIDDLE_DROP_POINTS : RUMMY_FIRST_DROP_POINTS;
      const nextSeats = state.seats.map((s, idx) =>
        idx === seat
          ? {
              ...s,
              dropped: true,
              lastRoundDelta: penalty,
              totalPoints: s.totalPoints + penalty,
            }
          : s
      );
      const remaining = nextSeats.filter((s) => !s.dropped);
      if (remaining.length <= 1) {
        const loneWinner = remaining[0]?.seat ?? (seat + 1) % nextSeats.length;
        return {
          ok: true,
          state: finalizeRummyRound({ ...state, seats: nextSeats }, loneWinner, null),
        };
      }
      const nextSeat = nextActiveSeat(nextSeats, seat);
      return {
        ok: true,
        state: {
          ...state,
          seats: nextSeats,
          currentSeat: nextSeat,
          phase: 'drawing',
          drawnFromOpenCardId: null,
          statusMessage: `${seatInfo.name} dropped (-${penalty} pts) • ${nextSeats[nextSeat].name} to draw`,
        },
      };
    }

    if (action.type === 'draw_closed') {
      if (state.phase !== 'drawing') {
        return { ok: false, state, error: 'Already drew this turn—discard a card.' };
      }
      const { stock, discardPile } = replenishStockIfNeeded(state);
      if (stock.length === 0) {
        // Rare stalemate: lowest deadwood wins
        let bestSeat = seat;
        let bestPts = 999;
        for (const s of state.seats) {
          if (s.dropped) continue;
          const pts = evaluateRummyHand(state.hands[s.seat], state.wildJokerRank).points;
          if (pts < bestPts) {
            bestPts = pts;
            bestSeat = s.seat;
          }
        }
        return { ok: true, state: finalizeRummyRound(state, bestSeat, null) };
      }
      const drawn = stock[stock.length - 1];
      const nextStock = stock.slice(0, -1);
      const nextHands = state.hands.map((h, idx) =>
        idx === seat ? sortRummyHandBySuit([...h, drawn], state.wildJokerRank) : h
      );
      const nextSeats = state.seats.map((s, idx) =>
        idx === seat ? { ...s, cardCount: nextHands[idx].length, hasTakenTurn: true } : s
      );
      return {
        ok: true,
        state: {
          ...state,
          phase: 'discarding',
          stock: nextStock,
          discardPile,
          hands: nextHands,
          seats: nextSeats,
          drawnFromOpenCardId: null,
          statusMessage: `${nextSeats[seat].name} drew from Closed Deck • Discard 1 card or Declare`,
        },
      };
    }

    if (action.type === 'draw_open') {
      if (state.phase !== 'drawing') {
        return { ok: false, state, error: 'Already drew this turn—discard a card.' };
      }
      if (state.discardPile.length === 0) {
        return { ok: false, state, error: 'Open pile is empty—draw from Closed Deck.' };
      }
      const drawn = state.discardPile[state.discardPile.length - 1];
      const nextDiscard = state.discardPile.slice(0, -1);
      const nextHands = state.hands.map((h, idx) =>
        idx === seat ? sortRummyHandBySuit([...h, drawn], state.wildJokerRank) : h
      );
      const nextSeats = state.seats.map((s, idx) =>
        idx === seat ? { ...s, cardCount: nextHands[idx].length, hasTakenTurn: true } : s
      );
      return {
        ok: true,
        state: {
          ...state,
          phase: 'discarding',
          discardPile: nextDiscard,
          hands: nextHands,
          seats: nextSeats,
          drawnFromOpenCardId: drawn.id,
          statusMessage: `${nextSeats[seat].name} picked ${drawn.isPrintedJoker ? '🃏 Joker' : `${drawn.rank}`} from Open Pile • Discard 1 card`,
        },
      };
    }

    if (action.type === 'discard' || action.type === 'declare') {
      if (state.phase !== 'discarding') {
        return { ok: false, state, error: 'Draw a card first.' };
      }
      const hand = state.hands[seat];
      const card = hand.find((c) => c.id === action.cardId);
      if (!card) {
        return { ok: false, state, error: 'Card not found in hand.' };
      }
      if (
        action.type === 'discard' &&
        state.drawnFromOpenCardId &&
        card.id === state.drawnFromOpenCardId &&
        hand.length > 1
      ) {
        return {
          ok: false,
          state,
          error: 'Discard a different card than the one you just picked from the Open Pile.',
        };
      }

      const remaining = hand.filter((c) => c.id !== card.id);

      if (action.type === 'declare') {
        const eval13 = evaluateRummyHand(remaining, state.wildJokerRank);
        if (!eval13.validShow) {
          return {
            ok: false,
            state,
            error:
              'Invalid Declare: you need all 13 cards grouped with at least 1 Pure Sequence and 1 more Sequence.',
          };
        }
        const nextHands = state.hands.map((h, idx) => (idx === seat ? remaining : h));
        return {
          ok: true,
          state: finalizeRummyRound({ ...state, hands: nextHands }, seat, card),
        };
      }

      // Standard discard
      const nextHands = state.hands.map((h, idx) => (idx === seat ? remaining : h));
      const nextDiscard = [...state.discardPile, card];
      const nextSeats = state.seats.map((s, idx) =>
        idx === seat ? { ...s, cardCount: remaining.length } : s
      );
      const nextSeat = nextActiveSeat(nextSeats, seat);

      // Guard against runaway bot games (e.g. > 180 total turns): settle by lowest deadwood
      const nextTurnCount = state.turnCount + 1;
      if (nextTurnCount >= 180) {
        let bestSeat = seat;
        let bestPts = 999;
        for (const s of nextSeats) {
          if (s.dropped) continue;
          const pts = evaluateRummyHand(nextHands[s.seat], state.wildJokerRank).points;
          if (pts < bestPts) {
            bestPts = pts;
            bestSeat = s.seat;
          }
        }
        return {
          ok: true,
          state: finalizeRummyRound(
            { ...state, hands: nextHands, discardPile: nextDiscard, seats: nextSeats },
            bestSeat,
            card
          ),
        };
      }

      return {
        ok: true,
        state: {
          ...state,
          phase: 'drawing',
          hands: nextHands,
          discardPile: nextDiscard,
          seats: nextSeats,
          currentSeat: nextSeat,
          drawnFromOpenCardId: null,
          turnCount: nextTurnCount,
          statusMessage: `${nextSeats[nextSeat].name}’s turn • Draw from Closed Deck or Open Pile`,
        },
      };
    }

    return { ok: false, state, error: 'Unsupported Rummy action.' };
  },

  computeBotAction(state: RummyState, seat: number): RummyAction | null {
    if (state.phase === 'round_over' || state.currentSeat !== seat) return null;
    const hand = state.hands[seat];

    if (state.phase === 'drawing') {
      const top =
        state.discardPile.length > 0 ? state.discardPile[state.discardPile.length - 1] : null;
      if (top) {
        // Always pick a Joker from the open pile
        if (isRummyJoker(top, state.wildJokerRank)) {
          return { type: 'draw_open' };
        }
        const beforeEv = evaluateRummyHand(hand, state.wildJokerRank);
        const withTop = [...hand, top];
        // Check if picking top gives an immediate valid Show or meaningfully reduces deadwood!
        const winIds = findWinningDiscardIds(withTop, state.wildJokerRank);
        if (winIds.length > 0) {
          return { type: 'draw_open' };
        }
        let bestAfterPts = 999;
        let improvesStructure = false;
        for (const c of withTop) {
          if (c.id === top.id) continue;
          const ev = evaluateRummyHand(
            withTop.filter((x) => x.id !== c.id),
            state.wildJokerRank
          );
          if (ev.points < bestAfterPts) bestAfterPts = ev.points;
          if (
            (ev.hasPureSequence && !beforeEv.hasPureSequence) ||
            (ev.sequenceCount > beforeEv.sequenceCount && ev.points <= beforeEv.points)
          ) {
            improvesStructure = true;
          }
        }
        if (improvesStructure || bestAfterPts <= beforeEv.points - 6) {
          return { type: 'draw_open' };
        }
      }
      return { type: 'draw_closed' };
    }

    if (state.phase === 'discarding') {
      // 1. Check if we can declare right now!
      const winningDiscards = findWinningDiscardIds(hand, state.wildJokerRank);
      if (winningDiscards.length > 0) {
        return { type: 'declare', cardId: winningDiscards[0] };
      }

      // 2. Otherwise pick the discard that minimizes resulting deadwood & maximizes meld progress
      let bestCardId = hand[0].id;
      let bestHeuristic = Infinity;

      for (const candidate of hand) {
        if (
          state.drawnFromOpenCardId &&
          candidate.id === state.drawnFromOpenCardId &&
          hand.length > 1
        ) {
          continue;
        }
        // Never eagerly throw away a Joker!
        const jokerPenalty = isRummyJoker(candidate, state.wildJokerRank) ? 60 : 0;
        const rem = hand.filter((c) => c.id !== candidate.id);
        const ev = evaluateRummyHand(rem, state.wildJokerRank);

        // Reward keeping connected same-suit neighbors in deadwood
        let synergyBonus = 0;
        for (let i = 0; i < ev.deadwood.length; i++) {
          for (let j = i + 1; j < ev.deadwood.length; j++) {
            const a = ev.deadwood[i];
            const b = ev.deadwood[j];
            if (a.suit === b.suit && Math.abs(RANK_INDEX_LOW[a.rank] - RANK_INDEX_LOW[b.rank]) <= 2) {
              synergyBonus += 2.5;
            }
            if (a.rank === b.rank && a.suit !== b.suit) {
              synergyBonus += 1.5;
            }
          }
        }

        const heuristic =
          ev.points +
          jokerPenalty -
          (ev.hasPureSequence ? 18 : 0) -
          ev.sequenceCount * 7 -
          ev.melds.length * 4 -
          synergyBonus -
          getRummyCardPoints(candidate, state.wildJokerRank) * 0.15;

        if (heuristic < bestHeuristic) {
          bestHeuristic = heuristic;
          bestCardId = candidate.id;
        }
      }

      return { type: 'discard', cardId: bestCardId };
    }

    return null;
  },
};
