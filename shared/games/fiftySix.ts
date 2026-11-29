import { Card, Rank, Suit, SUITS, SUIT_SYMBOL, shuffleCards, sortHand } from '../cards.js';
import { ActionResult, CardGameCatalogEntry, CardGameDefinition, SeatMeta } from '../engine.js';
import {
  CARD_POINTS,
  CompletedTrick,
  DEFAULT_TARGET_SCORE,
  PublicSeatInfo,
  RANK_POWER,
  RoundSummary,
  TrickPlay,
  getCardPoints,
  getTeamForSeat,
} from './twentyEight.js';

export const FIFTY_SIX_RANKS: readonly Rank[] = ['J', '9', 'A', '10', 'K', 'Q'] as const;
export const FIFTY_SIX_MIN_BID = 28;
export const FIFTY_SIX_MAX_BID = 56;

export function createFiftySixDeck(): Card[] {
  const deck: Card[] = [];
  for (let copy = 1; copy <= 2; copy++) {
    for (const suit of SUITS) {
      for (const rank of FIFTY_SIX_RANKS) {
        deck.push({ id: `${rank}-${suit}-${copy}`, suit, rank });
      }
    }
  }
  return deck;
}

export function getFiftySixStake(bid: number): number {
  if (bid >= 56) return 4;
  if (bid >= 48) return 3;
  if (bid >= 40) return 2;
  return 1;
}

export type FiftySixPhase =
  | 'bidding'
  | 'select_trump'
  | 'playing'
  | 'round_over'
  | 'match_over';

export interface FiftySixState {
  gameId: 'fifty-six';
  phase: FiftySixPhase;
  players: SeatMeta[];
  targetScore: number;
  matchScores: [number, number];
  roundNumber: number;
  dealerSeat: number;
  currentSeat: number;
  redealCount: number;

  hands: Card[][];

  highestBid: number | null;
  bidderSeat: number | null;
  passedSeats: number[];
  seatBids: (number | 'pass' | null)[];

  trumpSuit: Suit | null;
  hiddenTrumpCard: Card | null;
  revealedTrumpCard: Card | null;
  trumpRevealed: boolean;
  trumpRevealedBy: number | null;
  mustPlayTrumpSeat: number | null;

  trickNumber: number; // 1..8
  currentTrick: TrickPlay[];
  pendingTrickResolution: CompletedTrick | null;
  lastCompletedTrick: CompletedTrick | null;
  teamCardPoints: [number, number];
  teamTricksWon: [number, number];

  statusMessage: string;
  lastRoundSummary: RoundSummary | null;
  roundHistory: RoundSummary[];
  winnerTeam: 0 | 1 | null;
}

export type FiftySixAction =
  | { type: 'bid'; amount: number }
  | { type: 'pass' }
  | { type: 'select_trump'; cardId: string }
  | { type: 'reveal_trump' }
  | { type: 'play_card'; cardId: string }
  | { type: 'next_round' }
  | { type: 'new_match' };

export interface FiftySixPlayerView {
  gameId: 'fifty-six';
  viewerSeat: number;
  phase: FiftySixPhase;
  targetScore: number;
  matchScores: [number, number];
  roundNumber: number;
  dealerSeat: number;
  currentSeat: number;
  seats: PublicSeatInfo[];

  myHand: Card[];
  myHiddenTrumpCard: Card | null;
  legalCardIds: string[];
  canRevealTrump: boolean;
  mustPlayTrump: boolean;
  canBid: boolean;
  minAllowedBid: number;
  canPass: boolean;

  highestBid: number | null;
  bidderSeat: number | null;
  trumpRevealed: boolean;
  trumpSuit: Suit | null;
  revealedTrumpCard: Card | null;
  trumpRevealedBy: number | null;

  trickNumber: number;
  currentTrick: TrickPlay[];
  pendingTrickResolution: CompletedTrick | null;
  lastCompletedTrick: CompletedTrick | null;
  teamCardPoints: [number, number];
  teamTricksWon: [number, number];

  statusMessage: string;
  lastRoundSummary: RoundSummary | null;
  roundHistory: RoundSummary[];
  winnerTeam: 0 | 1 | null;
}

function dealFiftySixRound(
  base: Pick<
    FiftySixState,
    'players' | 'targetScore' | 'matchScores' | 'roundNumber' | 'dealerSeat' | 'redealCount' | 'roundHistory'
  >,
  rng: () => number = Math.random,
  statusMessage?: string
): FiftySixState {
  const deck = shuffleCards(createFiftySixDeck(), rng);
  const hands: Card[][] = Array.from({ length: 6 }, (_, p) =>
    sortHand(deck.slice(p * 8, p * 8 + 8), FIFTY_SIX_RANKS)
  );
  const firstSeat = (base.dealerSeat + 1) % 6;

  return {
    gameId: 'fifty-six',
    phase: 'bidding',
    players: base.players.map((p, idx) => ({ ...p, seat: idx, team: getTeamForSeat(idx) })),
    targetScore: base.targetScore,
    matchScores: [...base.matchScores] as [number, number],
    roundNumber: base.roundNumber,
    dealerSeat: base.dealerSeat,
    currentSeat: firstSeat,
    redealCount: base.redealCount,

    hands,

    highestBid: null,
    bidderSeat: null,
    passedSeats: [],
    seatBids: [null, null, null, null, null, null],

    trumpSuit: null,
    hiddenTrumpCard: null,
    revealedTrumpCard: null,
    trumpRevealed: false,
    trumpRevealedBy: null,
    mustPlayTrumpSeat: null,

    trickNumber: 1,
    currentTrick: [],
    pendingTrickResolution: null,
    lastCompletedTrick: null,
    teamCardPoints: [0, 0],
    teamTricksWon: [0, 0],

    statusMessage:
      statusMessage ?? `${base.players[firstSeat].name} starts bidding (minimum ${FIFTY_SIX_MIN_BID}).`,
    lastRoundSummary: null,
    roundHistory: [...base.roundHistory],
    winnerTeam: null,
  };
}

function findNextActiveBidder6(fromSeat: number, passedSeats: number[]): number | null {
  for (let offset = 1; offset <= 6; offset++) {
    const candidate = (fromSeat + offset) % 6;
    if (!passedSeats.includes(candidate)) return candidate;
  }
  return null;
}

export function canSeatRevealTrump56(state: FiftySixState, seat: number): boolean {
  if (state.phase !== 'playing') return false;
  if (state.pendingTrickResolution) return false;
  if (state.currentSeat !== seat) return false;
  if (state.trumpRevealed) return false;
  if (state.currentTrick.length === 0) return false;

  const ledSuit = state.currentTrick[0].card.suit;
  return !state.hands[seat].some((c) => c.suit === ledSuit);
}

export function getLegalFiftySixCards(state: FiftySixState, seat: number): Card[] {
  if (state.pendingTrickResolution || state.currentSeat !== seat) return [];
  const hand = state.hands[seat] ?? [];

  if (state.phase === 'select_trump') return hand;
  if (state.phase !== 'playing') return [];

  if (state.currentTrick.length === 0) {
    if (!state.trumpRevealed && seat === state.bidderSeat && state.trumpSuit) {
      const nonTrumps = hand.filter((c) => c.suit !== state.trumpSuit);
      if (nonTrumps.length > 0) return nonTrumps;
    }
    return hand;
  }

  if (state.mustPlayTrumpSeat === seat && state.trumpSuit) {
    const trumps = hand.filter((c) => c.suit === state.trumpSuit);
    if (trumps.length > 0) return trumps;
    return hand;
  }

  const ledSuit = state.currentTrick[0].card.suit;
  const sameSuit = hand.filter((c) => c.suit === ledSuit);
  return sameSuit.length > 0 ? sameSuit : hand;
}

/**
 * Resolves a 6-card trick in 56.
 * Strict `>` ensures authentic 56 tiebreaker: when two identical cards are played,
 * the FIRST one played wins!
 */
function resolveFiftySixTrick(plays: TrickPlay[]): {
  winnerSeat: number;
  points: number;
  highlight?: 'jack_cut';
} {
  const ledSuit = plays[0].card.suit;
  let winner = plays[0];

  for (let i = 1; i < plays.length; i++) {
    const candidate = plays[i];
    if (candidate.playedAsTrump && !winner.playedAsTrump) {
      winner = candidate;
    } else if (candidate.playedAsTrump && winner.playedAsTrump) {
      if (RANK_POWER[candidate.card.rank] > RANK_POWER[winner.card.rank]) {
        winner = candidate;
      }
    } else if (!winner.playedAsTrump && candidate.card.suit === ledSuit) {
      if (RANK_POWER[candidate.card.rank] > RANK_POWER[winner.card.rank]) {
        winner = candidate;
      }
    }
  }

  const points = plays.reduce((sum, p) => sum + getCardPoints(p.card), 0);
  const jackCut =
    winner.playedAsTrump &&
    plays.some(
      (p) =>
        p.seat !== winner.seat &&
        getTeamForSeat(p.seat) !== getTeamForSeat(winner.seat) &&
        p.card.rank === 'J'
    );

  return {
    winnerSeat: winner.seat,
    points,
    highlight: jackCut ? 'jack_cut' : undefined,
  };
}

function maybeAutoRevealForBidder56(state: FiftySixState): FiftySixState {
  if (
    state.phase === 'playing' &&
    !state.trumpRevealed &&
    state.bidderSeat !== null &&
    state.currentSeat === state.bidderSeat &&
    state.hands[state.bidderSeat].length === 0 &&
    state.hiddenTrumpCard !== null
  ) {
    const bidder = state.bidderSeat;
    const revealed = state.hiddenTrumpCard;
    const newHands = state.hands.map((h, i) =>
      i === bidder ? sortHand([...h, revealed], FIFTY_SIX_RANKS, state.trumpSuit) : h
    );
    return {
      ...state,
      hands: newHands,
      hiddenTrumpCard: null,
      revealedTrumpCard: revealed,
      trumpRevealed: true,
      trumpRevealedBy: bidder,
      statusMessage: `Last card! തുറുപ്പ് revealed: ${SUIT_SYMBOL[revealed.suit]} (${revealed.rank}${SUIT_SYMBOL[revealed.suit]}).`,
    };
  }
  return state;
}

function finalizeFiftySixTrickSweep(state: FiftySixState): FiftySixState {
  if (!state.pendingTrickResolution) return state;

  const completed = state.pendingTrickResolution;
  const winnerTeam = getTeamForSeat(completed.winnerSeat);
  const nextPoints: [number, number] = [...state.teamCardPoints] as [number, number];
  const nextTricks: [number, number] = [...state.teamTricksWon] as [number, number];
  nextPoints[winnerTeam] += completed.points;
  nextTricks[winnerTeam] += 1;

  if (state.trickNumber >= 8) {
    const bidderSeat = state.bidderSeat ?? 0;
    const biddingTeam = getTeamForSeat(bidderSeat);
    const bid = state.highestBid ?? FIFTY_SIX_MIN_BID;
    const bidMade = nextPoints[biddingTeam] >= bid;
    const stake = getFiftySixStake(bid);
    const roundWinnerTeam: 0 | 1 = bidMade ? biddingTeam : ((1 - biddingTeam) as 0 | 1);

    const nextMatchScores: [number, number] = [...state.matchScores] as [number, number];
    nextMatchScores[roundWinnerTeam] += stake;

    const trumpCard = state.revealedTrumpCard ?? state.hiddenTrumpCard!;
    const trumpSuit = state.trumpSuit ?? trumpCard.suit;

    const summary: RoundSummary = {
      roundNumber: state.roundNumber,
      bidderSeat,
      biddingTeam,
      bid,
      trumpSuit,
      trumpCard,
      teamCardPoints: nextPoints,
      teamTricksWon: nextTricks,
      bidMade,
      roundWinnerTeam,
      stake,
      matchScoresAfter: nextMatchScores,
    };

    const matchWinner: 0 | 1 | null =
      nextMatchScores[0] >= state.targetScore
        ? 0
        : nextMatchScores[1] >= state.targetScore
          ? 1
          : null;

    const msg = bidMade
      ? `Bid of ${bid} made with ${nextPoints[biddingTeam]} pts (+${stake})!`
      : `Bid of ${bid} set (${nextPoints[biddingTeam]} pts). Defenders score +${stake}!`;

    return {
      ...state,
      phase: matchWinner !== null ? 'match_over' : 'round_over',
      currentTrick: [],
      pendingTrickResolution: null,
      lastCompletedTrick: completed,
      teamCardPoints: nextPoints,
      teamTricksWon: nextTricks,
      matchScores: nextMatchScores,
      lastRoundSummary: summary,
      roundHistory: [...state.roundHistory, summary],
      winnerTeam: matchWinner,
      statusMessage: msg,
    };
  }

  return maybeAutoRevealForBidder56({
    ...state,
    trickNumber: state.trickNumber + 1,
    currentSeat: completed.winnerSeat,
    currentTrick: [],
    pendingTrickResolution: null,
    lastCompletedTrick: completed,
    teamCardPoints: nextPoints,
    teamTricksWon: nextTricks,
    statusMessage: `${state.players[completed.winnerSeat].name} won the trick (+${completed.points} pts) and leads next.`,
  });
}

function evaluateEightCards56(hand: Card[]): { bestSuit: Suit; bestCard: Card; maxBid: number } {
  const bySuit: Record<Suit, Card[]> = { spades: [], hearts: [], diamonds: [], clubs: [] };
  for (const c of hand) bySuit[c.suit].push(c);

  let bestSuit: Suit = hand[0].suit;
  let bestScore = -1;
  for (const suit of SUITS) {
    const cards = bySuit[suit];
    if (cards.length === 0) continue;
    const pts = cards.reduce((s, c) => s + (CARD_POINTS[c.rank] ?? 0), 0);
    const jacks = cards.filter((c) => c.rank === 'J').length;
    const nines = cards.filter((c) => c.rank === '9').length;
    const score = cards.length * 2.5 + pts * 1.2 + jacks * 3 + nines * 1.5;
    if (score > bestScore) {
      bestScore = score;
      bestSuit = suit;
    }
  }

  const totalPoints = hand.reduce((s, c) => s + getCardPoints(c), 0);
  const trumpLen = bySuit[bestSuit].length;
  const trumpJacks = bySuit[bestSuit].filter((c) => c.rank === 'J').length;

  let maxBid = 27;
  if (totalPoints >= 8 || (trumpLen >= 3 && trumpJacks >= 1)) maxBid = 28;
  if (totalPoints >= 10 && trumpLen >= 3) maxBid = 30;
  if (totalPoints >= 12 && trumpLen >= 3) maxBid = 32;
  if (totalPoints >= 14 && trumpLen >= 4) maxBid = 35;
  if (totalPoints >= 16 && trumpJacks >= 1 && trumpLen >= 4) maxBid = 38;
  if (totalPoints >= 19 && trumpLen >= 5) maxBid = 40;

  const suitCards = [...bySuit[bestSuit]].sort((a, b) => RANK_POWER[a.rank] - RANK_POWER[b.rank]);
  return { bestSuit, bestCard: suitCards[0], maxBid };
}

function computeFiftySixBotMove(state: FiftySixState, seat: number): FiftySixAction | null {
  if (state.pendingTrickResolution || state.currentSeat !== seat) return null;
  const hand = state.hands[seat];

  if (state.phase === 'bidding') {
    const minNeeded = state.highestBid === null ? FIFTY_SIX_MIN_BID : state.highestBid + 1;
    const { maxBid } = evaluateEightCards56(hand);

    if (state.bidderSeat !== null && getTeamForSeat(state.bidderSeat) === getTeamForSeat(seat)) {
      if (maxBid <= (state.highestBid ?? 0) + 2) return { type: 'pass' };
    }

    const lastChanceNoBid = state.highestBid === null && state.passedSeats.length === 5;
    if (minNeeded <= maxBid || (lastChanceNoBid && maxBid >= 27)) {
      return { type: 'bid', amount: Math.min(FIFTY_SIX_MAX_BID, minNeeded) };
    }
    return { type: 'pass' };
  }

  if (state.phase === 'select_trump') {
    const { bestCard } = evaluateEightCards56(hand);
    return { type: 'select_trump', cardId: bestCard.id };
  }

  if (state.phase === 'playing') {
    const legal = getLegalFiftySixCards(state, seat);
    if (legal.length === 0) return null;

    if (state.currentTrick.length === 0) {
      const jacks = legal.filter((c) => c.rank === 'J');
      if (jacks.length > 0) return { type: 'play_card', cardId: jacks[0].id };
      const low = [...legal].sort(
        (a, b) => getCardPoints(a) - getCardPoints(b) || RANK_POWER[a.rank] - RANK_POWER[b.rank]
      );
      return { type: 'play_card', cardId: low[0].id };
    }

    const currentWin = resolveFiftySixTrick(state.currentTrick);
    const partnerWinning = getTeamForSeat(currentWin.winnerSeat) === getTeamForSeat(seat);

    if (canSeatRevealTrump56(state, seat)) {
      const worthReveal =
        !partnerWinning && (currentWin.points >= 3 || state.currentTrick.length >= 4 || state.trickNumber >= 4);
      if (worthReveal) return { type: 'reveal_trump' };
    }

    const winningCards = legal.filter((card) => {
      const sim: TrickPlay[] = [
        ...state.currentTrick,
        { seat, card, playedAsTrump: state.trumpRevealed && card.suit === state.trumpSuit },
      ];
      return resolveFiftySixTrick(sim).winnerSeat === seat;
    });

    if (partnerWinning) {
      const safe =
        state.currentTrick.length >= 4 ||
        state.currentTrick.some(
          (p) => p.seat === currentWin.winnerSeat && (p.card.rank === 'J' || p.playedAsTrump)
        );
      if (safe) {
        const feed = [...legal].sort((a, b) => {
          const sa = a.rank === 'J' ? 0.5 : getCardPoints(a);
          const sb = b.rank === 'J' ? 0.5 : getCardPoints(b);
          return sb - sa || RANK_POWER[a.rank] - RANK_POWER[b.rank];
        });
        return { type: 'play_card', cardId: feed[0].id };
      }
      const dump = [...legal].sort(
        (a, b) => getCardPoints(a) - getCardPoints(b) || RANK_POWER[a.rank] - RANK_POWER[b.rank]
      );
      return { type: 'play_card', cardId: dump[0].id };
    }

    if (winningCards.length > 0) {
      const cheapest = [...winningCards].sort((a, b) => {
        const at = state.trumpRevealed && a.suit === state.trumpSuit ? 1 : 0;
        const bt = state.trumpRevealed && b.suit === state.trumpSuit ? 1 : 0;
        if (at !== bt) return at - bt;
        return RANK_POWER[a.rank] - RANK_POWER[b.rank];
      });
      return { type: 'play_card', cardId: cheapest[0].id };
    }

    const dump = [...legal].sort(
      (a, b) => getCardPoints(a) - getCardPoints(b) || RANK_POWER[a.rank] - RANK_POWER[b.rank]
    );
    return { type: 'play_card', cardId: dump[0].id };
  }

  return null;
}

export const FIFTY_SIX_META: CardGameCatalogEntry = {
  id: 'fifty-six',
  name: '56 (Fifty-Six)',
  shortName: '56',
  tagline: '6-player double-deck Kerala 3v3 classic with hidden trump',
  description:
    'The high-stakes big brother of 28! Two 24-card decks (48 cards, 56 points), 3v3 alternating partnerships, bidding from 28 to 56, and first-played tiebreaks.',
  minPlayers: 6,
  maxPlayers: 6,
  exactPlayers: 6,
  teamBased: true,
  playable: true,
  badge: 'Playable Now',
  rules: [
    {
      title: 'Double Deck & 3v3 Partnerships (56 Points)',
      bullets: [
        '48 cards total: TWO copies of J, 9, A, 10, K, Q in all 4 suits (8 cards per player).',
        'Points: Jack = 3 • Nine = 2 • Ace = 1 • Ten = 1 • K, Q = 0 (14 pts per suit × 4 = 56 total).',
        '6 players sit alternating around the mat: Team A (Seats 1, 3, 5) vs Team B (Seats 2, 4, 6).',
      ],
    },
    {
      title: 'Bidding (28 to 56) & Hidden Trump',
      bullets: [
        'All 8 cards are dealt before bidding begins (counter-clockwise).',
        'Minimum opening bid is 28 (up to 56). The highest bidder hides 1 card face-down as തുറുപ്പ് (Trump).',
        'Identical-Card Rule: If two identical cards (e.g. both J♠) are played in the same trick, the FIRST one played wins!',
      ],
    },
    {
      title: 'Stakes & Match Scoring',
      bullets: [
        'Bid 28–39 = 1 pt • 40–47 = 2 pts • 48–55 = 3 pts • Full 56 = 4 pts.',
        'First partnership to reach the target match score (default 6) wins!',
      ],
    },
  ],
};

export const fiftySixGame: CardGameDefinition<FiftySixState, FiftySixAction, FiftySixPlayerView> = {
  meta: FIFTY_SIX_META,

  createMatch(players, options) {
    if (players.length !== 6) {
      throw new Error('56 requires exactly 6 players.');
    }
    return dealFiftySixRound(
      {
        players,
        targetScore: options?.targetScore ?? DEFAULT_TARGET_SCORE,
        matchScores: [0, 0],
        roundNumber: 1,
        dealerSeat: 0,
        redealCount: 0,
        roundHistory: [],
      },
      options?.rng
    );
  },

  getActiveSeat(state) {
    if (state.pendingTrickResolution) return null;
    if (state.phase === 'round_over' || state.phase === 'match_over') return null;
    return state.currentSeat;
  },

  hasPendingTransition(state) {
    return state.pendingTrickResolution !== null;
  },

  advanceTransition(state) {
    return finalizeFiftySixTrickSweep(state);
  },

  getPlayerView(state, viewerSeat) {
    const isBidder = state.bidderSeat === viewerSeat;
    const canSeeTrump = state.trumpRevealed || isBidder;
    const legal = getLegalFiftySixCards(state, viewerSeat);
    const minAllowedBid = state.highestBid === null ? FIFTY_SIX_MIN_BID : state.highestBid + 1;
    const isMyTurn = state.currentSeat === viewerSeat && !state.pendingTrickResolution;

    return {
      gameId: 'fifty-six',
      viewerSeat,
      phase: state.phase,
      targetScore: state.targetScore,
      matchScores: state.matchScores,
      roundNumber: state.roundNumber,
      dealerSeat: state.dealerSeat,
      currentSeat: state.currentSeat,
      seats: state.players.map((p, seat) => ({
        seat,
        name: p.name,
        isBot: p.isBot,
        connected: p.connected,
        team: getTeamForSeat(seat),
        cardCount: state.hands[seat]?.length ?? 0,
        hasHiddenTrump:
          state.bidderSeat === seat && !state.trumpRevealed && state.hiddenTrumpCard !== null,
        lastBid: state.seatBids[seat],
        hasPassed: state.passedSeats.includes(seat),
      })),

      myHand: sortHand(
        state.hands[viewerSeat] ?? [],
        FIFTY_SIX_RANKS,
        canSeeTrump ? state.trumpSuit : null
      ),
      myHiddenTrumpCard: isBidder && !state.trumpRevealed ? state.hiddenTrumpCard : null,
      legalCardIds: legal.map((c) => c.id),
      canRevealTrump: canSeatRevealTrump56(state, viewerSeat),
      mustPlayTrump: state.mustPlayTrumpSeat === viewerSeat,
      canBid: isMyTurn && state.phase === 'bidding' && minAllowedBid <= FIFTY_SIX_MAX_BID,
      minAllowedBid,
      canPass: isMyTurn && state.phase === 'bidding',

      highestBid: state.highestBid,
      bidderSeat: state.bidderSeat,
      trumpRevealed: state.trumpRevealed,
      trumpSuit: canSeeTrump ? state.trumpSuit : null,
      revealedTrumpCard: state.trumpRevealed ? state.revealedTrumpCard : null,
      trumpRevealedBy: state.trumpRevealedBy,

      trickNumber: state.trickNumber,
      currentTrick: state.currentTrick,
      pendingTrickResolution: state.pendingTrickResolution,
      lastCompletedTrick: state.lastCompletedTrick,
      teamCardPoints: state.teamCardPoints,
      teamTricksWon: state.teamTricksWon,

      statusMessage: state.statusMessage,
      lastRoundSummary: state.lastRoundSummary,
      roundHistory: state.roundHistory,
      winnerTeam: state.winnerTeam,
    };
  },

  applyAction(state, seat, action): ActionResult<FiftySixState> {
    if (action.type === 'next_round') {
      if (state.phase !== 'round_over') return { ok: false, state, error: 'Round is not over yet.' };
      return {
        ok: true,
        state: dealFiftySixRound({
          players: state.players,
          targetScore: state.targetScore,
          matchScores: state.matchScores,
          roundNumber: state.roundNumber + 1,
          dealerSeat: (state.dealerSeat + 1) % 6,
          redealCount: 0,
          roundHistory: state.roundHistory,
        }),
      };
    }

    if (action.type === 'new_match') {
      return {
        ok: true,
        state: dealFiftySixRound({
          players: state.players,
          targetScore: state.targetScore,
          matchScores: [0, 0],
          roundNumber: 1,
          dealerSeat: (state.dealerSeat + 1) % 6,
          redealCount: 0,
          roundHistory: [],
        }),
      };
    }

    if (state.pendingTrickResolution) return { ok: false, state, error: 'Waiting for trick to clear.' };
    if (seat !== state.currentSeat) return { ok: false, state, error: 'It is not your turn.' };

    if (state.phase === 'bidding') {
      if (action.type === 'bid') {
        const minAllowed = state.highestBid === null ? FIFTY_SIX_MIN_BID : state.highestBid + 1;
        if (!Number.isInteger(action.amount) || action.amount < minAllowed || action.amount > FIFTY_SIX_MAX_BID) {
          return { ok: false, state, error: `Bid must be between ${minAllowed} and ${FIFTY_SIX_MAX_BID}.` };
        }
        const seatBids = [...state.seatBids];
        seatBids[seat] = action.amount;

        const activeCount = 6 - state.passedSeats.length;
        if (action.amount === FIFTY_SIX_MAX_BID || activeCount <= 1) {
          return {
            ok: true,
            state: {
              ...state,
              phase: 'select_trump',
              highestBid: action.amount,
              bidderSeat: seat,
              seatBids,
              currentSeat: seat,
              statusMessage: `${state.players[seat].name} won the bid at ${action.amount}! Choosing hidden തുറുപ്പ്...`,
            },
          };
        }

        const nextSeat = findNextActiveBidder6(seat, state.passedSeats)!;
        return {
          ok: true,
          state: {
            ...state,
            highestBid: action.amount,
            bidderSeat: seat,
            seatBids,
            currentSeat: nextSeat,
            statusMessage: `${state.players[seat].name} bid ${action.amount}. ${state.players[nextSeat].name}'s turn.`,
          },
        };
      }

      if (action.type === 'pass') {
        const passedSeats = [...state.passedSeats, seat];
        const seatBids = [...state.seatBids];
        seatBids[seat] = 'pass';

        if (passedSeats.length === 6 && state.bidderSeat === null) {
          const nextDealer = (state.dealerSeat + 1) % 6;
          return {
            ok: true,
            state: dealFiftySixRound(
              {
                players: state.players,
                targetScore: state.targetScore,
                matchScores: state.matchScores,
                roundNumber: state.roundNumber,
                dealerSeat: nextDealer,
                redealCount: state.redealCount + 1,
                roundHistory: state.roundHistory,
              },
              Math.random,
              `All 6 players passed — redealing! ${state.players[(nextDealer + 1) % 6].name} bids first.`
            ),
          };
        }

        const remainingActive = [0, 1, 2, 3, 4, 5].filter((s) => !passedSeats.includes(s));
        if (state.bidderSeat !== null && remainingActive.length === 1 && remainingActive[0] === state.bidderSeat) {
          return {
            ok: true,
            state: {
              ...state,
              phase: 'select_trump',
              passedSeats,
              seatBids,
              currentSeat: state.bidderSeat,
              statusMessage: `${state.players[state.bidderSeat].name} won the bid at ${state.highestBid}! Choosing hidden തുറുപ്പ്...`,
            },
          };
        }

        const nextSeat = findNextActiveBidder6(seat, passedSeats)!;
        return {
          ok: true,
          state: {
            ...state,
            passedSeats,
            seatBids,
            currentSeat: nextSeat,
            statusMessage: `${state.players[seat].name} passed. ${state.players[nextSeat].name}'s turn.`,
          },
        };
      }

      return { ok: false, state, error: 'Expected bid or pass.' };
    }

    if (state.phase === 'select_trump') {
      if (action.type !== 'select_trump') {
        return { ok: false, state, error: 'Bidder must select a hidden trump card.' };
      }
      const chosen = state.hands[seat].find((c) => c.id === action.cardId);
      if (!chosen) return { ok: false, state, error: 'Card not in your hand.' };

      const nextHands = state.hands.map((h, idx) =>
        idx === seat
          ? sortHand(h.filter((c) => c.id !== chosen.id), FIFTY_SIX_RANKS, chosen.suit)
          : h
      );
      const leadSeat = (state.dealerSeat + 1) % 6;

      return {
        ok: true,
        state: {
          ...state,
          phase: 'playing',
          hands: nextHands,
          trumpSuit: chosen.suit,
          hiddenTrumpCard: chosen,
          revealedTrumpCard: null,
          trumpRevealed: false,
          trumpRevealedBy: null,
          mustPlayTrumpSeat: null,
          trickNumber: 1,
          currentSeat: leadSeat,
          statusMessage: `Hidden തുറുപ്പ് placed! ${state.players[leadSeat].name} leads Trick 1.`,
        },
      };
    }

    if (state.phase === 'playing') {
      if (action.type === 'reveal_trump') {
        if (!canSeatRevealTrump56(state, seat)) {
          return { ok: false, state, error: 'You can only reveal trump when void in the led suit.' };
        }
        const bidder = state.bidderSeat!;
        const revealed = state.hiddenTrumpCard!;
        const nextHands = state.hands.map((h, idx) =>
          idx === bidder
            ? sortHand([...h, revealed], FIFTY_SIX_RANKS, state.trumpSuit)
            : sortHand(h, FIFTY_SIX_RANKS, state.trumpSuit)
        );
        const hasTrump = nextHands[seat].some((c) => c.suit === state.trumpSuit);

        return {
          ok: true,
          state: {
            ...state,
            hands: nextHands,
            hiddenTrumpCard: null,
            revealedTrumpCard: revealed,
            trumpRevealed: true,
            trumpRevealedBy: seat,
            mustPlayTrumpSeat: seat,
            statusMessage: hasTrump
              ? `${state.players[seat].name} revealed തുറുപ്പ്: ${SUIT_SYMBOL[revealed.suit]}! Must play trump.`
              : `${state.players[seat].name} revealed തുറുപ്പ്: ${SUIT_SYMBOL[revealed.suit]} (no trumps in hand).`,
          },
        };
      }

      if (action.type === 'play_card') {
        const legal = getLegalFiftySixCards(state, seat);
        const card = legal.find((c) => c.id === action.cardId);
        if (!card) {
          return { ok: false, state, error: 'That card is not legal for this trick.' };
        }

        const nextHands = state.hands.map((h, idx) =>
          idx === seat ? h.filter((c) => c.id !== card.id) : h
        );
        const playedAsTrump = state.trumpRevealed && card.suit === state.trumpSuit;
        const nextTrick: TrickPlay[] = [...state.currentTrick, { seat, card, playedAsTrump }];

        if (nextTrick.length === 6) {
          const { winnerSeat, points, highlight } = resolveFiftySixTrick(nextTrick);
          const completed: CompletedTrick = {
            trickNumber: state.trickNumber,
            plays: nextTrick,
            winnerSeat,
            points,
            highlight,
          };
          return {
            ok: true,
            pauseMs: 1650,
            state: {
              ...state,
              hands: nextHands,
              currentTrick: nextTrick,
              mustPlayTrumpSeat: null,
              pendingTrickResolution: completed,
              statusMessage:
                highlight === 'jack_cut'
                  ? `${state.players[winnerSeat].name} cut the Jack and takes Trick ${state.trickNumber} (+${points} pts)!`
                  : `${state.players[winnerSeat].name} takes Trick ${state.trickNumber} (+${points} pts)!`,
            },
          };
        }

        const nextSeat = (seat + 1) % 6;
        return {
          ok: true,
          state: maybeAutoRevealForBidder56({
            ...state,
            hands: nextHands,
            currentTrick: nextTrick,
            mustPlayTrumpSeat: null,
            currentSeat: nextSeat,
            statusMessage: `${state.players[nextSeat].name}'s turn to play.`,
          }),
        };
      }
    }

    return { ok: false, state, error: 'Invalid action.' };
  },

  computeBotAction(state, seat) {
    return computeFiftySixBotMove(state, seat);
  },
};
