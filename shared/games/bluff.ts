import { createDeck, shuffleCards, STANDARD_RANKS, type Card, type Rank } from '../cards.js';
import type { CardGameDefinition, SeatMeta, Difficulty } from '../engine.js';
import { BLUFF_META } from './catalog.js';

type Phase = 'declare' | 'challenge' | 'reveal' | 'match_over';
export type BluffAction =
  { type: 'declare'; rank: Rank; ids: string[] } | { type: 'challenge' | 'skip' | 'accept' | 'new_match' };
interface Public {
  gameId: 'bluff';
  roundNumber: number;
  phase: Phase;
  currentSeat: number;
  rank: Rank | null;
  lastSeat: number;
  count: number;
  deadline: number;
  winnerSeat: number | null;
  passed: number[];
  exposed: Card[];
  statusMessage: string;
  difficulty: Difficulty;
  handoff: boolean;
  attempts: number[];
  caught: number[];
  plays: number;
}
export interface BluffState extends Public {
  players: SeatMeta[];
  hands: Card[][];
  pile: Card[];
  discard: Card[];
}
export interface BluffView extends Public {
  viewerSeat: number;
  myHand: Card[];
  seats: (SeatMeta & { cardCount: number })[];
  pileSize: number;
}

function viewFor(s: BluffState, viewerSeat: number): BluffView {
  const { hands, pile, discard: _, players, ...visible } = s;
  return {
    ...visible,
    viewerSeat,
    myHand: hands[viewerSeat],
    pileSize: pile.length,
    seats: players.map((p, i) => ({ ...p, cardCount: hands[i].length })),
  };
}
function next(s: BluffState, from: number) {
  for (let i = 1; i <= s.players.length; i++) {
    const n = (from + i) % s.players.length;
    if (!s.passed.includes(n)) return n;
  }
  return from;
}
function clear(s: BluffState) {
  s.rank = null;
  s.count = 0;
  s.passed = [];
  s.exposed = [];
  s.deadline = 0;
  s.lastSeat = -1;
}
function accepted(s: BluffState) {
  if (!s.hands[s.lastSeat].length) {
    s.phase = 'match_over';
    s.winnerSeat = s.lastSeat;
    s.statusMessage = 'Final play accepted.';
    return;
  }
  s.phase = 'declare';
  s.currentSeat = next(s, s.lastSeat);
  if (s.currentSeat === s.lastSeat) {
    s.discard.push(...s.pile);
    s.pile = [];
    clear(s);
    s.statusMessage = 'Everyone else passed. Lead any rank.';
  } else s.statusMessage = 'Match the claim or pass.';
}
function challenge(s: BluffState, seat: number) {
  s.exposed = s.pile.slice(-s.count);
  const lied = s.exposed.some((c) => c.rank !== s.rank);
  const loser = lied ? s.lastSeat : seat;
  if (lied) s.caught[s.lastSeat]++;
  s.statusMessage =
    (lied ? 'Bluff caught! ' : 'Truthful claim. ') +
    s.players[loser].name +
    ' collects ' +
    s.pile.length +
    (s.pile.length === 1 ? ' card.' : ' cards.');
  s.hands[loser].push(...s.pile);
  s.pile = [];
  s.phase = 'reveal';
  s.currentSeat = lied ? seat : s.lastSeat;
  s.deadline = 0;
}

// Only the projected view reaches strategy code. No reference to pile cards or opposing hands.
export function bluffBot(v: BluffView, rng = Math.random): BluffAction {
  const level = v.difficulty;
  const matching = (rank: Rank) => v.myHand.filter((c) => c.rank === rank);
  if (v.phase === 'challenge') {
    const left = 4 - matching(v.rank!).length;
    const impossible = left < v.count;
    const history = v.caught[v.lastSeat] / Math.max(1, v.attempts[v.lastSeat]);
    const probability = Array.from(
      { length: v.count },
      (_, i) => Math.max(0, left - i) / (52 - v.myHand.length - i),
    ).reduce((a, b) => a * b, 1);
    const risk =
      level === 'easy'
        ? 0.12
        : impossible
          ? 1
          : level === 'normal'
            ? 0.14 + history * 0.2
            : Math.min(
                0.95,
                0.12 +
                  history * 0.4 +
                  (1 - probability) * 0.13 +
                  (v.seats[v.lastSeat].cardCount === 0 ? 0.55 : 0),
              );
    return { type: rng() < risk ? 'challenge' : 'accept' };
  }
  const best = [...STANDARD_RANKS].sort((a, b) => matching(b).length - matching(a).length)[0];
  const rank = v.rank ?? best;
  const cards = matching(rank);
  const bluff = level === 'easy' ? 0.32 : level === 'normal' ? 0.16 : 0.09;
  if (v.rank && !cards.length && rng() > (level === 'easy' ? 0.55 : 0.3)) return { type: 'skip' };
  const chosen = cards.length && rng() >= bluff ? cards : v.myHand.slice(0, 1);
  return { type: 'declare', rank, ids: chosen.map((c) => c.id) };
}

export function settleBluff(state: BluffState, rng = Math.random) {
  const s = structuredClone(state);
  if (s.phase === 'challenge') {
    const bot = s.players.find(
      (p) => p.isBot && p.seat !== s.lastSeat && bluffBot(viewFor(s, p.seat), rng).type === 'challenge',
    );
    if (bot) challenge(s, bot.seat);
    else accepted(s);
  } else if (s.phase === 'reveal') {
    const winner = s.hands.findIndex((h) => h.length === 0);
    clear(s);
    s.phase = winner < 0 ? 'declare' : 'match_over';
    s.winnerSeat = winner < 0 ? null : winner;
  }
  return s;
}
export const bluffGame: CardGameDefinition<BluffState, BluffAction, BluffView> = {
  meta: BLUFF_META,
  createMatch(players, options) {
    if (players.length < 3 || players.length > 6) throw Error('Bluff needs 3–6 players');
    const hands = players.map(() => [] as Card[]);
    shuffleCards(createDeck(), options?.rng).forEach((c, i) => hands[i % hands.length].push(c));
    return {
      gameId: 'bluff',
      players,
      roundNumber: 1,
      phase: 'declare',
      currentSeat: 0,
      rank: null,
      hands,
      pile: [],
      discard: [],
      lastSeat: -1,
      count: 0,
      deadline: 0,
      winnerSeat: null,
      passed: [],
      exposed: [],
      difficulty: options?.difficulty ?? 'normal',
      handoff: !!options?.handoff,
      attempts: players.map(() => 0),
      caught: players.map(() => 0),
      plays: 0,
      statusMessage: 'Lead any rank.',
    };
  },
  getPlayerView: viewFor,
  getActiveSeat: (s) =>
    s.phase === 'declare' || (s.phase === 'challenge' && s.handoff) ? s.currentSeat : null,
  hasPendingTransition: (s) => s.phase === 'reveal' || (s.phase === 'challenge' && !s.handoff),
  advanceTransition: (s) => settleBluff(s),
  computeBotAction: (s, i) => bluffBot(viewFor(s, i)),
  applyAction(state, seat, a) {
    const fail = { ok: false, state, error: 'That play is no longer available.' };
    if (!state.players[seat]) return fail;
    if (a.type === 'new_match' && state.phase === 'match_over')
      return { ok: true, state: bluffGame.createMatch(state.players, state) };
    const s = structuredClone(state);
    if (s.phase === 'challenge') {
      if (seat === s.lastSeat || (s.handoff ? seat !== s.currentSeat : Date.now() >= s.deadline)) return fail;
      if (a.type === 'challenge') challenge(s, seat);
      else if (a.type === 'accept' && s.handoff) accepted(s);
      else return fail;
      return { ok: true, state: s };
    }
    if (s.phase !== 'declare' || s.currentSeat !== seat) return fail;
    if (a.type === 'skip' && s.rank) {
      s.passed.push(seat);
      accepted(s);
    } else if (a.type === 'declare') {
      if (
        !STANDARD_RANKS.includes(a.rank) ||
        (s.rank && s.rank !== a.rank) ||
        !Array.isArray(a.ids) ||
        !a.ids.length ||
        a.ids.length > 4
      )
        return fail;
      const cards = s.hands[seat].filter((c) => a.ids.includes(c.id));
      if (cards.length !== a.ids.length) return fail;
      s.hands[seat] = s.hands[seat].filter((c) => !a.ids.includes(c.id));
      s.pile.push(...cards);
      s.rank = a.rank;
      s.lastSeat = seat;
      s.count = cards.length;
      s.phase = 'challenge';
      s.deadline = s.handoff ? 0 : Date.now() + 5500;
      s.attempts[seat]++;
      s.plays++;
      s.currentSeat = (seat + 1) % s.players.length;
      s.statusMessage = s.players[seat].name + ' claims ' + cards.length + ' × ' + a.rank;
    } else return fail;
    return { ok: true, state: s };
  },
};
