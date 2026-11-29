import {
  Card,
  Rank,
  STANDARD_RANKS,
  SUIT_SYMBOL,
  createDeck,
  shuffleCards,
  sortHand,
} from '../cards.js';
import { ActionResult, CardGameCatalogEntry, CardGameDefinition, SeatMeta } from '../engine.js';

export const CALLBREAK_RANK_ORDER: readonly Rank[] = [
  'A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2',
] as const;

export const CALLBREAK_RANK_POWER: Record<Rank, number> = {
  A: 14,
  K: 13,
  Q: 12,
  J: 11,
  '10': 10,
  '9': 9,
  '8': 8,
  '7': 7,
  '6': 6,
  '5': 5,
  '4': 4,
  '3': 3,
  '2': 2,
};

export const CALLBREAK_TOTAL_ROUNDS = 5;

export type CallbreakPhase = 'bidding' | 'playing' | 'round_over' | 'match_over';

export interface CallbreakPlay {
  seat: number;
  card: Card;
}

export interface CallbreakTrickResolution {
  trickNumber: number;
  plays: CallbreakPlay[];
  winnerSeat: number;
}

export interface CallbreakRoundSummary {
  roundNumber: number;
  bids: number[];
  tricksWon: number[];
  roundDeltas: number[];
  totalsAfter: number[];
}

export interface CallbreakState {
  gameId: 'callbreak';
  phase: CallbreakPhase;
  players: SeatMeta[];
  totalRounds: number;
  roundNumber: number;
  dealerSeat: number;
  currentSeat: number;

  hands: [Card[], Card[], Card[], Card[]];
  bids: (number | null)[];
  tricksWon: [number, number, number, number];
  totalScores: [number, number, number, number];

  trickNumber: number; // 1..13
  currentTrick: CallbreakPlay[];
  pendingTrickResolution: CallbreakTrickResolution | null;
  lastCompletedTrick: CallbreakTrickResolution | null;

  statusMessage: string;
  lastRoundSummary: CallbreakRoundSummary | null;
  roundHistory: CallbreakRoundSummary[];
  winnerSeat: number | null;
}

export type CallbreakAction =
  | { type: 'bid'; tricks: number }
  | { type: 'play_card'; cardId: string }
  | { type: 'next_round' }
  | { type: 'new_match' };

export interface CallbreakPublicSeat {
  seat: number;
  name: string;
  isBot: boolean;
  connected: boolean;
  cardCount: number;
  bid: number | null;
  tricksWon: number;
  totalScore: number;
}

export interface CallbreakPlayerView {
  gameId: 'callbreak';
  viewerSeat: number;
  phase: CallbreakPhase;
  totalRounds: number;
  roundNumber: number;
  dealerSeat: number;
  currentSeat: number;
  seats: CallbreakPublicSeat[];

  myHand: Card[];
  legalCardIds: string[];
  canBid: boolean;

  trickNumber: number;
  currentTrick: CallbreakPlay[];
  pendingTrickResolution: CallbreakTrickResolution | null;
  lastCompletedTrick: CallbreakTrickResolution | null;

  statusMessage: string;
  lastRoundSummary: CallbreakRoundSummary | null;
  roundHistory: CallbreakRoundSummary[];
  winnerSeat: number | null;
}

function roundOneDecimal(n: number): number {
  return Math.round(n * 10) / 10;
}

function dealCallbreakRound(
  players: SeatMeta[],
  totalRounds: number,
  roundNumber: number,
  dealerSeat: number,
  totalScores: [number, number, number, number],
  roundHistory: CallbreakRoundSummary[],
  rng: () => number = Math.random
): CallbreakState {
  const deck = shuffleCards(createDeck(STANDARD_RANKS), rng);
  const hands: [Card[], Card[], Card[], Card[]] = [
    sortHand(deck.slice(0, 13), CALLBREAK_RANK_ORDER, 'spades'),
    sortHand(deck.slice(13, 26), CALLBREAK_RANK_ORDER, 'spades'),
    sortHand(deck.slice(26, 39), CALLBREAK_RANK_ORDER, 'spades'),
    sortHand(deck.slice(39, 52), CALLBREAK_RANK_ORDER, 'spades'),
  ];
  const firstSeat = (dealerSeat + 1) % 4;

  return {
    gameId: 'callbreak',
    phase: 'bidding',
    players: players.map((p, i) => ({ ...p, seat: i, team: i })),
    totalRounds,
    roundNumber,
    dealerSeat,
    currentSeat: firstSeat,
    hands,
    bids: [null, null, null, null],
    tricksWon: [0, 0, 0, 0],
    totalScores: [...totalScores] as [number, number, number, number],
    trickNumber: 1,
    currentTrick: [],
    pendingTrickResolution: null,
    lastCompletedTrick: null,
    statusMessage: `${players[firstSeat].name}, call your tricks (1–8). Spades ♠ are always Trump!`,
    lastRoundSummary: null,
    roundHistory: [...roundHistory],
    winnerSeat: null,
  };
}

function getCurrentWinningPlay(plays: CallbreakPlay[]): CallbreakPlay {
  const ledSuit = plays[0].card.suit;
  let winner = plays[0];
  for (let i = 1; i < plays.length; i++) {
    const c = plays[i];
    const cSpade = c.card.suit === 'spades';
    const wSpade = winner.card.suit === 'spades';
    if (cSpade && !wSpade) {
      winner = c;
    } else if (cSpade && wSpade) {
      if (CALLBREAK_RANK_POWER[c.card.rank] > CALLBREAK_RANK_POWER[winner.card.rank]) {
        winner = c;
      }
    } else if (!wSpade && c.card.suit === ledSuit) {
      if (CALLBREAK_RANK_POWER[c.card.rank] > CALLBREAK_RANK_POWER[winner.card.rank]) {
        winner = c;
      }
    }
  }
  return winner;
}

/**
 * Authentic Callbreak (Lakdi) legal card rules:
 * 1. Follow led suit; if no spade has trumped yet and you hold a card of led suit higher than
 *    the current winning card, you MUST beat it!
 * 2. If void in led suit: if you hold Spades (trump) that beat the current winner, you MUST
 *    play a winning Spade! Otherwise any Spade (or any card if you have no winning Spades).
 */
export function getLegalCallbreakCards(state: CallbreakState, seat: number): Card[] {
  if (state.phase !== 'playing' || state.pendingTrickResolution) return [];
  if (state.currentSeat !== seat) return [];
  const hand = state.hands[seat];
  if (state.currentTrick.length === 0) return hand;

  const ledSuit = state.currentTrick[0].card.suit;
  const currentWin = getCurrentWinningPlay(state.currentTrick);
  const winPower = CALLBREAK_RANK_POWER[currentWin.card.rank];
  const alreadyTrumped = currentWin.card.suit === 'spades' && ledSuit !== 'spades';

  const sameSuit = hand.filter((c) => c.suit === ledSuit);
  if (sameSuit.length > 0) {
    if (!alreadyTrumped) {
      const higherSame = sameSuit.filter((c) => CALLBREAK_RANK_POWER[c.rank] > winPower);
      if (higherSame.length > 0) return higherSame;
    }
    return sameSuit;
  }

  // Void in led suit: check Spades (Trump)
  const spades = hand.filter((c) => c.suit === 'spades');
  if (spades.length > 0) {
    if (currentWin.card.suit === 'spades') {
      const overTrumps = spades.filter((c) => CALLBREAK_RANK_POWER[c.rank] > winPower);
      if (overTrumps.length > 0) return overTrumps;
      // Cannot beat higher spade -> allowed to discard any card
      return hand;
    }
    // Nobody has trumped yet -> MUST play a Spade!
    return spades;
  }

  return hand;
}

function finalizeCallbreakTrick(state: CallbreakState): CallbreakState {
  if (!state.pendingTrickResolution) return state;
  const completed = state.pendingTrickResolution;
  const nextTricks: [number, number, number, number] = [...state.tricksWon] as [
    number,
    number,
    number,
    number,
  ];
  nextTricks[completed.winnerSeat] += 1;

  if (state.trickNumber >= 13) {
    const bidsNum = state.bids.map((b) => b ?? 1);
    const deltas = [0, 1, 2, 3].map((s) => {
      const bid = bidsNum[s];
      const won = nextTricks[s];
      if (won >= bid) return roundOneDecimal(bid + (won - bid) * 0.1);
      return -bid;
    });
    const nextTotals: [number, number, number, number] = [0, 1, 2, 3].map((s) =>
      roundOneDecimal(state.totalScores[s] + deltas[s])
    ) as [number, number, number, number];

    const summary: CallbreakRoundSummary = {
      roundNumber: state.roundNumber,
      bids: bidsNum,
      tricksWon: [...nextTricks],
      roundDeltas: deltas,
      totalsAfter: [...nextTotals],
    };

    const isMatchOver = state.roundNumber >= state.totalRounds;
    let bestSeat: number | null = null;
    if (isMatchOver) {
      bestSeat = 0;
      for (let s = 1; s < 4; s++) {
        if (nextTotals[s] > nextTotals[bestSeat]) bestSeat = s;
      }
    }

    return {
      ...state,
      phase: isMatchOver ? 'match_over' : 'round_over',
      tricksWon: nextTricks,
      totalScores: nextTotals,
      currentTrick: [],
      pendingTrickResolution: null,
      lastCompletedTrick: completed,
      lastRoundSummary: summary,
      roundHistory: [...state.roundHistory, summary],
      winnerSeat: bestSeat,
      statusMessage: isMatchOver
        ? `${state.players[bestSeat!].name} won the Callbreak match with ${nextTotals[bestSeat!]} pts!`
        : `Round ${state.roundNumber} complete!`,
    };
  }

  return {
    ...state,
    trickNumber: state.trickNumber + 1,
    currentSeat: completed.winnerSeat,
    tricksWon: nextTricks,
    currentTrick: [],
    pendingTrickResolution: null,
    lastCompletedTrick: completed,
    statusMessage: `${state.players[completed.winnerSeat].name} won Trick ${state.trickNumber} and leads next.`,
  };
}

function computeCallbreakBotMove(state: CallbreakState, seat: number): CallbreakAction | null {
  if (state.pendingTrickResolution || state.currentSeat !== seat) return null;
  const hand = state.hands[seat];

  if (state.phase === 'bidding') {
    let est = 0;
    const spades = hand.filter((c) => c.suit === 'spades');
    for (const c of hand) {
      if (c.suit === 'spades') {
        if (c.rank === 'A' || c.rank === 'K') est += 1;
        else if (c.rank === 'Q' || c.rank === 'J') est += 0.7;
        else est += 0.35;
      } else {
        if (c.rank === 'A') est += 0.85;
        else if (c.rank === 'K') est += 0.5;
      }
    }
    if (spades.length >= 4) est += 0.5;
    const bid = Math.max(1, Math.min(8, Math.round(est)));
    return { type: 'bid', tricks: bid };
  }

  if (state.phase === 'playing') {
    const legal = getLegalCallbreakCards(state, seat);
    if (legal.length === 0) return null;

    const myBid = state.bids[seat] ?? 1;
    const needMore = state.tricksWon[seat] < myBid;

    if (state.currentTrick.length === 0) {
      const sorted = [...legal].sort((a, b) => {
        const aSpade = a.suit === 'spades' ? 1 : 0;
        const bSpade = b.suit === 'spades' ? 1 : 0;
        if (aSpade !== bSpade) return aSpade - bSpade;
        return needMore
          ? CALLBREAK_RANK_POWER[b.rank] - CALLBREAK_RANK_POWER[a.rank]
          : CALLBREAK_RANK_POWER[a.rank] - CALLBREAK_RANK_POWER[b.rank];
      });
      return { type: 'play_card', cardId: sorted[0].id };
    }

    const sortedLow = [...legal].sort(
      (a, b) => CALLBREAK_RANK_POWER[a.rank] - CALLBREAK_RANK_POWER[b.rank]
    );
    return { type: 'play_card', cardId: sortedLow[0].id };
  }

  return null;
}

export const CALLBREAK_META: CardGameCatalogEntry = {
  id: 'callbreak',
  name: 'Callbreak (Lakdi)',
  shortName: 'Callbreak',
  tagline: 'India & Nepal’s #1 4-player Spades-trump trick bidding game',
  description:
    'Call 1 to 8 tricks with Spades (♠) always as Trump! Beat the highest card on the table whenever you can—make your call across 5 rounds to win.',
  minPlayers: 4,
  maxPlayers: 4,
  exactPlayers: 4,
  teamBased: false,
  playable: true,
  badge: 'Playable Now',
  rules: [
    {
      title: 'Setup & Bidding (1–8 Tricks)',
      bullets: [
        '4 players (Free-for-all), 52-card deck (13 cards each, Ace highest).',
        'Spades (♠) are ALWAYS Trump (Turup).',
        'Before play, each player bids 1 to 8 tricks they expect to win.',
      ],
    },
    {
      title: 'Forced Beat & Trump Rules',
      bullets: [
        'You must follow the led suit AND play a higher card than the current winner if you can.',
        'If void in the led suit, you must play a winning Spade (♠) if you hold one.',
      ],
    },
    {
      title: 'Scoring (5 Rounds)',
      bullets: [
        'Make your call: +Bid (plus +0.1 per extra overtrick).',
        'Miss your call: −Bid penalty! Highest total after 5 rounds wins.',
      ],
    },
  ],
};

export const callbreakGame: CardGameDefinition<
  CallbreakState,
  CallbreakAction,
  CallbreakPlayerView
> = {
  meta: CALLBREAK_META,

  createMatch(players, options) {
    if (players.length !== 4) {
      throw new Error('Callbreak requires exactly 4 players.');
    }
    return dealCallbreakRound(
      players,
      CALLBREAK_TOTAL_ROUNDS,
      1,
      0,
      [0, 0, 0, 0],
      [],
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
    return finalizeCallbreakTrick(state);
  },

  getPlayerView(state, viewerSeat) {
    const legal = getLegalCallbreakCards(state, viewerSeat);
    const isMyTurn = state.currentSeat === viewerSeat && !state.pendingTrickResolution;
    return {
      gameId: 'callbreak',
      viewerSeat,
      phase: state.phase,
      totalRounds: state.totalRounds,
      roundNumber: state.roundNumber,
      dealerSeat: state.dealerSeat,
      currentSeat: state.currentSeat,
      seats: state.players.map((p, seat) => ({
        seat,
        name: p.name,
        isBot: p.isBot,
        connected: p.connected,
        cardCount: state.hands[seat].length,
        bid: state.bids[seat],
        tricksWon: state.tricksWon[seat],
        totalScore: state.totalScores[seat],
      })),

      myHand: sortHand(state.hands[viewerSeat] ?? [], CALLBREAK_RANK_ORDER, 'spades'),
      legalCardIds: legal.map((c) => c.id),
      canBid: isMyTurn && state.phase === 'bidding',

      trickNumber: state.trickNumber,
      currentTrick: state.currentTrick,
      pendingTrickResolution: state.pendingTrickResolution,
      lastCompletedTrick: state.lastCompletedTrick,

      statusMessage: state.statusMessage,
      lastRoundSummary: state.lastRoundSummary,
      roundHistory: state.roundHistory,
      winnerSeat: state.winnerSeat,
    };
  },

  applyAction(state, seat, action): ActionResult<CallbreakState> {
    if (action.type === 'next_round') {
      if (state.phase !== 'round_over') return { ok: false, state, error: 'Round not over.' };
      return {
        ok: true,
        state: dealCallbreakRound(
          state.players,
          state.totalRounds,
          state.roundNumber + 1,
          (state.dealerSeat + 1) % 4,
          state.totalScores,
          state.roundHistory
        ),
      };
    }

    if (action.type === 'new_match') {
      return {
        ok: true,
        state: dealCallbreakRound(
          state.players,
          state.totalRounds,
          1,
          (state.dealerSeat + 1) % 4,
          [0, 0, 0, 0],
          []
        ),
      };
    }

    if (state.pendingTrickResolution) return { ok: false, state, error: 'Waiting for trick.' };
    if (seat !== state.currentSeat) return { ok: false, state, error: 'Not your turn.' };

    if (state.phase === 'bidding') {
      if (action.type !== 'bid' || !Number.isInteger(action.tricks) || action.tricks < 1 || action.tricks > 8) {
        return { ok: false, state, error: 'Call must be between 1 and 8 tricks.' };
      }
      const nextBids = [...state.bids];
      nextBids[seat] = action.tricks;

      const allBid = nextBids.every((b) => b !== null);
      if (allBid) {
        const leadSeat = (state.dealerSeat + 1) % 4;
        return {
          ok: true,
          state: {
            ...state,
            phase: 'playing',
            bids: nextBids,
            currentSeat: leadSeat,
            statusMessage: `All calls in! ${state.players[leadSeat].name} leads Trick 1 (♠ Spades are Trump).`,
          },
        };
      }

      const nextSeat = (seat + 1) % 4;
      return {
        ok: true,
        state: {
          ...state,
          bids: nextBids,
          currentSeat: nextSeat,
          statusMessage: `${state.players[seat].name} called ${action.tricks}. ${state.players[nextSeat].name}'s turn to call.`,
        },
      };
    }

    if (state.phase === 'playing') {
      if (action.type !== 'play_card') return { ok: false, state, error: 'Expected play_card.' };
      const legal = getLegalCallbreakCards(state, seat);
      const card = legal.find((c) => c.id === action.cardId);
      if (!card) {
        const led = state.currentTrick[0]?.card.suit;
        return {
          ok: false,
          state,
          error: led
            ? `Follow ${SUIT_SYMBOL[led]} (and beat the high card if possible), or trump with ♠.`
            : 'Invalid card.',
        };
      }

      const nextHands = state.hands.map((h, idx) =>
        idx === seat ? h.filter((c) => c.id !== card.id) : h
      ) as [Card[], Card[], Card[], Card[]];

      const nextTrick: CallbreakPlay[] = [...state.currentTrick, { seat, card }];
      if (nextTrick.length === 4) {
        const win = getCurrentWinningPlay(nextTrick);
        return {
          ok: true,
          pauseMs: 1350,
          state: {
            ...state,
            hands: nextHands,
            currentTrick: nextTrick,
            pendingTrickResolution: {
              trickNumber: state.trickNumber,
              plays: nextTrick,
              winnerSeat: win.seat,
            },
            statusMessage: `${state.players[win.seat].name} takes Trick ${state.trickNumber}!`,
          },
        };
      }

      const nextSeat = (seat + 1) % 4;
      return {
        ok: true,
        state: {
          ...state,
          hands: nextHands,
          currentTrick: nextTrick,
          currentSeat: nextSeat,
          statusMessage: `${state.players[nextSeat].name}'s turn.`,
        },
      };
    }

    return { ok: false, state, error: 'Invalid action.' };
  },

  computeBotAction(state, seat) {
    return computeCallbreakBotMove(state, seat);
  },
};
