import { expect, it } from 'vitest';
import { lessons, puzzle } from '../src/utils/lessons.js';
import { RANK_POWER, CARD_POINTS, MIN_BID, getBidStake } from '../shared/games/twentyEight.js';
it('changes five distinct challenges only at UTC midnight', () => {
  const day = puzzle(new Date('2026-12-15T00:00Z'));
  expect(day).toEqual(puzzle(new Date('2026-12-16T00:59+01:00')));
  expect(new Set(day.indices).size).toBe(5);
  expect(day).not.toEqual(puzzle(new Date('2026-12-16T00:00Z')));
});
it('keeps bilingual examples and point arithmetic aligned', () => {
  const answer = (i: number) => lessons[i].options[lessons[i].answer];
  expect(lessons).toHaveLength(12);
  for (const l of lessons)
    expect(l.why.every(Boolean) && l.hint.every(Boolean) && l.question.every(Boolean)).toBe(true);
  expect(RANK_POWER.J).toBeGreaterThan(RANK_POWER['9']);
  expect(+answer(1)).toBe(CARD_POINTS.J + CARD_POINTS['9'] + CARD_POINTS.A + CARD_POINTS['7']);
  expect(+answer(3)).toBe(MIN_BID);
  expect(+answer(9)).toBe(28 - 11 - 10);
  expect(+answer(10)).toBe(getBidStake(20));
});
