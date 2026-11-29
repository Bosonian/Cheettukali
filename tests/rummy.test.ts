import { describe, expect, it } from 'vitest';
import { SeatMeta } from '../shared/engine.js';
import {
  RUMMY_FIRST_DROP_POINTS,
  RUMMY_MAX_PENALTY,
  RummyCard,
  evaluateRummyHand,
  findWinningDiscardIds,
  rummyGame,
} from '../shared/games/rummy.js';

function mk(id: string, rank: RummyCard['rank'], suit: RummyCard['suit'], isPrintedJoker = false): RummyCard {
  return { id, rank, suit, isPrintedJoker };
}

function makePlayers(count = 4): SeatMeta[] {
  return Array.from({ length: count }, (_, seat) => ({
    seat,
    name: `Bot ${seat + 1}`,
    isBot: true,
    connected: true,
    team: seat,
  }));
}

describe('13-Card Indian Rummy engine', () => {
  it('validates Pure Sequence + Impure Sequence + Sets as a 0-point valid Show', () => {
    const hand: RummyCard[] = [
      // Pure Sequence: Q♥-K♥-A♥ (high Ace!)
      mk('1', 'Q', 'hearts'),
      mk('2', 'K', 'hearts'),
      mk('3', 'A', 'hearts'),
      // Impure Sequence: 5♠-6♠ + Wild Joker (7♣ where wildJokerRank='7')
      mk('4', '5', 'spades'),
      mk('5', '6', 'spades'),
      mk('6', '7', 'clubs'),
      // Set of 9s (3 distinct suits)
      mk('7', '9', 'spades'),
      mk('8', '9', 'hearts'),
      mk('9', '9', 'diamonds'),
      // 4-card Set of 4s (3 suits + Printed Joker)
      mk('10', '4', 'spades'),
      mk('11', '4', 'hearts'),
      mk('12', '4', 'clubs'),
      mk('13', 'A', 'spades', true),
    ];

    const ev = evaluateRummyHand(hand, '7');
    expect(ev.validShow).toBe(true);
    expect(ev.hasPureSequence).toBe(true);
    expect(ev.sequenceCount).toBeGreaterThanOrEqual(2);
    expect(ev.points).toBe(0);
    expect(ev.deadwood).toHaveLength(0);
  });

  it('rejects a hand with 0 Pure Sequences and caps penalty at 80 points', () => {
    const hand: RummyCard[] = [
      // Impure only (uses printed joker)
      mk('1', 'K', 'spades'),
      mk('2', 'Q', 'spades'),
      mk('3', 'A', 'spades', true),
      // High-value scattered non-consecutive cards (zero pure sequences!)
      mk('4', 'A', 'hearts'),
      mk('5', 'Q', 'hearts'),
      mk('6', '10', 'hearts'),
      mk('7', '8', 'hearts'),
      mk('8', '6', 'hearts'),
      mk('9', 'K', 'diamonds'),
      mk('10', 'J', 'diamonds'),
      mk('11', '9', 'diamonds'),
      mk('12', '7', 'diamonds'),
      mk('13', '5', 'diamonds'),
    ];
    const ev = evaluateRummyHand(hand, '2');
    expect(ev.validShow).toBe(false);
    expect(ev.hasPureSequence).toBe(false);
    expect(ev.points).toBe(RUMMY_MAX_PENALTY);
  });

  it('detects winning discard from a 14-card hand and allows First-Turn Drop (20 pts)', () => {
    const hand14: RummyCard[] = [
      // Pure Seq: A♠-2♠-3♠
      mk('1', 'A', 'spades'),
      mk('2', '2', 'spades'),
      mk('3', '3', 'spades'),
      // Pure Seq 2: 4♦-5♦-6♦-7♦
      mk('4', '4', 'diamonds'),
      mk('5', '5', 'diamonds'),
      mk('6', '6', 'diamonds'),
      mk('7', '7', 'diamonds'),
      // Set of Js
      mk('8', 'J', 'spades'),
      mk('9', 'J', 'hearts'),
      mk('10', 'J', 'clubs'),
      // Set of 8s
      mk('11', '8', 'spades'),
      mk('12', '8', 'hearts'),
      mk('13', '8', 'diamonds'),
      // Deadwood card to discard for Show!
      mk('14', 'K', 'clubs'),
    ];

    const winners = findWinningDiscardIds(hand14, '9');
    expect(winners).toContain('14');

    const match = rummyGame.createMatch(makePlayers(3));
    const starter = match.currentSeat;
    const dropped = rummyGame.applyAction(match, starter, { type: 'drop' });
    expect(dropped.ok).toBe(true);
    expect(dropped.state.seats[starter].dropped).toBe(true);
    expect(dropped.state.seats[starter].totalPoints).toBe(RUMMY_FIRST_DROP_POINTS);
  });

  it('simulates 8 full 4-player bot Rummy rounds cleanly to completion', () => {
    let state = rummyGame.createMatch(makePlayers(4));
    for (let round = 1; round <= 8; round++) {
      let guard = 0;
      while (state.phase !== 'round_over' && guard < 450) {
        const seat = rummyGame.getActiveSeat(state);
        expect(seat).not.toBeNull();
        const act = rummyGame.computeBotAction(state, seat!);
        expect(act).not.toBeNull();
        const res = rummyGame.applyAction(state, seat!, act!);
        expect(res.ok).toBe(true);
        state = res.state;
        guard++;
      }
      expect(state.phase).toBe('round_over');
      expect(state.winnerSeat).not.toBeNull();
      expect(state.roundBreakdown).toHaveLength(4);
      const next = rummyGame.applyAction(state, 0, { type: 'next_round' });
      expect(next.ok).toBe(true);
      state = next.state;
    }
  });
});
