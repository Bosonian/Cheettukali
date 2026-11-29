import { describe, expect, it } from 'vitest';
import { SeatMeta } from '../shared/engine.js';
import { twentyNineGame } from '../shared/games/twentyNine.js';
import { inferLocaleFromRegion } from '../shared/regions.js';

const PLAYERS: SeatMeta[] = [0, 1, 2, 3].map((seat) => ({
  seat,
  name: `Player ${seat + 1}`,
  isBot: true,
  connected: true,
  team: seat % 2,
}));

describe('29 (Twenty-Nine) & Regional Geo Engine', () => {
  it('enforces minimum bid 16 and awards +1 last-trick bonus totaling 29 points every round', () => {
    for (let run = 0; run < 20; run++) {
      let state = twentyNineGame.createMatch(PLAYERS, { targetScore: 6 });
      expect(twentyNineGame.getPlayerView(state, state.currentSeat).minAllowedBid).toBe(16);

      // Verify bid 15 is rejected
      const bad = twentyNineGame.applyAction(state, state.currentSeat, { type: 'bid', amount: 15 });
      expect(bad.ok).toBe(false);

      let steps = 0;
      while (state.phase !== 'round_over' && state.phase !== 'match_over') {
        steps += 1;
        expect(steps).toBeLessThan(200);
        if (twentyNineGame.hasPendingTransition?.(state)) {
          state = twentyNineGame.advanceTransition!(state);
          continue;
        }
        const seat = twentyNineGame.getActiveSeat(state)!;
        const move = twentyNineGame.computeBotAction(state, seat)!;
        const res = twentyNineGame.applyAction(state, seat, move);
        expect(res.ok).toBe(true);
        state = res.state;
      }

      // 28 card points + 1 last-trick bonus = 29 points!
      expect(state.teamTricksWon[0] + state.teamTricksWon[1]).toBe(8);
      expect(state.teamCardPoints[0] + state.teamCardPoints[1]).toBe(29);
    }
  });

  it('maps Indian states accurately to regional locales', () => {
    expect(inferLocaleFromRegion('Kerala', 'IN')).toBe('ml');
    expect(inferLocaleFromRegion('West Bengal', 'IN')).toBe('bn');
    expect(inferLocaleFromRegion('Punjab', 'IN')).toBe('hi');
    expect(inferLocaleFromRegion('Tamil Nadu', 'IN')).toBe('ta');
    expect(inferLocaleFromRegion('Telangana', 'IN')).toBe('te');
    expect(inferLocaleFromRegion('Karnataka', 'IN')).toBe('kn');
  });
});
