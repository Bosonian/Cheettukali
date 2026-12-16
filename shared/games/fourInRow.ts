import type { CardGameDefinition, Difficulty, SeatMeta } from '../engine.js';
import { FOUR_META } from './catalog.js';

export const COLS = 7,
  ROWS = 6;
const order = [3, 2, 4, 1, 5, 0, 6];
type Grid = (number | null)[];
export type FourAction = { type: 'drop_piece'; column: number } | { type: 'new_match' };
interface Board {
  gameId: 'four-in-a-row';
  roundNumber: number;
  phase: 'placing' | 'match_over';
  grid: Grid;
  starter: number;
  currentSeat: number;
  winnerSeat: number | null;
  winningLine: number[];
  lastCell: number | null;
  moves: number;
  difficulty: Difficulty;
}
export interface FourState extends Board {
  players: SeatMeta[];
}
export interface FourView extends Board {
  seats: SeatMeta[];
  viewerSeat: number;
}

function createMatch(players: SeatMeta[], options?: { difficulty?: Difficulty }, starter = 0): FourState {
  if (players.length !== 2) throw Error('Four in a Row needs two players');
  return {
    gameId: 'four-in-a-row',
    roundNumber: 1,
    players,
    phase: 'placing',
    grid: Array(COLS * ROWS).fill(null),
    starter,
    currentSeat: starter,
    winnerSeat: null,
    winningLine: [],
    lastCell: null,
    moves: 0,
    difficulty: options?.difficulty ?? 'normal',
  };
}

export function landingCell(grid: Grid, column: number) {
  if (!Number.isInteger(column) || column < 0 || column >= COLS) return -1;
  for (let i = (ROWS - 1) * COLS + column; i >= 0; i -= COLS) if (grid[i] === null) return i;
  return -1;
}

// Enumerate only groups that fit the rectangle. A line cannot wrap at the edge.
const lines: number[][] = [];
for (let r = 0; r < ROWS; r++)
  for (let c = 0; c < COLS; c++) {
    for (const [dr, dc] of [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, -1],
    ]) {
      if (r + 3 * dr >= ROWS || c + 3 * dc < 0 || c + 3 * dc >= COLS) continue;
      lines.push([0, 1, 2, 3].map((i) => (r + dr * i) * COLS + c + dc * i));
    }
  }
const byCell = Array.from({ length: COLS * ROWS }, (_, i) => lines.filter((line) => line.includes(i)));
function win(grid: Grid, cell: number) {
  return byCell[cell].find((line) => line.every((i) => grid[i] === grid[cell]));
}

function evaluate(grid: Grid, seat: number) {
  let total = 0;
  for (const line of lines) {
    let own = 0,
      rival = 0;
    for (const i of line) {
      if (grid[i] === seat) own++;
      else if (grid[i] !== null) rival++;
    }
    if (!rival) total += [0, 1, 6, 36][own];
    if (!own) total -= [0, 1, 6, 36][rival];
  }
  return total;
}

// Bounded negamax on a scratch board. Prefer fast wins, delay forced losses.
function search(grid: Grid, seat: number, depth: number, alpha: number, beta: number) {
  let score = -Infinity,
    column = -1;
  for (const c of order) {
    const cell = landingCell(grid, c);
    if (cell < 0) continue;
    grid[cell] = seat;
    const value: number = win(grid, cell)
      ? 10000 + depth
      : depth === 1
        ? evaluate(grid, seat)
        : -search(grid, 1 - seat, depth - 1, -beta, -alpha).score;
    grid[cell] = null;
    if (value > score) {
      score = value;
      column = c;
    }
    alpha = Math.max(alpha, value);
    if (alpha >= beta) break;
  }
  return { column, score: column < 0 ? 0 : score };
}

export const fourGame: CardGameDefinition<FourState, FourAction, FourView> = {
  meta: FOUR_META,
  createMatch,
  getPlayerView: ({ players, ...board }, viewerSeat) => ({ ...board, seats: players, viewerSeat }),
  getActiveSeat: (s) => (s.phase === 'match_over' ? null : s.currentSeat),
  applyAction(state, seat, action) {
    if (state.players[seat] && action?.type === 'new_match' && state.phase === 'match_over')
      return { ok: true, state: createMatch(state.players, state, 1 - state.starter) };
    const cell = action?.type === 'drop_piece' ? landingCell(state.grid, action.column) : -1;
    if (seat !== state.currentSeat || state.phase !== 'placing' || cell < 0)
      return { ok: false, state, error: 'Choose a column with space on your turn.' };
    const next = structuredClone(state);
    next.grid[cell] = seat;
    next.lastCell = cell;
    next.moves++;
    next.winningLine = win(next.grid, cell) ?? [];
    if (next.winningLine.length) next.winnerSeat = seat;
    if (next.winnerSeat !== null || next.moves === next.grid.length) next.phase = 'match_over';
    else next.currentSeat = 1 - seat;
    return { ok: true, state: next };
  },
  computeBotAction(s, seat) {
    if (seat !== s.currentSeat || s.phase === 'match_over') return null;
    const legal = order.filter((c) => landingCell(s.grid, c) >= 0);
    const column =
      s.difficulty === 'easy'
        ? legal[Math.floor(Math.random() * legal.length)]
        : search(s.grid.slice(), seat, s.difficulty === 'hard' ? 4 : 2, -Infinity, Infinity).column;
    return { type: 'drop_piece', column };
  },
};
