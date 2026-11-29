import { describe, expect, it } from 'vitest';
import { SeatMeta } from '../shared/engine.js';
import {
  createFiftySixDeck,
  fiftySixGame,
  FiftySixState,
} from '../shared/games/fiftySix.js';
import { getCardPoints } from '../shared/games/twentyEight.js';

const SIX_PLAYERS: SeatMeta[] = Array.from({ length: 6 }, (_, seat) => ({
  seat,
  name: `Cousin ${seat + 1}`,
  isBot: true,
  connected: true,
  team: seat % 2,
}));

describe('56 (Fifty-Six) 6-Player Double-Deck Card Game Engine', () => {
  it('uses a 48-card double deck summing to exactly 56 points', () => {
    const deck = createFiftySixDeck();
    expect(deck).toHaveLength(48);
    const uniqueIds = new Set(deck.map((c) => c.id));
    expect(uniqueIds.size).toBe(48);
    const totalPts = deck.reduce((sum, c) => sum + getCardPoints(c), 0);
    expect(totalPts).toBe(56);
  });

  it('enforces the authentic first-played tiebreaker for identical cards', () => {
    const base = fiftySixGame.createMatch(SIX_PLAYERS);
    const state: FiftySixState = {
      ...base,
      phase: 'playing',
      bidderSeat: 0,
      highestBid: 30,
      trumpSuit: 'hearts',
      trumpRevealed: true,
      currentSeat: 0,
      trickNumber: 1,
      currentTrick: [],
      hands: [
        [{ id: 'J-spades-1', suit: 'spades', rank: 'J' }],
        [{ id: '9-spades-1', suit: 'spades', rank: '9' }],
        [{ id: 'J-spades-2', suit: 'spades', rank: 'J' }], // Identical J♠ played AFTER Seat 0!
        [{ id: 'A-spades-1', suit: 'spades', rank: 'A' }],
        [{ id: '10-spades-1', suit: 'spades', rank: '10' }],
        [{ id: 'K-spades-1', suit: 'spades', rank: 'K' }],
      ],
    };

    let s = state;
    for (let seat = 0; seat < 6; seat++) {
      s = fiftySixGame.applyAction(s, seat, { type: 'play_card', cardId: s.hands[seat][0].id }).state;
    }

    // Seat 0 played J♠ FIRST, so Seat 0 MUST win over Seat 2's identical J♠!
    expect(s.pendingTrickResolution?.winnerSeat).toBe(0);
    expect(s.pendingTrickResolution?.points).toBe(3 + 2 + 3 + 1 + 1 + 0); // 10 pts
  });

  it('completes 30 full simulated 6-bot rounds with 8 tricks and exact 56 points every round', () => {
    for (let run = 0; run < 30; run++) {
      let state = fiftySixGame.createMatch(SIX_PLAYERS, { targetScore: 6 });
      let steps = 0;

      while (state.phase !== 'round_over' && state.phase !== 'match_over') {
        steps += 1;
        expect(steps).toBeLessThan(300);

        if (fiftySixGame.hasPendingTransition?.(state)) {
          state = fiftySixGame.advanceTransition!(state);
          continue;
        }

        const seat = fiftySixGame.getActiveSeat(state);
        expect(seat).not.toBeNull();
        const move = fiftySixGame.computeBotAction(state, seat!);
        expect(move).not.toBeNull();
        const res = fiftySixGame.applyAction(state, seat!, move!);
        expect(res.ok).toBe(true);
        state = res.state;
      }

      expect(state.teamTricksWon[0] + state.teamTricksWon[1]).toBe(8);
      expect(state.teamCardPoints[0] + state.teamCardPoints[1]).toBe(56);
      expect(state.roundHistory).toHaveLength(1);
    }
  });
});
