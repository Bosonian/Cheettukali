import { describe, expect, it } from 'vitest';
import { makeCard } from '../shared/cards.js';
import { SeatMeta } from '../shared/engine.js';
import { donkeyGame, DonkeyState, getLegalDonkeyCards } from '../shared/games/donkey.js';

function makePlayers(count: number): SeatMeta[] {
  return Array.from({ length: count }, (_, seat) => ({
    seat,
    name: `Cousin ${seat + 1}`,
    isBot: true,
    connected: true,
    team: seat,
  }));
}

describe('Kazhutha (Donkey) Card Game Engine', () => {
  it('deals all 52 cards and forces the A♠ holder to lead Trick 1 with A♠', () => {
    const state = donkeyGame.createMatch(makePlayers(4), { rng: () => 0.37 });
    const totalCards = state.hands.reduce((sum, h) => sum + h.length, 0);
    expect(totalCards).toBe(52);

    const starter = state.currentSeat;
    expect(state.hands[starter].some((c) => c.id === 'A-spades')).toBe(true);
    const legal = getLegalDonkeyCards(state, starter).map((c) => c.id);
    expect(legal).toEqual(['A-spades']);
  });

  it('triggers VETTU immediately when a player plays off-suit and makes highest led-suit player pick up the pile', () => {
    const base = donkeyGame.createMatch(makePlayers(4));
    const state: DonkeyState = {
      ...base,
      isFirstTrick: false,
      currentSeat: 0,
      ledSuit: null,
      currentTrick: [],
      hands: [
        [makeCard('hearts', '10'), makeCard('clubs', '5')],
        [makeCard('hearts', 'K'), makeCard('diamonds', '2')],
        [makeCard('spades', 'A'), makeCard('clubs', '9')], // Void in hearts -> Vettu!
        [makeCard('hearts', '4'), makeCard('clubs', '7')],
      ],
    };

    // Seat 0 leads 10♥, Seat 1 follows K♥ (highest so far), Seat 2 cuts with A♠ (VETTU!)
    let s = donkeyGame.applyAction(state, 0, { type: 'play_card', cardId: '10-hearts' }).state;
    s = donkeyGame.applyAction(s, 1, { type: 'play_card', cardId: 'K-hearts' }).state;
    s = donkeyGame.applyAction(s, 2, { type: 'play_card', cardId: 'A-spades' }).state;

    expect(s.pendingResolution?.outcome).toBe('vettu');
    expect(s.pendingResolution?.affectedSeat).toBe(1); // Seat 1 had K♥ > 10♥
    expect(s.pendingResolution?.cardsPickedUp).toBe(3);

    const after = donkeyGame.advanceTransition!(s);
    // Seat 1 had 1 remaining card (2♦) + 3 picked up = 4 cards, and leads next
    expect(after.hands[1]).toHaveLength(4);
    expect(after.currentSeat).toBe(1);
    // Seat 3 never played in that trick so still has 2 cards
    expect(after.hands[3]).toHaveLength(2);
  });

  it('completes full simulated bot rounds cleanly across 3, 4, 5, and 6 players', () => {
    for (const playerCount of [3, 4, 5, 6]) {
      for (let run = 0; run < 6; run++) {
        let state = donkeyGame.createMatch(makePlayers(playerCount));
        let steps = 0;

        while (state.phase !== 'round_over') {
          steps += 1;
          expect(steps).toBeLessThan(600);

          if (donkeyGame.hasPendingTransition?.(state)) {
            state = donkeyGame.advanceTransition!(state);
            continue;
          }

          const seat = donkeyGame.getActiveSeat(state);
          expect(seat).not.toBeNull();
          const move = donkeyGame.computeBotAction(state, seat!);
          expect(move).not.toBeNull();
          const res = donkeyGame.applyAction(state, seat!, move!);
          expect(res.ok).toBe(true);
          state = res.state;
        }

        expect(state.lastRoundSummary).not.toBeNull();
        expect(state.donkeyCounts[state.lastRoundSummary!.donkeySeat]).toBe(1);
      }
    }
  });
});
