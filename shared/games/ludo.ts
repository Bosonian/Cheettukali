import type { CardGameDefinition, Difficulty, SeatMeta, ActionResult } from '../engine.js';
import { LUDO_META, QUICK_META } from './catalog.js';
import { standardRules, type LudoRules } from '../ludoRules.js';

export const HOME = 57;
export const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];
export type LudoAction = { type: 'roll' } | { type: 'move'; token: number } | { type: 'new_match' };
interface Board {
  gameId: 'ludo' | 'quick-ludo';
  roundNumber: number;
  phase: 'rolling' | 'moving' | 'match_over';
  currentSeat: number;
  winnerSeat: number | null;
  positions: number[][];
  rules: LudoRules;
  difficulty: Difficulty;
  die: number | null;
  lastRoll: number | null;
  sixes: number;
  rolls: number;
  captures: number[];
  statusMessage: string;
  lastMove: { seat: number; token: number; to: number; capture: boolean } | null;
}
export interface LudoState extends Board {
  players: SeatMeta[];
}
export interface LudoView extends Board {
  seats: SeatMeta[];
  viewerSeat: number;
  legal: number[];
}
export function side(seat: number, count: number) {
  return count === 2 ? seat * 2 : seat;
}
export function cell(board: Board, seat: number, pos: number) {
  return pos >= 0 && pos <= 50 ? (pos + side(seat, board.positions.length) * 13) % 52 : -1;
}
function occupants(b: Board, seat: number, pos: number) {
  const where = cell(b, seat, pos);
  if (where < 0 || SAFE.includes(where)) return [];
  return b.positions.flatMap((tokens, i) =>
    i === seat ? [] : tokens.flatMap((p, t) => (cell(b, i, p) === where ? [{ i, t }] : [])),
  );
}
export function destination(b: Board, p: number) {
  if (p === -1) return b.rules.sixToEnter && b.die !== 6 ? -1 : 0;
  return p + b.die!;
}
export function legalMoves(b: Board) {
  if (b.phase !== 'moving' || !b.die) return [];
  const seat = b.currentSeat;
  const choices = b.positions[seat].flatMap((p, t) => {
    const to = destination(b, p);
    if (to < 0 || to > HOME) return [];
    if (b.rules.blockades)
      for (let step = p + 1; step <= to; step++) if (occupants(b, seat, step).length >= 2) return [];
    return [{ t, capture: !!occupants(b, seat, to).length }];
  });
  const force = b.rules.mustCapture && choices.some((c) => c.capture);
  return choices.filter((c) => !force || c.capture).map((c) => c.t);
}
function advance(s: LudoState, again: boolean) {
  if (!again) {
    s.currentSeat = (s.currentSeat + 1) % s.players.length;
    s.sixes = 0;
  }
  s.die = null;
  s.phase = 'rolling';
}
export function fairRoll() {
  const sample = new Uint8Array(1);
  do {
    crypto.getRandomValues(sample);
  } while (sample[0] >= 252);
  return (sample[0] % 6) + 1;
}
// This deterministic function is called with an internally generated value, never client input.
export function applyRoll(state: LudoState, value: number) {
  if (state.phase !== 'rolling' || !Number.isInteger(value) || value < 1 || value > 6)
    throw Error('Invalid roll');
  const s = structuredClone(state);
  s.rolls++;
  s.lastRoll = value;
  s.die = value;
  s.phase = 'moving';
  s.sixes = value === 6 ? s.sixes + 1 : 0;
  if (s.sixes === 3 && s.rules.threeSixes) {
    s.statusMessage = 'Third six. Turn passes.';
    advance(s, false);
  } else if (!legalMoves(s).length) {
    s.statusMessage = 'No legal move.';
    advance(s, value === 6 && s.rules.extraSix);
  } else s.statusMessage = 'Choose a highlighted piece.';
  return s;
}
export function applyMove(state: LudoState, token: number) {
  if (!legalMoves(state).includes(token)) throw Error('Invalid move');
  const s = structuredClone(state),
    seat = s.currentSeat;
  const to = destination(s, s.positions[seat][token]);
  const captured = occupants(s, seat, to);
  for (const { i, t } of captured) s.positions[i][t] = -1;
  s.positions[seat][token] = to;
  s.captures[seat] += captured.length;
  s.lastMove = { seat, token, to, capture: captured.length > 0 };
  s.statusMessage = captured.length
    ? 'Captured ' + captured.length + '!'
    : to === HOME
      ? 'Home!'
      : 'Moved ' + s.die + '.';
  if (s.positions[seat].every((p) => p === HOME)) {
    s.phase = 'match_over';
    s.winnerSeat = seat;
    s.statusMessage = s.players[seat].name + ' wins!';
    s.die = null;
  } else
    advance(
      s,
      !!(
        (s.die === 6 && s.rules.extraSix) ||
        (captured.length && s.rules.extraCapture) ||
        (to === HOME && s.rules.extraHome)
      ),
    );
  return s;
}
export function ludoBot(s: LudoState, rng = Math.random): LudoAction {
  if (s.phase === 'rolling') return { type: 'roll' };
  const legal = legalMoves(s);
  if (s.difficulty === 'easy') return { type: 'move', token: legal[Math.floor(rng() * legal.length)] };
  const seat = s.currentSeat;
  function score(t: number) {
    const pos = s.positions[seat][t],
      to = destination(s, pos);
    const target = cell(s, seat, to);
    const safe = target < 0 || SAFE.includes(target);
    const victims = occupants(s, seat, to);
    let value = to === HOME ? 120 : to * 0.35 + (pos === -1 ? 18 : 0) + (safe ? 14 : 0) + 40 * victims.length;
    if (s.difficulty === 'hard') {
      for (const { i, t } of victims) value += s.positions[i][t] * 0.6;
      if (!safe)
        s.positions.forEach((tokens, i) => {
          if (i !== seat)
            for (const p of tokens) {
              const diff = (target - cell(s, i, p) + 52) % 52;
              if (p >= 0 && diff > 0 && diff <= 6 && p + diff <= 50) value -= 10 + to * 0.6;
            }
        });
    }
    return value;
  }
  return { type: 'move', token: legal.reduce((best, t) => (score(t) > score(best) ? t : best)) };
}
function definition(quick: boolean): CardGameDefinition<LudoState, LudoAction, LudoView> {
  const meta = quick ? QUICK_META : LUDO_META;
  return {
    meta,
    createMatch(players, options) {
      if (players.length < 2 || players.length > 4) throw Error('Ludo needs 2–4 players');
      return {
        gameId: quick ? 'quick-ludo' : 'ludo',
        players,
        roundNumber: 1,
        phase: 'rolling',
        currentSeat: 0,
        winnerSeat: null,
        positions: players.map(() => Array(quick ? 2 : 4).fill(-1)),
        rules: options?.rules ?? standardRules(quick),
        difficulty: options?.difficulty ?? 'normal',
        die: null,
        lastRoll: null,
        sixes: 0,
        rolls: 0,
        captures: players.map(() => 0),
        statusMessage: 'Roll to begin.',
        lastMove: null,
      };
    },
    getPlayerView({ players, ...board }, viewerSeat) {
      return { ...board, viewerSeat, seats: players, legal: legalMoves(board) };
    },
    getActiveSeat: (s) => (s.phase === 'match_over' ? null : s.currentSeat),
    applyAction(state, seat, a): ActionResult<LudoState> {
      if (state.players[seat]) {
        if (a.type === 'new_match' && state.phase === 'match_over')
          return { ok: true, state: definition(quick).createMatch(state.players, state) };
        if (seat === state.currentSeat) {
          if (a.type === 'roll' && state.phase === 'rolling')
            return { ok: true, state: applyRoll(state, fairRoll()) };
          if (a.type === 'move' && legalMoves(state).includes(a.token))
            return { ok: true, state: applyMove(state, a.token) };
        }
      }
      return { ok: false, state, error: 'Check whose turn it is and choose a highlighted piece.' };
    },
    computeBotAction: (s) => (s.phase === 'match_over' ? null : ludoBot(s)),
  };
}
export const ludoGame = definition(false);
export const quickGame = definition(true);
