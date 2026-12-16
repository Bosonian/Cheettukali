import type { CardGameDefinition, SeatMeta } from '../engine.js';
import { fairRoll } from '../dice.js';
import { SNAKES_META } from './catalog.js';

// Single source for the illustrated board and the authoritative jump rules.
export const jumps: Readonly<Record<number, number>> = {
  3: 24,
  6: 35,
  9: 28,
  21: 58,
  32: 50,
  44: 66,
  61: 82,
  68: 89,
  77: 97,
  19: 1,
  31: 12,
  38: 16,
  54: 34,
  73: 51,
  79: 57,
  91: 69,
  95: 76,
  99: 81,
};

export type SnakesAction = { type: 'roll' } | { type: 'new_match' };
interface Race {
  gameId: 'snakes';
  roundNumber: number;
  phase: 'rolling' | 'match_over';
  currentSeat: number;
  winnerSeat: number | null;
  squares: number[];
  climbs: number[];
  slides: number[];
  rolls: number;
  last: { seat: number; die: number; from: number; landed: number; to: number } | null;
}
export interface SnakesState extends Race {
  players: SeatMeta[];
}
export interface SnakesView extends Race {
  seats: SeatMeta[];
  viewerSeat: number;
}

function createMatch(players: SeatMeta[]): SnakesState {
  if (players.length < 2 || players.length > 4) throw Error('Snakes & Ladders needs 2–4 players');
  return {
    gameId: 'snakes',
    players,
    roundNumber: 1,
    phase: 'rolling',
    currentSeat: 0,
    winnerSeat: null,
    squares: players.map(() => 0),
    climbs: players.map(() => 0),
    slides: players.map(() => 0),
    rolls: 0,
    last: null,
  };
}

export function moveSnake(state: SnakesState, die: number): SnakesState {
  if (state.phase !== 'rolling' || !Number.isInteger(die) || die < 1 || die > 6) throw Error('Invalid roll');
  const next = structuredClone(state);
  const seat = state.currentSeat;
  const from = state.squares[seat];
  const landed = from + die;
  const to = landed > 100 ? from : (jumps[landed] ?? landed);
  next.last = { seat, die, from, landed, to };
  next.rolls++;
  next.squares[seat] = to;
  if (to > landed) next.climbs[seat]++;
  if (to < landed && landed <= 100) next.slides[seat]++;
  if (to === 100) {
    next.phase = 'match_over';
    next.winnerSeat = seat;
  } else if (die !== 6 || landed > 100) {
    next.currentSeat = (seat + 1) % state.players.length;
  }
  return next;
}

export const snakesGame: CardGameDefinition<SnakesState, SnakesAction, SnakesView> = {
  meta: SNAKES_META,
  createMatch,
  getPlayerView: ({ players, ...board }, viewerSeat) => ({ ...board, seats: players, viewerSeat }),
  getActiveSeat: (s) => (s.phase === 'match_over' ? null : s.currentSeat),
  applyAction(state, seat, action) {
    if (state.players[seat] && action?.type === 'new_match' && state.phase === 'match_over')
      return { ok: true, state: createMatch(state.players) };
    if (seat !== state.currentSeat || action?.type !== 'roll' || state.phase !== 'rolling')
      return { ok: false, state, error: 'Wait for your turn to roll.' };
    return { ok: true, state: moveSnake(state, fairRoll()) };
  },
  computeBotAction: (s, seat) => (s.phase === 'rolling' && seat === s.currentSeat ? { type: 'roll' } : null),
};
