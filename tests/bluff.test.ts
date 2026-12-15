import { it, expect } from 'vitest';
import { bluffGame as game, bluffBot, settleBluff } from '../shared/games/bluff.js';
import { createDeck } from '../shared/cards.js';
export const seats = (n: number) =>
  Array.from({ length: n }, (_, seat) => ({
    seat,
    name: String(seat),
    isBot: false,
    connected: true,
    team: seat,
  }));
it('redacts hands, resolves competing calls and protects final claims', () => {
  for (const truth of [false, true]) {
    const s = game.createMatch(seats(3));
    const deck = createDeck();
    s.hands = [[deck[0]], deck.slice(1, 25), deck.slice(25)];
    const a = game.applyAction(s, 0, { type: 'declare', rank: truth ? 'A' : '2', ids: [deck[0].id] }).state;
    const view = game.getPlayerView(a, 1);
    expect(JSON.stringify(view)).not.toContain(deck[0].id);
    expect(view).not.toHaveProperty('hands');
    expect(settleBluff(a).winnerSeat).toBe(0);
    const b = game.applyAction(a, 2, { type: 'challenge' }).state;
    expect(game.applyAction(b, 1, { type: 'challenge' }).ok).toBe(false);
    expect(settleBluff(b).winnerSeat).toBe(truth ? 0 : null);
    expect(b.hands[0].length).toBe(truth ? 0 : 1);
  }
});
it('conserves all cards in seeded games at every difficulty', () => {
  let seed = 5;
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const difficulty of ['easy', 'normal', 'hard'] as const)
    for (let n = 3; n <= 6; n++) {
      let s = game.createMatch(
        seats(n).map((p) => ({ ...p, isBot: true })),
        { rng, difficulty },
      );
      for (let i = 0; i < 5000 && s.phase !== 'match_over'; i++) {
        if (game.hasPendingTransition!(s)) s = settleBluff(s, rng);
        else {
          const r = game.applyAction(s, s.currentSeat, bluffBot(game.getPlayerView(s, s.currentSeat), rng));
          if (!r.ok) throw Error('illegal play');
          s = r.state;
        }
        const ids = [...s.pile, ...s.discard, ...s.hands.flat()].map((c) => c.id);
        if (ids.length !== 52 || new Set(ids).size !== 52) throw Error('bad deck');
      }
      expect(s.phase).toBe('match_over');
    }
}, 15000);
