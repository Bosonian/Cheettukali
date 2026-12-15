import { expect, it } from 'vitest';
import { reactionIds, reactionText, universal } from '../shared/reactions.js';
import { resultLines } from '../src/components/ResultShare.js';
import type { AnyPlayerView } from '../shared/games/index.js';
it('uses fixed reaction identifiers and complete locale packs', () => {
  expect(reactionIds.has('arbitrary text')).toBe(false);
  for (const pack of Object.values(universal)) expect(pack.length).toBe(12);
  expect(reactionText('ml:0', 'en')).toBe('അമ്പട കള്ളാ!');
  expect(reactionText('u:0', 'en')).toBe('Well played!');
});
it('uses generic winners by default and actual bid history', () => {
  const view = {
    gameId: 'twenty-eight',
    winnerTeam: 1,
    seats: [{ team: 1, name: 'private' }],
    matchScores: [2, 6],
    roundHistory: [
      { bid: 18, bidMade: true, biddingTeam: 1 },
      { bid: 20, bidMade: false, biddingTeam: 1 },
    ],
  } as unknown as AnyPlayerView;
  expect(resultLines(view)).toEqual(['Team B wins', '6 – 2', 'Highest winning bid · 18']);
  expect(resultLines(view, true)[0]).toBe('private wins');
});
import { standings } from '../src/utils/club.js';
it('computes private streaks and excludes teammates from head to head', () => {
  const rows = [
    [1, 3],
    [0, 2],
    [0, 2],
  ].map((winners, at) => ({ labels: ['A', 'B', 'C', 'D'], teams: [0, 1, 0, 1], winners, at }));
  const [first] = standings(rows);
  expect(first.streak).toBe(2);
  expect(first.games).toBe(3);
  expect(first.against.has('C')).toBe(false);
  expect(first.against.get('D')).toEqual([2, 1]);
});
