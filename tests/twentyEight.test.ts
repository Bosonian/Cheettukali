import { describe, expect, it } from 'vitest';
import { createDeck, makeCard, TWENTY_EIGHT_RANKS } from '../shared/cards.js';
import { SeatMeta } from '../shared/engine.js';
import {
  getCardPoints,
  getLegalCardsForSeat,
  twentyEightGame,
  TwentyEightState,
} from '../shared/games/twentyEight.js';

const PLAYERS: SeatMeta[] = [
  { seat: 0, name: 'South', isBot: false, connected: true, team: 0 },
  { seat: 1, name: 'East', isBot: false, connected: true, team: 1 },
  { seat: 2, name: 'North', isBot: false, connected: true, team: 0 },
  { seat: 3, name: 'West', isBot: false, connected: true, team: 1 },
];

describe('28 (Twenty-Eight) Card Game Engine', () => {
  it('uses a 32-card deck summing to exactly 28 points', () => {
    const deck = createDeck(TWENTY_EIGHT_RANKS);
    expect(deck).toHaveLength(32);
    const totalPoints = deck.reduce((sum, c) => sum + getCardPoints(c), 0);
    expect(totalPoints).toBe(28);
  });

  it('deals 4 cards initially, runs bidding, hides trump, and redacts hidden info from non-bidders', () => {
    let state = twentyEightGame.createMatch(PLAYERS, { rng: () => 0.42 });
    expect(state.phase).toBe('bidding');
    expect(state.currentSeat).toBe(1); // Dealer is 0 -> Seat 1 bids first
    for (let s = 0; s < 4; s++) {
      expect(state.hands[s]).toHaveLength(4);
    }

    // Seat 1 bids 14, Seat 2 bids 16, Seats 3, 0, 1 pass
    state = twentyEightGame.applyAction(state, 1, { type: 'bid', amount: 14 }).state;
    state = twentyEightGame.applyAction(state, 2, { type: 'bid', amount: 16 }).state;
    state = twentyEightGame.applyAction(state, 3, { type: 'pass' }).state;
    state = twentyEightGame.applyAction(state, 0, { type: 'pass' }).state;
    state = twentyEightGame.applyAction(state, 1, { type: 'pass' }).state;

    expect(state.phase).toBe('select_trump');
    expect(state.bidderSeat).toBe(2);
    expect(state.highestBid).toBe(16);

    // Seat 2 picks first card as hidden trump
    const chosenCard = state.hands[2][0];
    state = twentyEightGame.applyAction(state, 2, { type: 'select_trump', cardId: chosenCard.id }).state;

    expect(state.phase).toBe('playing');
    expect(state.trumpRevealed).toBe(false);
    expect(state.hands[2]).toHaveLength(7); // 7 in hand + 1 hidden trump
    expect(state.hands[0]).toHaveLength(8);
    expect(state.hands[1]).toHaveLength(8);
    expect(state.hands[3]).toHaveLength(8);

    // Privacy check: bidder sees hidden trump, opponents & partner do NOT
    const bidderView = twentyEightGame.getPlayerView(state, 2);
    const partnerView = twentyEightGame.getPlayerView(state, 0);
    const opponentView = twentyEightGame.getPlayerView(state, 1);

    expect(bidderView.trumpSuit).toBe(chosenCard.suit);
    expect(bidderView.myHiddenTrumpCard?.id).toBe(chosenCard.id);
    expect(partnerView.trumpSuit).toBeNull();
    expect(partnerView.myHiddenTrumpCard).toBeNull();
    expect(opponentView.trumpSuit).toBeNull();
    expect(opponentView.myHiddenTrumpCard).toBeNull();
  });

  it('redeals automatically if all 4 players pass during bidding', () => {
    let state = twentyEightGame.createMatch(PLAYERS);
    const initialDealer = state.dealerSeat;
    state = twentyEightGame.applyAction(state, 1, { type: 'pass' }).state;
    state = twentyEightGame.applyAction(state, 2, { type: 'pass' }).state;
    state = twentyEightGame.applyAction(state, 3, { type: 'pass' }).state;
    state = twentyEightGame.applyAction(state, 0, { type: 'pass' }).state;

    expect(state.phase).toBe('bidding');
    expect(state.redealCount).toBe(1);
    expect(state.dealerSeat).toBe((initialDealer + 1) % 4);
    expect(state.passedSeats).toHaveLength(0);
  });

  it('enforces hidden trump reveal timing and mandatory trump play', () => {
    const base = twentyEightGame.createMatch(PLAYERS);
    // Construct deterministic playing state: Seat 0 is bidder with hidden trump Hearts (7♥)
    const state: TwentyEightState = {
      ...base,
      phase: 'playing',
      bidderSeat: 0,
      highestBid: 16,
      trumpSuit: 'hearts',
      hiddenTrumpCard: makeCard('hearts', '7'),
      revealedTrumpCard: null,
      trumpRevealed: false,
      currentSeat: 1,
      trickNumber: 1,
      currentTrick: [],
      hands: [
        [makeCard('spades', '8'), makeCard('clubs', '7')], // Seat 0 (bidder)
        [makeCard('spades', 'J'), makeCard('clubs', '8')], // Seat 1 leads J♠
        [makeCard('hearts', 'J'), makeCard('diamonds', '7')], // Seat 2 is void in spades, holds J♥!
        [makeCard('hearts', '9'), makeCard('diamonds', '8')], // Seat 3 is void in spades, holds 9♥!
      ],
    };

    // Seat 1 leads J♠
    let s = twentyEightGame.applyAction(state, 1, { type: 'play_card', cardId: 'J-spades' }).state;

    // Seat 2 is void in spades and discards J♥ WITHOUT revealing trump -> does NOT count as trump!
    s = twentyEightGame.applyAction(s, 2, { type: 'play_card', cardId: 'J-hearts' }).state;
    expect(s.trumpRevealed).toBe(false);
    expect(s.currentTrick[1].playedAsTrump).toBe(false);

    // Seat 3 is void in spades and REVEALS trump -> 7♥ returns to Seat 0, Seat 3 MUST play trump (9♥)
    s = twentyEightGame.applyAction(s, 3, { type: 'reveal_trump' }).state;
    expect(s.trumpRevealed).toBe(true);
    expect(s.hands[0].some((c) => c.id === '7-hearts')).toBe(true);

    const legalForSeat3 = getLegalCardsForSeat(s, 3).map((c) => c.id);
    expect(legalForSeat3).toEqual(['9-hearts']);

    // Seat 3 plays 9♥ (counts as trump!), Seat 0 follows suit with 8♠
    s = twentyEightGame.applyAction(s, 3, { type: 'play_card', cardId: '9-hearts' }).state;
    s = twentyEightGame.applyAction(s, 0, { type: 'play_card', cardId: '8-spades' }).state;

    // Seat 3's 9♥ beats Seat 2's pre-reveal J♥ and Seat 1's J♠!
    expect(s.pendingTrickResolution?.winnerSeat).toBe(3);
    expect(s.pendingTrickResolution?.points).toBe(3 + 3 + 2 + 0); // J♠ + J♥ + 9♥ + 8♠ = 8 pts
    // Seat 3 (Team 1) cut Seat 2's (Team 0) Jack with trump -> jack_cut highlight!
    expect(s.pendingTrickResolution?.highlight).toBe('jack_cut');
  });

  it.each([
    { lead: 'J', last: '9', reveal: 'during play', winner: 0, points: [5, 0] },
    { lead: '9', last: 'J', reveal: 'during play', winner: 3, points: [0, 5] },
    { lead: 'J', last: '9', reveal: 'never', winner: 0, points: [5, 0] },
    { lead: 'J', last: '9', reveal: 'before play', winner: 0, points: [5, 0] },
  ] as const)('resolves $lead♣, 7♦, Q♣, $last♣ with clubs revealed $reveal', ({ lead, last, reveal, winner, points }) => {
    const ledCard = makeCard('clubs', lead);
    const discard = makeCard('diamonds', '7');
    const queen = makeCard('clubs', 'Q');
    const lastCard = makeCard('clubs', last);
    let state: TwentyEightState = {
      ...twentyEightGame.createMatch(PLAYERS),
      phase: 'playing',
      bidderSeat: 2,
      highestBid: 16,
      currentSeat: 0,
      trumpSuit: 'clubs',
      trumpRevealed: reveal === 'before play',
      hiddenTrumpCard: reveal === 'during play' ? queen : reveal === 'never' ? makeCard('clubs', '8') : null,
      revealedTrumpCard: reveal === 'before play' ? queen : null,
      hands: [
        [ledCard, makeCard('spades', '7')],
        [discard, makeCard('diamonds', '8')],
        reveal === 'during play' ? [makeCard('clubs', 'K')] : [queen, makeCard('clubs', 'K')],
        [lastCard, makeCard('hearts', '7')],
      ],
    };

    const cards = [ledCard, discard, queen, lastCard];
    for (const [seat, card] of cards.entries()) {
      if (seat === 1 && reveal === 'during play') {
        const result = twentyEightGame.applyAction(state, seat, { type: 'reveal_trump' });
        expect(result.ok).toBe(true);
        state = result.state;
      }
      const result = twentyEightGame.applyAction(state, seat, { type: 'play_card', cardId: card.id });
      expect(result.ok).toBe(true);
      state = result.state;
    }

    expect(state.currentTrick.map((play) => play.card.id)).toEqual(cards.map((card) => card.id));
    expect(state.currentTrick[0].playedAsTrump).toBe(reveal === 'before play');
    expect(state.trumpRevealed).toBe(reveal !== 'never');
    expect(twentyEightGame.getPlayerView(state, 1).pendingTrickResolution).toMatchObject({
      winnerSeat: winner,
      points: 5,
    });

    const next = twentyEightGame.advanceTransition!(state);
    expect(next.teamCardPoints).toEqual(points);
    expect(next.currentSeat).toBe(winner);
    expect(next.trickNumber).toBe(2);
  });

  it('completes 50 full simulated bot rounds cleanly with 28 total card points every round', () => {
    for (let run = 0; run < 50; run++) {
      let state = twentyEightGame.createMatch(
        PLAYERS.map((p) => ({ ...p, isBot: true })),
        { targetScore: 6 }
      );

      let safetySteps = 0;
      while (state.phase !== 'round_over' && state.phase !== 'match_over') {
        safetySteps += 1;
        expect(safetySteps).toBeLessThan(200);

        if (twentyEightGame.hasPendingTransition?.(state)) {
          state = twentyEightGame.advanceTransition!(state);
          continue;
        }

        const seat = twentyEightGame.getActiveSeat(state);
        expect(seat).not.toBeNull();
        const move = twentyEightGame.computeBotAction(state, seat!);
        expect(move).not.toBeNull();
        const res = twentyEightGame.applyAction(state, seat!, move!);
        expect(res.ok).toBe(true);
        state = res.state;
      }

      // Every completed round must account for all 8 tricks and all 28 points!
      expect(state.teamTricksWon[0] + state.teamTricksWon[1]).toBe(8);
      expect(state.teamCardPoints[0] + state.teamCardPoints[1]).toBe(28);
      expect(state.lastRoundSummary).not.toBeNull();
      expect(state.roundHistory).toHaveLength(1);
    }
  });
});
