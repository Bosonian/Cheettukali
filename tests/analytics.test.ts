import { it, expect, vi } from 'vitest';
import { cleanProperties, trackEvent } from '../src/utils/analytics.js';
import { isFinished, isRematch } from '../shared/match.js';
it('drops private fields even if smuggled into a category or count', () => {
  expect(
    cleanProperties({
      room: 'ABCD',
      name: 'person',
      url: '/?room=XYZ',
      game_type: 'rummy',
      game_mode: 'ABC',
      selected_language: 'ml',
      ai_player_count: 2,
      human_player_count: 'someone',
      completed_rounds: -1,
    }),
  ).toEqual({ game_type: 'rummy', selected_language: 'ml', ai_player_count: 2 });
});
it('does not contact a provider in development', () => {
  const send = vi.fn();
  vi.stubGlobal('gtag', send);
  trackEvent('landing_viewed');
  expect(send).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});
it('distinguishes matches and rounds', () => {
  for (const id of ['rummy', 'donkey', 'twenty-eight', 'twenty-nine', 'callbreak', 'fifty-six']) {
    expect(isFinished(id, 'round_over')).toBe(['rummy', 'donkey'].includes(id));
    expect(isRematch(id, 'next_round')).toBe(isFinished(id, 'round_over'));
    expect(isFinished(id, 'playing')).toBe(false);
  }
});
