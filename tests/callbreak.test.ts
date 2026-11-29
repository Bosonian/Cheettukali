import { describe, expect, it } from 'vitest';
import { makeCard } from '../shared/cards.js';
import { SeatMeta } from '../shared/engine.js';
import {
  callbreakGame,
  CallbreakState,
  getLegalCallbreakCards,
} from '../shared/games/callbreak.js';

const PLAYERS: SeatMeta[] = [0, 1, 2, 3].map((seat) => ({
  seat,
  name: `Player ${seat + 1}`,
  isBot: true,
  connected: true,
  team: seat,
}));

describe('Callbreak (Lakdi) Card Game Engine', () => {
  it('enforces forced-beat rule when holding a higher card of the led suit', () => {
    const base = callbreakGame.createMatch(PLAYERS);
    const state: CallbreakState = {
      ...base,
      phase: 'playing',
      bids: [3, 3, 3, 3],
      currentSeat: 1,
      currentTrick: [{ seat: 0, card: makeCard('hearts', '10') }],
      hands: [
        [makeCard('clubs', '2')],
        [makeCard('hearts', 'K'), makeCard('hearts', '4'), makeCard('spades', 'A')],
        [makeCard('clubs', '3')],
        [makeCard('clubs', '4')],
      ],
    };

    // Seat 1 holds K♥ (beats 10♥) and 4♥ -> MUST play K♥!
    const legal = getLegalCallbreakCards(state, 1).map((c) => c.id);
    expect(legal).toEqual(['K-hearts']);
  });

  it('completes 10 full simulated 4-bot Callbreak rounds cleanly with 13 tricks per round', () => {
    for (let run = 0; run < 10; run++) {
      let state = callbreakGame.createMatch(PLAYERS);
      let steps = 0;

      while (state.phase !== 'round_over' && state.phase !== 'match_over') {
        steps += 1;
        expect(steps).toBeLessThan(260);
        if (callbreakGame.hasPendingTransition?.(state)) {
          state = callbreakGame.advanceTransition!(state);
          continue;
        }
        const seat = callbreakGame.getActiveSeat(state)!;
        const move = callbreakGame.computeBotAction(state, seat)!;
        const res = callbreakGame.applyAction(state, seat, move);
        expect(res.ok).toBe(true);
        state = res.state;
      }

      const totalTricks = state.tricksWon.reduce((a, b) => a + b, 0);
      expect(totalTricks).toBe(13);
      expect(state.lastRoundSummary).not.toBeNull();
    }
  });
});
