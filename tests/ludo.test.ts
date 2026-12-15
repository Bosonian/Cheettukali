import { it, expect } from 'vitest';
import {
  ludoGame,
  quickGame,
  applyRoll,
  applyMove,
  legalMoves,
  ludoBot,
  cell,
  HOME,
} from '../shared/games/ludo.js';
import { standardRules } from '../shared/ludoRules.js';
const seats = (n: number) =>
  Array.from({ length: n }, (_, seat) => ({
    seat,
    name: String(seat),
    isBot: true,
    connected: true,
    team: seat,
  }));
it('enforces turn, exact home, safe starts, blockades, capture and third six', () => {
  let s = ludoGame.createMatch(seats(4));
  expect(ludoGame.applyAction(s, 1, { type: 'roll' }).ok).toBe(false);
  s = applyRoll(s, 6);
  expect(ludoGame.applyAction(s, 0, { type: 'roll' }).ok).toBe(false);
  s = applyMove(s, 0);
  s = applyMove(applyRoll(s, 6), 0);
  s = applyRoll(s, 6);
  expect(s.currentSeat).toBe(1);
  s.currentSeat = 0;
  s.positions[0] = [0, 55, 57, 57];
  s.positions[1] = [40, 40, 47, 51];
  s.rules.blockades = true;
  expect(legalMoves(applyRoll(s, 3))).toEqual([]);
  s.rules.blockades = false;
  expect(applyMove(applyRoll(s, 1), 0).captures[0]).toBe(2);
  s.positions[0] = [7, 57, 57, 57];
  expect(applyMove(applyRoll(s, 1), 0).captures[0]).toBe(0);
  s.positions[0][0] = 56;
  expect(applyMove(applyRoll(s, 1), 0).winnerSeat).toBe(0);
});
it('walks every path and runs seeded rule combinations to completion', () => {
  let seed = 812;
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let mask = 0; mask < 128; mask++) {
    const rules = standardRules();
    (Object.keys(rules) as (keyof typeof rules)[]).forEach((key, i) => (rules[key] = !!(mask & (1 << i))));
    for (const game of [ludoGame, quickGame]) {
      const n = 2 + (mask % 3);
      let s = game.createMatch(seats(n), {
        rules,
        difficulty: (['easy', 'normal', 'hard'] as const)[mask % 3],
      });
      for (let j = 0; j < n; j++)
        expect(new Set(Array.from({ length: 51 }, (_, i) => cell(s, j, i))).size).toBe(51);
      for (let i = 0; i < 3500 && s.phase !== 'match_over'; i++) {
        s = applyRoll(s, Math.floor(rng() * 6) + 1);
        const a = ludoBot(s, rng);
        if (a.type === 'move') s = applyMove(s, a.token);
        if (s.positions.flat().some((p) => p < -1 || p > HOME)) throw Error('path');
      }
      expect(s.winnerSeat).not.toBeNull();
      expect(s.positions[s.winnerSeat!].every((p) => p === HOME)).toBe(true);
    }
  }
}, 30000);
