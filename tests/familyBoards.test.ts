import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../shared/engine.js';
import { jumps, moveSnake, snakesGame } from '../shared/games/snakes.js';
import { fourGame, landingCell } from '../shared/games/fourInRow.js';
import { getGameDefinition } from '../shared/games/index.js';
import { resultLines } from '../src/components/ResultShare.js';
import { standings } from '../src/utils/club.js';

const seats = (n = 2) =>
  Array.from({ length: n }, (_, seat) => ({
    seat,
    team: seat,
    name: 'Guest ' + seat,
    isBot: false,
    connected: true,
  }));

describe('Snakes & Ladders', () => {
  it('uses the illustrated jumps only when landing, supports a shared square and extra rolls', () => {
    expect(getGameDefinition('snakes')).toBe(snakesGame);
    expect(() => snakesGame.createMatch(seats(1))).toThrow();
    expect(() => snakesGame.createMatch(seats(5))).toThrow();
    const s = snakesGame.createMatch(seats());
    expect(snakesGame.applyAction(s, 1, { type: 'roll' }).ok).toBe(false);
    for (const n of [0, 7, 1.5, NaN]) expect(() => moveSnake(s, n)).toThrow();
    for (const [key, dest] of Object.entries(jumps)) {
      const after = moveSnake({ ...s, squares: [Number(key) - 1, dest] }, 1);
      expect(after.squares).toEqual([dest, dest]);
      expect(after.climbs[0]).toBe(Number(dest > Number(key)));
      expect(after.slides[0]).toBe(Number(dest < Number(key)));
      expect(jumps[dest]).toBeUndefined();
    }
    expect(moveSnake(s, 6)).toMatchObject({ squares: [35, 0], currentSeat: 0 });
    expect(moveSnake({ ...s, squares: [18, 0] }, 4)).toMatchObject({ squares: [22, 0], currentSeat: 1 });
    expect(s.squares).toEqual([0, 0]);
  });
  it('passes on overshoot, finishes only at 100 and resets on rematch', () => {
    const s = { ...snakesGame.createMatch(seats()), squares: [98, 94] };
    const after = moveSnake(s, 6);
    expect(after).toMatchObject({ currentSeat: 1, squares: [98, 94], slides: [0, 0] });
    const win = moveSnake(after, 6);
    expect(win.winnerSeat).toBe(1);
    expect(snakesGame.getActiveSeat(win)).toBeNull();
    expect(snakesGame.applyAction(win, 1, { type: 'roll' }).ok).toBe(false);
    expect(resultLines(snakesGame.getPlayerView(win, 0))).toEqual([
      'Player 2 wins',
      '2 rolls',
      '0 ladders · 0 slides',
    ]);
    expect(snakesGame.applyAction(win, 0, { type: 'new_match' }).state).toEqual(
      snakesGame.createMatch(seats()),
    );
  });
  it('completes 150 seeded races without moving opponents or leaving the board', () => {
    let seed = 341;
    for (let i = 0; i < 150; i++) {
      let s = snakesGame.createMatch(seats(2 + (i % 3)));
      while (s.phase === 'rolling' && s.rolls < 2000) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const next = moveSnake(s, 1 + Math.floor((seed * 6) / 2 ** 32));
        if (next.squares.some((n, k) => n < 0 || n > 100 || (k !== s.currentSeat && n !== s.squares[k])))
          throw Error('Bad move');
        s = next;
      }
      expect(s.squares[s.winnerSeat!]).toBe(100);
    }
  });
});

function play(columns: number[], difficulty: Difficulty = 'normal') {
  let s = fourGame.createMatch(seats(), { difficulty });
  for (const column of columns) {
    const next = fourGame.applyAction(s, s.currentSeat, { type: 'drop_piece', column });
    expect(next.ok).toBe(true);
    s = next.state;
  }
  return s;
}
describe('Four in a Row', () => {
  it('drops under gravity and rejects invalid, full or out-of-turn columns', () => {
    expect(getGameDefinition('four-in-a-row')).toBe(fourGame);
    expect(() => fourGame.createMatch(seats(3))).toThrow();
    const s = play([0, 0, 0, 0, 0, 0]);
    expect(s.lastCell).toBe(0);
    expect(landingCell(s.grid, 1)).toBe(36);
    for (const column of [0, -1, 7, 1.5, NaN])
      expect(fourGame.applyAction(s, 0, { type: 'drop_piece', column }).ok).toBe(false);
    expect(fourGame.applyAction(s, 1, { type: 'drop_piece', column: 1 }).ok).toBe(false);
    expect(fourGame.applyAction(s, 0, { type: 'new_match' }).ok).toBe(false);
  });
  const diagonal = [0, 1, 1, 2, 4, 2, 2, 3, 4, 3, 5, 3, 3];
  it.each([
    { columns: [0, 1, 0, 1, 0, 1, 0] },
    { columns: [0, 0, 1, 1, 2, 2, 3] },
    { columns: diagonal },
    { columns: diagonal.map((n) => 6 - n) },
  ])('finds the winning four in $columns and alternates the next starter', ({ columns }) => {
    const s = play(columns, 'hard');
    expect(s.winnerSeat).toBe(0);
    expect(s.winningLine).toHaveLength(4);
    expect(s.winningLine.every((i) => s.grid[i] === 0)).toBe(true);
    expect(fourGame.computeBotAction(s, 0)).toBeNull();
    expect(fourGame.applyAction(s, 0, { type: 'drop_piece', column: 2 }).ok).toBe(false);
    const rematch = fourGame.applyAction(s, 1, { type: 'new_match' }).state;
    expect(rematch).toMatchObject({ moves: 0, starter: 1, currentSeat: 1, difficulty: 'hard' });
  });
  it('recognises a legal 42-move draw, shares it and excludes it from wins and losses', () => {
    const s = play([
      6, 0, 1, 2, 1, 6, 4, 2, 1, 2, 6, 3, 0, 0, 3, 3, 4, 4, 5, 5, 5, 5, 4, 5, 5, 1, 1, 0, 3, 6, 1, 4, 6, 3, 2,
      6, 3, 0, 0, 4, 2, 2,
    ]);
    expect(s).toMatchObject({ winnerSeat: null, phase: 'match_over', winningLine: [] });
    expect(resultLines(fourGame.getPlayerView(s, 0))).toEqual(['Draw', '42 moves', 'Full board']);
    const [row] = standings([{ at: 1, labels: ['A', 'B'], teams: [0, 1], winners: [] }]);
    expect(row).toMatchObject({ wins: 0, draws: 1, games: 1 });
    expect(row.against.size).toBe(0);
  });
  it.each(['normal', 'hard'] as const)('takes a win or blocks an immediate threat on %s', (difficulty) => {
    for (const columns of [
      [0, 1, 0, 1, 0],
      [0, 1, 0, 1, 0, 6],
    ]) {
      const s = play(columns, difficulty);
      const before = s.grid.slice();
      expect(fourGame.computeBotAction(s, s.currentSeat)).toEqual({ type: 'drop_piece', column: 0 });
      expect(s.grid).toEqual(before);
    }
  });
  it('plays bot matches at each level, filling exactly one empty cell per move', () => {
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      let s = play([], difficulty);
      while (s.moves < 42 && s.phase === 'placing') {
        const mover = s.currentSeat;
        const a = fourGame.computeBotAction(s, mover)!;
        const { ok, state } = fourGame.applyAction(s, mover, a);
        expect(ok).toBe(true);
        expect(state.grid.filter((v, i) => v !== s.grid[i])).toEqual([mover]);
        s = state;
      }
      expect(s.phase).toBe('match_over');
      expect(s.moves === 42 || s.winnerSeat !== null).toBe(true);
    }
  });
});
