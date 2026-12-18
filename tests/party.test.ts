import { describe, expect, it } from 'vitest';
import { GAME_REGISTRY } from '../shared/games/index.js';
import { makeCard } from '../shared/cards.js';
import { screenView, type ScreenRoom } from '../shared/party.js';

function table(gameId: string): ScreenRoom {
  const game = GAME_REGISTRY[gameId];
  const players = Array.from({ length: game.meta.maxPlayers }, (_, seat) => ({
    seat,
    team: seat % 2,
    name: 'Seat ' + seat,
    isBot: false,
    connected: true,
  }));
  return {
    roomCode: 'PRIVATE',
    gameId,
    status: 'playing',
    hostPlayerId: 'ID-0',
    seats: players.map((p) => ({
      ...p,
      occupantType: 'human',
      isHost: p.seat === 0,
      playerId: 'ID-' + p.seat,
    })),
    gameState: game.createMatch(players),
  };
}
const view = (room: ScreenRoom) => screenView(room, { screens: 1, displaying: true, votes: [] }, true);
describe('Public table projection', () => {
  it.each(Object.keys(GAME_REGISTRY))('keeps private fields off the %s display', (id) => {
    const room = table(id);
    Object.assign(room.gameState!, { statusMessage: 'PRIVATE', session: 'PRIVATE' });
    const v = view(room);
    expect(v.phase).toBe(room.gameState!.phase);
    expect(v.seats).toHaveLength(room.seats.length);
    expect(JSON.stringify(v)).not.toMatch(
      /PRIVATE|ID-|"hands?"|"players"|"myHand"|"clientToken"|"stock"|"hiddenTrumpCard"|"playerId"/,
    );
    if (v.board) expect(v.board.viewerSeat).toBe(-1);
    else expect(v.cards.length).toBe(id === 'rummy' ? 2 : 0);
  });
  it.each(['twenty-eight', 'twenty-nine', 'fifty-six'])(
    'shows %s face-up cards and only reveals the trump suit on activation',
    (id) => {
      const room = table(id);
      Object.assign(room.gameState!, {
        trumpSuit: 'clubs',
        hiddenTrumpCard: makeCard('clubs', 'Q'),
        trumpRevealed: false,
        currentTrick: [{ seat: 0, card: makeCard('hearts', 'J') }],
        phase: 'playing',
      });
      expect(view(room).cards).toEqual([{ rank: 'J', suit: '♥', label: 'Seat 0' }]);
      expect(JSON.stringify(view(room))).not.toMatch(/clubs|♣|"Q"/);
      Object.assign(room.gameState!, { trumpRevealed: true });
      expect(view(room).details).toContain('Trump ♣');
      expect(view(room).cards).toHaveLength(1);
    },
  );
  it.each([
    ['clean', 'Clean trick · Cards discarded'],
    ['vettu', 'Vettu! Seat 0 picks up 2 cards'],
  ])('pauses the TV turn prompt while a %s Donkey trick resolves', (outcome, result) => {
    const room = table('donkey');
    const game = GAME_REGISTRY.donkey;
    const ranks = ['A', 'K', 'Q', 'J', '10', '9'] as const;
    const hands = ranks.map((rank, i) => [
      makeCard(outcome === 'vettu' && i !== 0 ? 'clubs' : 'spades', rank),
      makeCard('hearts', rank),
    ]);
    Object.assign(room.gameState!, { currentSeat: 0, hands });
    for (let i = 0; i < hands.length; i++) {
      const seat = game.getActiveSeat(room.gameState);
      if (seat === null) break;
      const move = game.applyAction(room.gameState, seat, { type: 'play_card', cardId: hands[seat][0].id });
      expect(move.ok).toBe(true);
      room.gameState = move.state;
    }
    const paused = view(room);
    expect(paused.turn).toBeUndefined();
    expect(paused.result).toBe(result);
    expect(paused.cards).toHaveLength(outcome === 'vettu' ? 2 : 6);
    room.gameState = game.advanceTransition!(room.gameState);
    expect(view(room).turn).toBe(0);
    expect(view(room).result).toBeUndefined();
  });

  it('only exposes the challenged Bluff cards', () => {
    const room = table('bluff');
    const card = makeCard('clubs', 'Q');
    Object.assign(room.gameState!, { pile: [card], rank: 'A', count: 1 });
    expect(view(room).cards).toEqual([]);
    expect(view(room).details).toContain('Claim · 1 × A');
    Object.assign(room.gameState!, { exposed: [card] });
    expect(view(room).cards).toEqual([{ rank: 'Q', suit: '♣', label: 'Revealed' }]);
  });
  it('shows only the current open card and public joker in Rummy', () => {
    const room = table('rummy');
    Object.assign(room.gameState!, {
      discardPile: [makeCard('spades', 'J'), makeCard('diamonds', '7')],
      wildJokerCard: { ...makeCard('clubs', '2'), isPrintedJoker: true },
    });
    expect(view(room).cards).toEqual([
      { rank: '7', suit: '♦', label: 'Open pile' },
      { rank: '★', suit: 'J', label: 'Wild joker · A' },
    ]);
  });
});
