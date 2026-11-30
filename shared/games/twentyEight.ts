import {
  Card,
  Rank,
  Suit,
  SUITS,
  SUIT_SYMBOL,
  TWENTY_EIGHT_RANKS,
  createDeck,
  shuffleCards,
  sortHand,
} from '../cards.js';
import { ActionResult, CardGameCatalogEntry, CardGameDefinition, SeatMeta } from '../engine.js';

export const CARD_POINTS: Record<Rank, number> = {
  J: 3,
  '9': 2,
  A: 1,
  '10': 1,
  K: 0,
  Q: 0,
  '8': 0,
  '7': 0,
  '6': 0,
  '5': 0,
  '4': 0,
  '3': 0,
  '2': 0,
};

export const RANK_POWER: Record<Rank, number> = {
  J: 7,
  '9': 6,
  A: 5,
  '10': 4,
  K: 3,
  Q: 2,
  '8': 1,
  '7': 0,
  '6': -1,
  '5': -2,
  '4': -3,
  '3': -4,
  '2': -5,
};

export const MIN_BID = 14;
export const MAX_BID = 28;
export const DEFAULT_TARGET_SCORE = 6;

export function getCardPoints(card: Card): number {
  return CARD_POINTS[card.rank] ?? 0;
}

export function getBidStake(bid: number): number {
  if (bid >= 24) return 3;
  if (bid >= 20) return 2;
  return 1;
}

export function getTeamForSeat(seat: number): 0 | 1 {
  return (seat % 2) as 0 | 1;
}

export type TwentyEightPhase =
  | 'bidding'
  | 'select_trump'
  | 'playing'
  | 'round_over'
  | 'match_over';

export interface TrickPlay {
  seat: number;
  card: Card;
  playedAsTrump: boolean;
}

export interface CompletedTrick {
  trickNumber: number;
  plays: TrickPlay[];
  winnerSeat: number;
  points: number;
  highlight?: 'jack_cut';
}

export interface RoundSummary {
  roundNumber: number;
  bidderSeat: number;
  biddingTeam: 0 | 1;
  bid: number;
  trumpSuit: Suit;
  trumpCard: Card;
  teamCardPoints: [number, number];
  teamTricksWon: [number, number];
  bidMade: boolean;
  roundWinnerTeam: 0 | 1;
  stake: number;
  matchScoresAfter: [number, number];
}

export interface TwentyEightState {
  gameId: 'twenty-eight' | 'twenty-nine';
  phase: TwentyEightPhase;
  players: SeatMeta[];
  targetScore: number;
  matchScores: [number, number];
  roundNumber: number;
  dealerSeat: number;
  currentSeat: number;
  redealCount: number;

  // Hands & dealing
  hands: [Card[], Card[], Card[], Card[]];
  secondDealHands: [Card[], Card[], Card[], Card[]];

  // Bidding
  highestBid: number | null;
  bidderSeat: number | null;
  passedSeats: number[];
  seatBids: (number | 'pass' | null)[];

  // Trump
  trumpSuit: Suit | null;
  hiddenTrumpCard: Card | null; // Held face-down until revealed
  revealedTrumpCard: Card | null; // Kept for display once revealed
  trumpRevealed: boolean;
  trumpRevealedBy: number | null;
  mustPlayTrumpSeat: number | null;

  // Tricks
  trickNumber: number; // 1..8
  currentTrick: TrickPlay[];
  pendingTrickResolution: CompletedTrick | null;
  lastCompletedTrick: CompletedTrick | null;
  teamCardPoints: [number, number];
  teamTricksWon: [number, number];

  // Feedback & summaries
  statusMessage: string;
  lastRoundSummary: RoundSummary | null;
  roundHistory: RoundSummary[];
  winnerTeam: 0 | 1 | null;
}

export type TwentyEightAction =
  | { type: 'bid'; amount: number }
  | { type: 'pass' }
  | { type: 'select_trump'; cardId: string }
  | { type: 'reveal_trump' }
  | { type: 'play_card'; cardId: string }
  | { type: 'next_round' }
  | { type: 'new_match' };

export interface PublicSeatInfo {
  seat: number;
  name: string;
  isBot: boolean;
  connected: boolean;
  team: 0 | 1;
  cardCount: number;
  hasHiddenTrump: boolean;
  lastBid: number | 'pass' | null;
  hasPassed: boolean;
}

export interface TwentyEightPlayerView {
  gameId: 'twenty-eight' | 'twenty-nine';
  viewerSeat: number;
  phase: TwentyEightPhase;
  targetScore: number;
  matchScores: [number, number];
  roundNumber: number;
  dealerSeat: number;
  currentSeat: number;
  seats: PublicSeatInfo[];

  // Private to viewerSeat
  myHand: Card[];
  myHiddenTrumpCard: Card | null;
  legalCardIds: string[];
  canRevealTrump: boolean;
  mustPlayTrump: boolean;
  canBid: boolean;
  minAllowedBid: number;
  canPass: boolean;

  // Public round state
  highestBid: number | null;
  bidderSeat: number | null;
  trumpRevealed: boolean;
  trumpSuit: Suit | null; // Redacted (null) unless revealed OR viewer is bidder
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

function dealNewRound(
  base: Pick<
    TwentyEightState,
    'players' | 'targetScore' | 'matchScores' | 'roundNumber' | 'dealerSeat' | 'redealCount' | 'roundHistory'
  >,
  rng: () => number = Math.random,
  statusMessage?: string
): TwentyEightState {
  const deck = shuffleCards(createDeck(TWENTY_EIGHT_RANKS), rng);
  const hands: [Card[], Card[], Card[], Card[]] = [[], [], [], []];
  const secondDealHands: [Card[], Card[], Card[], Card[]] = [[], [], [], []];

  // Deal 4 cards to each player for bidding, hold next 4 per player for second deal
  for (let p = 0; p < 4; p++) {
    hands[p] = sortHand(deck.slice(p * 4, p * 4 + 4), TWENTY_EIGHT_RANKS);
    secondDealHands[p] = deck.slice(16 + p * 4, 16 + p * 4 + 4);
  }

  const firstSeat = (base.dealerSeat + 1) % 4;

  return {
    gameId: 'twenty-eight',
    phase: 'bidding',
    players: base.players.map((p, idx) => ({ ...p, seat: idx, team: getTeamForSeat(idx) })),
    targetScore: base.targetScore,
    matchScores: [...base.matchScores] as [number, number],
    roundNumber: base.roundNumber,
    dealerSeat: base.dealerSeat,
    currentSeat: firstSeat,
    redealCount: base.redealCount,

    hands,
    secondDealHands,

    highestBid: null,
    bidderSeat: null,
    passedSeats: [],
    seatBids: [null, null, null, null],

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
      statusMessage ?? `${base.players[firstSeat].name} starts bidding (minimum ${MIN_BID}).`,
    lastRoundSummary: null,
    roundHistory: [...base.roundHistory],
    winnerTeam: null,
  };
}

function findNextActiveBidder(fromSeat: number, passedSeats: number[]): number | null {
  for (let offset = 1; offset <= 4; offset++) {
    const candidate = (fromSeat + offset) % 4;
    if (!passedSeats.includes(candidate)) {
      return candidate;
    }
  }
  return null;
}

function getLedSuit(state: TwentyEightState): Suit | null {
  return state.currentTrick.length > 0 ? state.currentTrick[0].card.suit : null;
}

export function canSeatRevealTrump(state: TwentyEightState, seat: number): boolean {
  if (state.phase !== 'playing') return false;
  if (state.pendingTrickResolution) return false;
  if (state.currentSeat !== seat) return false;
  if (state.trumpRevealed) return false;
  if (state.currentTrick.length === 0) return false;

  const ledSuit = state.currentTrick[0].card.suit;
  const hand = state.hands[seat];
  const hasLedSuit = hand.some((c) => c.suit === ledSuit);
  return !hasLedSuit;
}

export function getLegalCardsForSeat(state: TwentyEightState, seat: number): Card[] {
  if (state.pendingTrickResolution) return [];
  if (state.currentSeat !== seat) return [];

  const hand = state.hands[seat];

  if (state.phase === 'select_trump') {
    return hand;
  }

  if (state.phase !== 'playing') return [];

  // Leading a trick
  if (state.currentTrick.length === 0) {
    // Before trump is revealed, the bidder cannot lead the hidden trump suit
    // unless every card in their hand is of that suit.
    if (!state.trumpRevealed && seat === state.bidderSeat && state.trumpSuit) {
      const nonTrumps = hand.filter((c) => c.suit !== state.trumpSuit);
      if (nonTrumps.length > 0) {
        return nonTrumps;
      }
    }
    return hand;
  }

  // Following a trick
  // If this player just revealed trump on this turn, they MUST play a trump if they hold one.
  if (state.mustPlayTrumpSeat === seat && state.trumpSuit) {
    const trumps = hand.filter((c) => c.suit === state.trumpSuit);
    if (trumps.length > 0) {
      return trumps;
    }
    return hand;
  }

  const ledSuit = state.currentTrick[0].card.suit;
  const sameSuit = hand.filter((c) => c.suit === ledSuit);
  if (sameSuit.length > 0) {
    return sameSuit;
  }

  // Void in led suit: may play any card (as discard if trump not revealed, or trump/discard if revealed)
  return hand;
}

function resolveTrickWinner(
  plays: TrickPlay[],
  { gameId, trumpSuit }: Pick<TwentyEightState, 'gameId' | 'trumpSuit'>,
): {
  winnerSeat: number;
  points: number;
  highlight?: 'jack_cut';
} {
  const ledSuit = plays[0].card.suit;
  // In 28, revealing the led suit preserves the rank order within that suit.
  const compareLeadByRank = gameId === 'twenty-eight' && trumpSuit === ledSuit;
  const priority = (play: TrickPlay): number => {
    if (!compareLeadByRank && play.playedAsTrump) return 2;
    return play.card.suit === ledSuit ? 1 : 0;
  };
  let winner = plays[0];

  for (let i = 1; i < plays.length; i++) {
    const candidate = plays[i];
    const candidatePriority = priority(candidate);
    const winnerPriority = priority(winner);
    if (
      candidatePriority > winnerPriority ||
      (candidatePriority === winnerPriority && RANK_POWER[candidate.card.rank] > RANK_POWER[winner.card.rank])
    ) {
      winner = candidate;
    }
  }

  const points = plays.reduce((sum, p) => sum + getCardPoints(p.card), 0);

  // Detect graceful "Cut the Jack" moment: a trump card beat an opposing team's Jack!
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

function maybeAutoRevealForBidder(state: TwentyEightState): TwentyEightState {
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
      i === bidder ? sortHand([...h, revealed], TWENTY_EIGHT_RANKS, state.trumpSuit) : h
    ) as [Card[], Card[], Card[], Card[]];

    return {
      ...state,
      hands: newHands,
      hiddenTrumpCard: null,
      revealedTrumpCard: revealed,
      trumpRevealed: true,
      trumpRevealedBy: bidder,
      statusMessage: `Last card! Trump revealed: ${SUIT_SYMBOL[revealed.suit]} (${revealed.rank}${SUIT_SYMBOL[revealed.suit]}).`,
    };
  }
  return state;
}

function finalizeTrickSweep(state: TwentyEightState): TwentyEightState {
  if (!state.pendingTrickResolution) return state;

  const completed = state.pendingTrickResolution;
  const winnerTeam = getTeamForSeat(completed.winnerSeat);
  const nextPoints: [number, number] = [...state.teamCardPoints] as [number, number];
  const nextTricks: [number, number] = [...state.teamTricksWon] as [number, number];
  nextPoints[winnerTeam] += completed.points;
  nextTricks[winnerTeam] += 1;

  // Check if all 8 tricks are done
  if (state.trickNumber >= 8) {
    const bidderSeat = state.bidderSeat ?? 0;
    const biddingTeam = getTeamForSeat(bidderSeat);
    const bid = state.highestBid ?? MIN_BID;
    const bidMade = nextPoints[biddingTeam] >= bid;
    const stake = getBidStake(bid);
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

    const teamLabel = roundWinnerTeam === 0 ? 'Team A (South & North)' : 'Team B (East & West)';
    const msg = bidMade
      ? `${teamLabel} made their bid of ${bid} with ${nextPoints[biddingTeam]} pts (+${stake})!`
      : `Bid of ${bid} failed (${nextPoints[biddingTeam]} pts). ${teamLabel} scores +${stake}!`;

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

  const nextState: TwentyEightState = {
    ...state,
    trickNumber: state.trickNumber + 1,
    currentSeat: completed.winnerSeat,
    currentTrick: [],
    pendingTrickResolution: null,
    lastCompletedTrick: completed,
    teamCardPoints: nextPoints,
    teamTricksWon: nextTricks,
    statusMessage: `${state.players[completed.winnerSeat].name} won the trick (+${completed.points} pts) and leads next.`,
  };

  return maybeAutoRevealForBidder(nextState);
}

// ============================================================================
// Smart AI Bot for 28
// ============================================================================

function evaluateInitialFourCards(hand: Card[]): { bestSuit: Suit; bestCard: Card; maxBid: number } {
  const bySuit: Record<Suit, Card[]> = {
    spades: [],
    hearts: [],
    diamonds: [],
    clubs: [],
  };
  for (const card of hand) {
    bySuit[card.suit].push(card);
  }

  let bestSuit: Suit = hand[0].suit;
  let bestSuitScore = -1;

  for (const suit of SUITS) {
    const cards = bySuit[suit];
    if (cards.length === 0) continue;
    const pts = cards.reduce((s, c) => s + getCardPoints(c), 0);
    const hasJack = cards.some((c) => c.rank === 'J') ? 3 : 0;
    const hasNine = cards.some((c) => c.rank === '9') ? 1.5 : 0;
    const score = cards.length * 2.4 + pts * 1.3 + hasJack + hasNine;
    if (score > bestSuitScore) {
      bestSuitScore = score;
      bestSuit = suit;
    }
  }

  const totalPoints = hand.reduce((s, c) => s + getCardPoints(c), 0);
  const longestLen = bySuit[bestSuit].length;
  const hasTopInBest = bySuit[bestSuit].some((c) => c.rank === 'J' || c.rank === '9');

  // Conservative, realistic 4-card bidding estimation (14..20)
  let maxBid = 13; // below min -> pass unless forced or good enough
  if (totalPoints >= 3 || (longestLen >= 2 && hasTopInBest)) {
    maxBid = 14;
  }
  if (totalPoints >= 5 || (longestLen >= 3 && totalPoints >= 3)) {
    maxBid = 15;
  }
  if (totalPoints >= 6 && hasTopInBest) {
    maxBid = 16;
  }
  if (totalPoints >= 8 && longestLen >= 2) {
    maxBid = 17;
  }
  if (totalPoints >= 9 && longestLen >= 3) {
    maxBid = 18;
  }
  if (totalPoints >= 11) {
    maxBid = 20;
  }

  // Pick a lower-value card of bestSuit to hide face-down so high cards stay usable early
  const suitCards = [...bySuit[bestSuit]].sort((a, b) => RANK_POWER[a.rank] - RANK_POWER[b.rank]);
  const bestCard = suitCards[0];

  return { bestSuit, bestCard, maxBid };
}

function computeBotMove(state: TwentyEightState, seat: number): TwentyEightAction | null {
  if (state.pendingTrickResolution) return null;
  if (state.currentSeat !== seat) return null;

  const hand = state.hands[seat];

  if (state.phase === 'bidding') {
    const minNeeded = state.highestBid === null ? MIN_BID : state.highestBid + 1;
    const { maxBid } = evaluateInitialFourCards(hand);

    // Avoid outbidding your own partner unnecessarily
    if (state.bidderSeat !== null && getTeamForSeat(state.bidderSeat) === getTeamForSeat(seat)) {
      if (maxBid <= (state.highestBid ?? 0) + 1) {
        return { type: 'pass' };
      }
    }

    // If everyone else passed and nobody has bid yet, take 14 if hand is decent
    const lastChanceNoBid = state.highestBid === null && state.passedSeats.length === 3;
    if (minNeeded <= maxBid || (lastChanceNoBid && maxBid >= 13)) {
      const bidAmt = Math.min(MAX_BID, Math.max(minNeeded, Math.min(maxBid, minNeeded)));
      return { type: 'bid', amount: bidAmt };
    }
    return { type: 'pass' };
  }

  if (state.phase === 'select_trump') {
    const { bestCard } = evaluateInitialFourCards(hand);
    return { type: 'select_trump', cardId: bestCard.id };
  }

  if (state.phase === 'playing') {
    const legal = getLegalCardsForSeat(state, seat);
    if (legal.length === 0) return null;

    // Leading a trick
    if (state.currentTrick.length === 0) {
      // Lead a Jack (guaranteed winner unless trumped), or a low 0-pt card to probe
      const jacks = legal.filter((c) => c.rank === 'J');
      if (jacks.length > 0) {
        // Prefer non-trump Jack if trump revealed, or any Jack
        return { type: 'play_card', cardId: jacks[0].id };
      }
      // Otherwise lead lowest-point card (preferring 0-pt cards)
      const sortedLow = [...legal].sort(
        (a, b) => getCardPoints(a) - getCardPoints(b) || RANK_POWER[a.rank] - RANK_POWER[b.rank]
      );
      return { type: 'play_card', cardId: sortedLow[0].id };
    }

    // Following a trick
    const currentWinner = resolveTrickWinner(state.currentTrick, state);
    const partnerWinning = getTeamForSeat(currentWinner.winnerSeat) === getTeamForSeat(seat);
    const trickPts = currentWinner.points;

    // Should bot ask to reveal trump when void?
    if (canSeatRevealTrump(state, seat)) {
      const worthRevealing =
        !partnerWinning && (trickPts >= 2 || state.currentTrick.length === 3 || state.trickNumber >= 4);
      if (worthRevealing) {
        return { type: 'reveal_trump' };
      }
    }

    // Check which legal cards would currently win the trick
    const winningCards = legal.filter((card) => {
      const simulated: TrickPlay[] = [
        ...state.currentTrick,
        {
          seat,
          card,
          playedAsTrump: state.trumpRevealed && card.suit === state.trumpSuit,
        },
      ];
      return resolveTrickWinner(simulated, state).winnerSeat === seat;
    });

    if (partnerWinning) {
      // If partner is winning and it's the last seat (or partner played J/trump), feed points!
      const partnerSafe =
        state.currentTrick.length === 3 ||
        state.currentTrick.some(
          (p) =>
            p.seat === currentWinner.winnerSeat &&
            (p.card.rank === 'J' || p.playedAsTrump)
        );
      if (partnerSafe) {
        // Feed highest-point non-winning-waste card (e.g., 10 or A, avoid wasting J if unnecessary)
        const feedable = [...legal].sort((a, b) => {
          const scoreA = a.rank === 'J' ? 0.5 : getCardPoints(a);
          const scoreB = b.rank === 'J' ? 0.5 : getCardPoints(b);
          return scoreB - scoreA || RANK_POWER[a.rank] - RANK_POWER[b.rank];
        });
        return { type: 'play_card', cardId: feedable[0].id };
      }
      // Dump lowest-value card
      const dump = [...legal].sort(
        (a, b) => getCardPoints(a) - getCardPoints(b) || RANK_POWER[a.rank] - RANK_POWER[b.rank]
      );
      return { type: 'play_card', cardId: dump[0].id };
    }

    // Opponent is currently winning: win cheaply if we can
    if (winningCards.length > 0) {
      // Prefer winning with cheapest winning card (avoid burning trump J when 7 of trump wins)
      const cheapestWin = [...winningCards].sort((a, b) => {
        const aTrump = state.trumpRevealed && a.suit === state.trumpSuit ? 1 : 0;
        const bTrump = state.trumpRevealed && b.suit === state.trumpSuit ? 1 : 0;
        if (aTrump !== bTrump) return aTrump - bTrump;
        return RANK_POWER[a.rank] - RANK_POWER[b.rank];
      });
      return { type: 'play_card', cardId: cheapestWin[0].id };
    }

    // Cannot win: dump lowest-point, lowest-power card
    const dump = [...legal].sort(
      (a, b) => getCardPoints(a) - getCardPoints(b) || RANK_POWER[a.rank] - RANK_POWER[b.rank]
    );
    return { type: 'play_card', cardId: dump[0].id };
  }

  return null;
}

// ============================================================================
// Game Catalog Metadata & Plugin Definition
// ============================================================================

export const TWENTY_EIGHT_META: CardGameCatalogEntry = {
  id: 'twenty-eight',
  name: '28 (Twenty-Eight)',
  shortName: '28',
  tagline: 'Classic 4-player partnership trick-taking with hidden trump',
  description:
    'Bid for the contract after seeing 4 cards, hide your trump suit face-down, and work with your partner across the table to capture enough points.',
  minPlayers: 4,
  maxPlayers: 4,
  exactPlayers: 4,
  teamBased: true,
  playable: true,
  badge: 'Playable Now',
  rules: [
    {
      title: 'Card Ranks & Points (28 Total)',
      bullets: [
        '32-card deck: J, 9, A, 10, K, Q, 8, 7 of each suit (ranked highest to lowest).',
        'Jack = 3 pts • Nine = 2 pts • Ace = 1 pt • Ten = 1 pt • K, Q, 8, 7 = 0 pts.',
        '2 fixed partnerships sit opposite each other: South + North (Team A) vs East + West (Team B).',
      ],
    },
    {
      title: 'Two-Stage Deal & Bidding',
      bullets: [
        '4 cards are dealt to each player first. Turn order moves counter-clockwise.',
        'Players bid between 14 and 28 (or Pass) on how many points their team can win.',
        'The highest bidder secretly selects one of their 4 cards to place face-down as the Hidden Trump.',
        'Then 4 more cards are dealt to everyone (8 cards total).',
      ],
    },
    {
      title: 'Hidden Trump & Trick Play',
      bullets: [
        'Players must follow the led suit if they can. Before trump is revealed, the bidder cannot lead their hidden trump suit unless holding only that suit.',
        'When you have no cards of the led suit, you may either Discard (keeping trump hidden) or Reveal Trump.',
        'Revealing trump flips the face-down card open and returns it to the bidder. The player who asked to reveal must play a trump card if they hold one.',
        'Only trump cards played from the moment of reveal onward count as trumps.',
      ],
    },
    {
      title: 'Scoring',
      bullets: [
        'If the bidding team captures at least their bid, they win the round; otherwise the defenders win.',
        'Stakes: 14–19 = 1 pt • 20–23 = 2 pts • 24–28 = 3 pts. First team to 6 match points wins!',
      ],
    },
  ],
};

export const twentyEightGame: CardGameDefinition<
  TwentyEightState,
  TwentyEightAction,
  TwentyEightPlayerView
> = {
  meta: TWENTY_EIGHT_META,

  createMatch(players, options) {
    if (players.length !== 4) {
      throw new Error('28 requires exactly 4 players.');
    }
    const targetScore = options?.targetScore ?? DEFAULT_TARGET_SCORE;
    return dealNewRound(
      {
        players,
        targetScore,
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
    return finalizeTrickSweep(state);
  },

  getPlayerView(state, viewerSeat) {
    const isBidder = state.bidderSeat === viewerSeat;
    const canSeeTrump = state.trumpRevealed || isBidder;
    const legalCards = getLegalCardsForSeat(state, viewerSeat);
    const minAllowedBid = state.highestBid === null ? MIN_BID : state.highestBid + 1;
    const isMyTurn = state.currentSeat === viewerSeat && !state.pendingTrickResolution;

    return {
      gameId: 'twenty-eight',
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
        cardCount: state.hands[seat].length,
        hasHiddenTrump: state.bidderSeat === seat && !state.trumpRevealed && state.hiddenTrumpCard !== null,
        lastBid: state.seatBids[seat],
        hasPassed: state.passedSeats.includes(seat),
      })),

      myHand: sortHand(
        state.hands[viewerSeat] ?? [],
        TWENTY_EIGHT_RANKS,
        canSeeTrump ? state.trumpSuit : null
      ),
      myHiddenTrumpCard: isBidder && !state.trumpRevealed ? state.hiddenTrumpCard : null,
      legalCardIds: legalCards.map((c) => c.id),
      canRevealTrump: canSeatRevealTrump(state, viewerSeat),
      mustPlayTrump: state.mustPlayTrumpSeat === viewerSeat,
      canBid: isMyTurn && state.phase === 'bidding' && minAllowedBid <= MAX_BID,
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

  applyAction(state, seat, action): ActionResult<TwentyEightState> {
    // Round transition actions can be triggered by any human seat
    if (action.type === 'next_round') {
      if (state.phase !== 'round_over') {
        return { ok: false, state, error: 'Round is not over yet.' };
      }
      const nextDealer = (state.dealerSeat + 1) % 4;
      const nextState = dealNewRound({
        players: state.players,
        targetScore: state.targetScore,
        matchScores: state.matchScores,
        roundNumber: state.roundNumber + 1,
        dealerSeat: nextDealer,
        redealCount: 0,
        roundHistory: state.roundHistory,
      });
      return { ok: true, state: nextState };
    }

    if (action.type === 'new_match') {
      if (state.phase !== 'match_over' && state.phase !== 'round_over') {
        return { ok: false, state, error: 'Match is currently in progress.' };
      }
      const nextState = dealNewRound({
        players: state.players,
        targetScore: state.targetScore,
        matchScores: [0, 0],
        roundNumber: 1,
        dealerSeat: (state.dealerSeat + 1) % 4,
        redealCount: 0,
        roundHistory: [],
      });
      return { ok: true, state: nextState };
    }

    if (state.pendingTrickResolution) {
      return { ok: false, state, error: 'Waiting for trick to clear.' };
    }

    if (seat !== state.currentSeat) {
      return { ok: false, state, error: 'It is not your turn.' };
    }

    // ------------------------------------------------------------------------
    // BIDDING PHASE
    // ------------------------------------------------------------------------
    if (state.phase === 'bidding') {
      if (action.type === 'bid') {
        const minAllowed = state.highestBid === null ? MIN_BID : state.highestBid + 1;
        if (!Number.isInteger(action.amount) || action.amount < minAllowed || action.amount > MAX_BID) {
          return {
            ok: false,
            state,
            error: `Bid must be between ${minAllowed} and ${MAX_BID}.`,
          };
        }

        const seatBids = [...state.seatBids];
        seatBids[seat] = action.amount;

        // Check if bidding finishes immediately (bid 28, or all other 3 players already passed)
        const activeCount = 4 - state.passedSeats.length;
        if (action.amount === MAX_BID || activeCount <= 1) {
          return {
            ok: true,
            state: {
              ...state,
              phase: 'select_trump',
              highestBid: action.amount,
              bidderSeat: seat,
              seatBids,
              currentSeat: seat,
              statusMessage: `${state.players[seat].name} won the bid at ${action.amount}! Choosing hidden trump...`,
            },
          };
        }

        const nextSeat = findNextActiveBidder(seat, state.passedSeats)!;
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

        // All 4 passed without any bid -> automatic redeal
        if (passedSeats.length === 4 && state.bidderSeat === null) {
          const nextDealer = (state.dealerSeat + 1) % 4;
          const redealt = dealNewRound(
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
            `All players passed — redealing! ${state.players[(nextDealer + 1) % 4].name} bids first.`
          );
          return { ok: true, state: redealt };
        }

        const remainingActive = [0, 1, 2, 3].filter((s) => !passedSeats.includes(s));

        // If a bid exists and only the bidder remains active -> bidder wins!
        if (state.bidderSeat !== null && remainingActive.length === 1 && remainingActive[0] === state.bidderSeat) {
          return {
            ok: true,
            state: {
              ...state,
              phase: 'select_trump',
              passedSeats,
              seatBids,
              currentSeat: state.bidderSeat,
              statusMessage: `${state.players[state.bidderSeat].name} won the bid at ${state.highestBid}! Choosing hidden trump...`,
            },
          };
        }

        const nextSeat = findNextActiveBidder(seat, passedSeats)!;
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

      return { ok: false, state, error: 'Expected a bid or pass action.' };
    }

    // ------------------------------------------------------------------------
    // TRUMP SELECTION PHASE
    // ------------------------------------------------------------------------
    if (state.phase === 'select_trump') {
      if (action.type !== 'select_trump') {
        return { ok: false, state, error: 'Bidder must select a hidden trump card.' };
      }

      const hand = state.hands[seat];
      const chosen = hand.find((c) => c.id === action.cardId);
      if (!chosen) {
        return { ok: false, state, error: 'Selected trump card is not in your hand.' };
      }

      // Remove chosen card from bidder's hand, then deal second 4 cards to everyone
      const nextHands = state.hands.map((h, idx) => {
        const baseCards = idx === seat ? h.filter((c) => c.id !== chosen.id) : h;
        const combined = [...baseCards, ...state.secondDealHands[idx]];
        return sortHand(combined, TWENTY_EIGHT_RANKS, idx === seat ? chosen.suit : null);
      }) as [Card[], Card[], Card[], Card[]];

      const leadSeat = (state.dealerSeat + 1) % 4;

      return {
        ok: true,
        state: {
          ...state,
          phase: 'playing',
          hands: nextHands,
          secondDealHands: [[], [], [], []],
          trumpSuit: chosen.suit,
          hiddenTrumpCard: chosen,
          revealedTrumpCard: null,
          trumpRevealed: false,
          trumpRevealedBy: null,
          mustPlayTrumpSeat: null,
          trickNumber: 1,
          currentSeat: leadSeat,
          statusMessage: `Hidden trump placed! 4 more cards dealt. ${state.players[leadSeat].name} leads Trick 1.`,
        },
      };
    }

    // ------------------------------------------------------------------------
    // PLAYING PHASE
    // ------------------------------------------------------------------------
    if (state.phase === 'playing') {
      if (action.type === 'reveal_trump') {
        if (!canSeatRevealTrump(state, seat)) {
          return {
            ok: false,
            state,
            error: 'You can only reveal trump when unable to follow the led suit.',
          };
        }

        const bidder = state.bidderSeat!;
        const revealed = state.hiddenTrumpCard!;
        const nextHands = state.hands.map((h, idx) =>
          idx === bidder
            ? sortHand([...h, revealed], TWENTY_EIGHT_RANKS, state.trumpSuit)
            : sortHand(h, TWENTY_EIGHT_RANKS, state.trumpSuit)
        ) as [Card[], Card[], Card[], Card[]];

        const revealerHasTrump = nextHands[seat].some((c) => c.suit === state.trumpSuit);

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
            statusMessage: revealerHasTrump
              ? `${state.players[seat].name} revealed trump: ${SUIT_SYMBOL[revealed.suit]}! Must play a trump card.`
              : `${state.players[seat].name} revealed trump: ${SUIT_SYMBOL[revealed.suit]} (no trumps in hand).`,
          },
        };
      }

      if (action.type === 'play_card') {
        const legal = getLegalCardsForSeat(state, seat);
        const card = legal.find((c) => c.id === action.cardId);
        if (!card) {
          const led = getLedSuit(state);
          const hint =
            state.mustPlayTrumpSeat === seat && state.trumpSuit
              ? `You revealed trump — you must play ${SUIT_SYMBOL[state.trumpSuit]}.`
              : led
                ? `You must follow ${SUIT_SYMBOL[led]}.`
                : 'You cannot lead your hidden trump suit while holding other suits.';
          return { ok: false, state, error: hint };
        }

        const nextHands = state.hands.map((h, idx) =>
          idx === seat ? h.filter((c) => c.id !== card.id) : h
        ) as [Card[], Card[], Card[], Card[]];

        const playedAsTrump = state.trumpRevealed && card.suit === state.trumpSuit;
        const nextTrick: TrickPlay[] = [
          ...state.currentTrick,
          { seat, card, playedAsTrump },
        ];

        // Trick complete (4 cards played)
        if (nextTrick.length === 4) {
          const { winnerSeat, points, highlight } = resolveTrickWinner(nextTrick, state);
          const completed: CompletedTrick = {
            trickNumber: state.trickNumber,
            plays: nextTrick,
            winnerSeat,
            points,
            highlight,
          };

          return {
            ok: true,
            pauseMs: 1550,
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

        const nextSeat = (seat + 1) % 4;
        const updated = maybeAutoRevealForBidder({
          ...state,
          hands: nextHands,
          currentTrick: nextTrick,
          mustPlayTrumpSeat: null,
          currentSeat: nextSeat,
          statusMessage: `${state.players[nextSeat].name}'s turn to play.`,
        });

        return { ok: true, state: updated };
      }
    }

    return { ok: false, state, error: 'Invalid action for current phase.' };
  },

  computeBotAction(state, seat) {
    return computeBotMove(state, seat);
  },
};
