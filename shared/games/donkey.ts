import {
  Card,
  Rank,
  Suit,
  STANDARD_RANKS,
  SUIT_SYMBOL,
  createDeck,
  shuffleCards,
  sortHand,
} from '../cards.js';
import { ActionResult, CardGameCatalogEntry, CardGameDefinition, SeatMeta } from '../engine.js';

export const DONKEY_RANK_ORDER: readonly Rank[] = [
  'A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2',
] as const;

export const DONKEY_RANK_POWER: Record<Rank, number> = {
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

export type DonkeyPhase = 'playing' | 'round_over';

export interface DonkeyTrickPlay {
  seat: number;
  card: Card;
  isVettu: boolean;
}

export interface DonkeyTrickResolution {
  trickNumber: number;
  plays: DonkeyTrickPlay[];
  outcome: 'clean' | 'vettu';
  /** For 'clean': highest led-suit player; for 'vettu': player forced to pick up the pile */
  affectedSeat: number;
  vettuBySeat?: number;
  cardsPickedUp: number;
}

export interface DonkeyRoundSummary {
  roundNumber: number;
  donkeySeat: number;
  safeOrder: number[];
  donkeyCountsAfter: number[];
}

export interface DonkeyState {
  gameId: 'donkey';
  phase: DonkeyPhase;
  players: SeatMeta[];
  roundNumber: number;
  donkeyCounts: number[]; // Number of times each seat became Kazhutha (Donkey)
  hands: Card[][];
  safeOrder: number[]; // Seats that have already emptied their hands cleanly

  trickNumber: number;
  isFirstTrick: boolean;
  currentSeat: number;
  ledSuit: Suit | null;
  currentTrick: DonkeyTrickPlay[];
  pendingResolution: DonkeyTrickResolution | null;
  lastCompletedTrick: DonkeyTrickResolution | null;
  discardedCount: number;

  statusMessage: string;
  lastRoundSummary: DonkeyRoundSummary | null;
}

export type DonkeyAction =
  | { type: 'play_card'; cardId: string }
  | { type: 'next_round' }
  | { type: 'new_match' };

export interface DonkeyPublicSeatInfo {
  seat: number;
  name: string;
  isBot: boolean;
  connected: boolean;
  cardCount: number;
  isSafe: boolean;
  safeRank: number | null; // 1 = first safe, etc.
  donkeyCount: number;
}

export interface DonkeyPlayerView {
  gameId: 'donkey';
  viewerSeat: number;
  phase: DonkeyPhase;
  roundNumber: number;
  currentSeat: number;
  seats: DonkeyPublicSeatInfo[];

  myHand: Card[];
  legalCardIds: string[];
  mustPlayAceOfSpades: boolean;

  trickNumber: number;
  ledSuit: Suit | null;
  currentTrick: DonkeyTrickPlay[];
  pendingResolution: DonkeyTrickResolution | null;
  lastCompletedTrick: DonkeyTrickResolution | null;
  discardedCount: number;

  statusMessage: string;
  lastRoundSummary: DonkeyRoundSummary | null;
}

function getActiveSeats(hands: Card[][], safeOrder: number[]): number[] {
  const active: number[] = [];
  for (let i = 0; i < hands.length; i++) {
    if (!safeOrder.includes(i) && hands[i].length > 0) {
      active.push(i);
    }
  }
  return active;
}

function findNextActiveSeat(fromSeat: number, count: number, safeOrder: number[], hands: Card[][], excludeSeats: number[] = []): number | null {
  for (let offset = 1; offset <= count; offset++) {
    const seat = (fromSeat + offset) % count;
    if (!safeOrder.includes(seat) && hands[seat].length > 0 && !excludeSeats.includes(seat)) {
      return seat;
    }
  }
  return null;
}

function dealDonkeyRound(
  players: SeatMeta[],
  roundNumber: number,
  donkeyCounts: number[],
  rng: () => number = Math.random
): DonkeyState {
  const deck = shuffleCards(createDeck(STANDARD_RANKS), rng);
  const count = players.length;
  const hands: Card[][] = Array.from({ length: count }, () => []);

  for (let i = 0; i < deck.length; i++) {
    hands[i % count].push(deck[i]);
  }
  for (let s = 0; s < count; s++) {
    hands[s] = sortHand(hands[s], DONKEY_RANK_ORDER);
  }

  // Whoever holds Ace of Spades starts Trick 1
  let starterSeat = 0;
  for (let s = 0; s < count; s++) {
    if (hands[s].some((c) => c.id === 'A-spades')) {
      starterSeat = s;
      break;
    }
  }

  return {
    gameId: 'donkey',
    phase: 'playing',
    players: players.map((p, idx) => ({ ...p, seat: idx, team: idx })),
    roundNumber,
    donkeyCounts: [...donkeyCounts],
    hands,
    safeOrder: [],

    trickNumber: 1,
    isFirstTrick: true,
    currentSeat: starterSeat,
    ledSuit: null,
    currentTrick: [],
    pendingResolution: null,
    lastCompletedTrick: null,
    discardedCount: 0,

    statusMessage: `${players[starterSeat].name} holds A♠ and leads Trick 1!`,
    lastRoundSummary: null,
  };
}

export function getLegalDonkeyCards(state: DonkeyState, seat: number): Card[] {
  if (state.phase !== 'playing' || state.pendingResolution) return [];
  if (state.currentSeat !== seat) return [];
  const hand = state.hands[seat] ?? [];
  if (hand.length === 0) return [];

  // Trick 1 lead MUST be Ace of Spades
  if (state.isFirstTrick && state.currentTrick.length === 0) {
    const aceOfSpades = hand.find((c) => c.id === 'A-spades');
    if (aceOfSpades) return [aceOfSpades];
  }

  // Leading any subsequent trick -> any card
  if (state.currentTrick.length === 0 || !state.ledSuit) {
    return hand;
  }

  // Following -> must follow ledSuit if holding it; otherwise ANY card (triggers Vettu!)
  const matching = hand.filter((c) => c.suit === state.ledSuit);
  return matching.length > 0 ? matching : hand;
}

function findHighestLedSuitPlay(plays: DonkeyTrickPlay[], ledSuit: Suit): DonkeyTrickPlay {
  let highest = plays[0];
  for (let i = 1; i < plays.length; i++) {
    const p = plays[i];
    if (p.card.suit === ledSuit && DONKEY_RANK_POWER[p.card.rank] > DONKEY_RANK_POWER[highest.card.rank]) {
      highest = p;
    }
  }
  return highest;
}

function finalizeDonkeyResolution(state: DonkeyState): DonkeyState {
  if (!state.pendingResolution) return state;

  const res = state.pendingResolution;
  const count = state.players.length;
  const nextHands = state.hands.map((h) => [...h]);
  const nextSafeOrder = [...state.safeOrder];
  let nextDiscarded = state.discardedCount;

  if (res.outcome === 'vettu') {
    // Affected seat picks up ALL cards played in this trick!
    const pile = res.plays.map((p) => p.card);
    nextHands[res.affectedSeat] = sortHand(
      [...nextHands[res.affectedSeat], ...pile],
      DONKEY_RANK_ORDER
    );
  } else {
    nextDiscarded += res.plays.length;
  }

  // Mark any players who now have 0 cards as SAFE (in play order)
  for (const play of res.plays) {
    if (nextHands[play.seat].length === 0 && !nextSafeOrder.includes(play.seat)) {
      nextSafeOrder.push(play.seat);
    }
  }

  const remainingActive = getActiveSeats(nextHands, nextSafeOrder);

  // If 1 or 0 active players left, round is over -> last player with cards is Kazhutha (Donkey)!
  if (remainingActive.length <= 1) {
    const donkeySeat = remainingActive[0] ?? res.affectedSeat;
    const nextDonkeyCounts = [...state.donkeyCounts];
    nextDonkeyCounts[donkeySeat] = (nextDonkeyCounts[donkeySeat] ?? 0) + 1;

    const summary: DonkeyRoundSummary = {
      roundNumber: state.roundNumber,
      donkeySeat,
      safeOrder: nextSafeOrder,
      donkeyCountsAfter: nextDonkeyCounts,
    };

    return {
      ...state,
      phase: 'round_over',
      hands: nextHands,
      safeOrder: nextSafeOrder,
      donkeyCounts: nextDonkeyCounts,
      currentTrick: [],
      ledSuit: null,
      pendingResolution: null,
      lastCompletedTrick: res,
      discardedCount: nextDiscarded,
      lastRoundSummary: summary,
      statusMessage: `${state.players[donkeySeat].name} is the Kazhutha (Donkey 🫏) this round!`,
    };
  }

  // Next leader: affectedSeat if still active, otherwise next active seat counter-clockwise
  let nextLeader = res.affectedSeat;
  if (nextSafeOrder.includes(nextLeader) || nextHands[nextLeader].length === 0) {
    nextLeader = findNextActiveSeat(nextLeader, count, nextSafeOrder, nextHands) ?? remainingActive[0];
  }

  return {
    ...state,
    hands: nextHands,
    safeOrder: nextSafeOrder,
    trickNumber: state.trickNumber + 1,
    isFirstTrick: false,
    currentSeat: nextLeader,
    ledSuit: null,
    currentTrick: [],
    pendingResolution: null,
    lastCompletedTrick: res,
    discardedCount: nextDiscarded,
    statusMessage:
      res.outcome === 'vettu'
        ? `${state.players[res.affectedSeat].name} picked up ${res.cardsPickedUp} cards and leads next.`
        : `${state.players[nextLeader].name} leads Trick ${state.trickNumber + 1}.`,
  };
}

function computeDonkeyBotMove(state: DonkeyState, seat: number): DonkeyAction | null {
  const legal = getLegalDonkeyCards(state, seat);
  if (legal.length === 0) return null;

  // Leading: shed medium/high cards early when plenty of cards remain, or lead longest suit
  if (state.currentTrick.length === 0 || !state.ledSuit) {
    if (legal.length === 1) return { type: 'play_card', cardId: legal[0].id };
    const sorted = [...legal].sort(
      (a, b) => DONKEY_RANK_POWER[b.rank] - DONKEY_RANK_POWER[a.rank]
    );
    // Avoid leading a lone Ace late if we have safer mid cards; otherwise dump high card
    const midIndex = state.hands[seat].length <= 4 ? sorted.length - 1 : Math.min(1, sorted.length - 1);
    return { type: 'play_card', cardId: sorted[midIndex].id };
  }

  const ledSuit = state.ledSuit;
  const followingSuit = legal[0].suit === ledSuit;

  if (!followingSuit) {
    // VETTU! Dump our highest dangerous card (Ace/King) to punish the leader!
    const highestDanger = [...legal].sort(
      (a, b) => DONKEY_RANK_POWER[b.rank] - DONKEY_RANK_POWER[a.rank]
    )[0];
    return { type: 'play_card', cardId: highestDanger.id };
  }

  // Following suit: duck safely just under current highest led card to avoid Vettu!
  const currentHigh = findHighestLedSuitPlay(state.currentTrick, ledSuit);
  const highPower = DONKEY_RANK_POWER[currentHigh.card.rank];

  const underCards = legal
    .filter((c) => DONKEY_RANK_POWER[c.rank] < highPower)
    .sort((a, b) => DONKEY_RANK_POWER[b.rank] - DONKEY_RANK_POWER[a.rank]);

  if (underCards.length > 0) {
    // Play highest card that stays safely under the leader
    return { type: 'play_card', cardId: underCards[0].id };
  }

  // Forced to go over: play lowest card above if others still to play, or highest if last
  const activeCount = getActiveSeats(state.hands, state.safeOrder).length;
  const isLastToPlay = state.currentTrick.length + 1 >= activeCount;
  const sorted = [...legal].sort(
    (a, b) => DONKEY_RANK_POWER[a.rank] - DONKEY_RANK_POWER[b.rank]
  );
  return { type: 'play_card', cardId: isLastToPlay ? sorted[sorted.length - 1].id : sorted[0].id };
}

export const DONKEY_META: CardGameCatalogEntry = {
  id: 'donkey',
  name: 'Kazhutha (Donkey)',
  shortName: 'Donkey',
  tagline: 'Fast, chaotic 3–6 player Kerala classic — empty your hand & avoid being Kazhutha!',
  description:
    'Follow suit or hit the leader with an off-suit Vettu! Empty your hand to escape safe—the last cousin left holding cards becomes the Kazhutha (Donkey).',
  minPlayers: 3,
  maxPlayers: 6,
  teamBased: false,
  playable: true,
  badge: 'Playable Now',
  rules: [
    {
      title: 'Setup & First Move',
      bullets: [
        'Full 52-card deck dealt evenly to 3–6 players (Ace is highest: A > K > Q > J > 10 ... > 2).',
        'Whoever holds the Ace of Spades (A♠) leads Trick 1 with A♠.',
      ],
    },
    {
      title: 'Follow Suit or Vettu (Cut!)',
      bullets: [
        'Players must follow the led suit if they hold any card of that suit.',
        'If every active player follows suit, the trick is discarded out of play and the highest card leads next.',
        'VETTU (Hit!): If you have NO cards of the led suit, play any card of another suit! The trick stops immediately, and whoever played the highest card of the led suit must PICK UP ALL CARDS on the table!',
      ],
    },
    {
      title: 'Escaping Safe & Becoming Kazhutha',
      bullets: [
        'As soon as your hand reaches 0 cards after a trick resolves, you are SAFE!',
        'The last player left holding cards is crowned the Kazhutha (Donkey 🫏) for that round.',
      ],
    },
  ],
};

export const donkeyGame: CardGameDefinition<DonkeyState, DonkeyAction, DonkeyPlayerView> = {
  meta: DONKEY_META,

  createMatch(players, options) {
    if (players.length < 3 || players.length > 6) {
      throw new Error('Kazhutha (Donkey) supports 3 to 6 players.');
    }
    return dealDonkeyRound(
      players,
      1,
      Array.from({ length: players.length }, () => 0),
      options?.rng
    );
  },

  getActiveSeat(state) {
    if (state.pendingResolution || state.phase === 'round_over') return null;
    return state.currentSeat;
  },

  hasPendingTransition(state) {
    return state.pendingResolution !== null;
  },

  advanceTransition(state) {
    return finalizeDonkeyResolution(state);
  },

  getPlayerView(state, viewerSeat) {
    const legal = getLegalDonkeyCards(state, viewerSeat);
    const mustPlayAceOfSpades =
      state.isFirstTrick &&
      state.currentTrick.length === 0 &&
      state.currentSeat === viewerSeat &&
      legal.length === 1 &&
      legal[0].id === 'A-spades';

    return {
      gameId: 'donkey',
      viewerSeat,
      phase: state.phase,
      roundNumber: state.roundNumber,
      currentSeat: state.currentSeat,
      seats: state.players.map((p, seat) => {
        const safeIdx = state.safeOrder.indexOf(seat);
        return {
          seat,
          name: p.name,
          isBot: p.isBot,
          connected: p.connected,
          cardCount: state.hands[seat]?.length ?? 0,
          isSafe: safeIdx !== -1,
          safeRank: safeIdx !== -1 ? safeIdx + 1 : null,
          donkeyCount: state.donkeyCounts[seat] ?? 0,
        };
      }),

      myHand: sortHand(state.hands[viewerSeat] ?? [], DONKEY_RANK_ORDER),
      legalCardIds: legal.map((c) => c.id),
      mustPlayAceOfSpades,

      trickNumber: state.trickNumber,
      ledSuit: state.ledSuit,
      currentTrick: state.currentTrick,
      pendingResolution: state.pendingResolution,
      lastCompletedTrick: state.lastCompletedTrick,
      discardedCount: state.discardedCount,

      statusMessage: state.statusMessage,
      lastRoundSummary: state.lastRoundSummary,
    };
  },

  applyAction(state, seat, action): ActionResult<DonkeyState> {
    if (action.type === 'next_round') {
      if (state.phase !== 'round_over') {
        return { ok: false, state, error: 'Round is still in progress.' };
      }
      return {
        ok: true,
        state: dealDonkeyRound(state.players, state.roundNumber + 1, state.donkeyCounts),
      };
    }

    if (action.type === 'new_match') {
      return {
        ok: true,
        state: dealDonkeyRound(
          state.players,
          1,
          Array.from({ length: state.players.length }, () => 0)
        ),
      };
    }

    if (state.pendingResolution) {
      return { ok: false, state, error: 'Waiting for trick to resolve.' };
    }

    if (seat !== state.currentSeat) {
      return { ok: false, state, error: 'It is not your turn.' };
    }

    if (action.type !== 'play_card') {
      return { ok: false, state, error: 'Invalid action.' };
    }

    const legal = getLegalDonkeyCards(state, seat);
    const card = legal.find((c) => c.id === action.cardId);
    if (!card) {
      const hint =
        state.isFirstTrick && state.currentTrick.length === 0
          ? 'You must lead Trick 1 with the Ace of Spades (A♠).'
          : state.ledSuit
            ? `You must follow ${SUIT_SYMBOL[state.ledSuit]}.`
            : 'Invalid card.';
      return { ok: false, state, error: hint };
    }

    const nextHands = state.hands.map((h, idx) =>
      idx === seat ? h.filter((c) => c.id !== card.id) : h
    );

    const ledSuit = state.currentTrick.length === 0 ? card.suit : state.ledSuit!;
    const isVettu = state.currentTrick.length > 0 && card.suit !== ledSuit;

    const nextTrick: DonkeyTrickPlay[] = [
      ...state.currentTrick,
      { seat, card, isVettu },
    ];

    // Case 1: VETTU (off-suit cut)! Trick stops immediately; highest led-suit holder picks up pile!
    if (isVettu) {
      const victim = findHighestLedSuitPlay(state.currentTrick, ledSuit);
      const resolution: DonkeyTrickResolution = {
        trickNumber: state.trickNumber,
        plays: nextTrick,
        outcome: 'vettu',
        affectedSeat: victim.seat,
        vettuBySeat: seat,
        cardsPickedUp: nextTrick.length,
      };
      return {
        ok: true,
        pauseMs: 1650,
        state: {
          ...state,
          hands: nextHands,
          ledSuit,
          currentTrick: nextTrick,
          pendingResolution: resolution,
          statusMessage: `VETTU! ${state.players[seat].name} hit ${state.players[victim.seat].name} (+${nextTrick.length} cards)!`,
        },
      };
    }

    // Check if any active players still need to play in this trick
    const playedSeats = nextTrick.map((p) => p.seat);
    const nextSeat = findNextActiveSeat(
      seat,
      state.players.length,
      state.safeOrder,
      state.hands, // use pre-play hands for who was active at start of trick
      playedSeats
    );

    // Case 2: All active players followed suit cleanly!
    if (nextSeat === null) {
      const highest = findHighestLedSuitPlay(nextTrick, ledSuit);
      const resolution: DonkeyTrickResolution = {
        trickNumber: state.trickNumber,
        plays: nextTrick,
        outcome: 'clean',
        affectedSeat: highest.seat,
        cardsPickedUp: 0,
      };
      return {
        ok: true,
        pauseMs: 1250,
        state: {
          ...state,
          hands: nextHands,
          ledSuit,
          currentTrick: nextTrick,
          pendingResolution: resolution,
          statusMessage: `Clean trick discarded! ${state.players[highest.seat].name} had the highest ${SUIT_SYMBOL[ledSuit]}.`,
        },
      };
    }

    // Case 3: Advance to next active player in this trick
    return {
      ok: true,
      state: {
        ...state,
        hands: nextHands,
        ledSuit,
        currentTrick: nextTrick,
        currentSeat: nextSeat,
        statusMessage: `${state.players[nextSeat].name}'s turn (${SUIT_SYMBOL[ledSuit]} led).`,
      },
    };
  },

  computeBotAction(state, seat) {
    return computeDonkeyBotMove(state, seat);
  },
};
