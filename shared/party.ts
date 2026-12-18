import type { AnyGameState } from './games/index.js';
import type { RoomSeatSlot } from './protocol.js';
import type { SeatMeta } from './engine.js';
import { SUIT_SYMBOL, type Card } from './cards.js';
import { HOME, type LudoView } from './games/ludo.js';
import type { SnakesView } from './games/snakes.js';
import type { FourView } from './games/fourInRow.js';

export type PartyAction =
  | { type: 'pair_screen'; code: string; invite: boolean; remember?: boolean }
  | { type: 'pair_remembered'; link: string }
  | { type: 'stop_screens' }
  | { type: 'vote_game'; gameId: string | null };
export type PartyCommand =
  | PartyAction
  | { type: 'open_screen'; resume?: string; link?: string }
  | { type: 'remember_phone' }
  | { type: 'close_screen' }
  | { type: 'screen_visibility'; visible: boolean };
export interface PartyInfo {
  screens: number;
  displaying: boolean;
  votes: (string | null)[];
}
export type PartyEvent =
  | { type: 'screen_code'; code: string }
  | { type: 'screen_paired'; resume: string; offerSave?: boolean }
  | { type: 'screen_saved'; link: string }
  | { type: 'screen_end' }
  | { type: 'screen_view'; view: ScreenView }
  | { type: 'party_update'; roomCode: string; party: PartyInfo };

export interface ScreenRoom {
  roomCode: string;
  gameId: string;
  savedTable?: unknown;
  hostPlayerId: string | null;
  status: 'lobby' | 'playing';
  seats: RoomSeatSlot[];
  gameState: AnyGameState | null;
}

type PublicBoard = LudoView | SnakesView | FourView;
export interface ScreenView {
  gameId: string;
  phase: string;
  seats: SeatMeta[];
  votes: (string | null)[];
  joinCode?: string;
  turn?: number;
  result?: string;
  details: string[];
  labels: string[];
  cards: { label: string; rank: string; suit: string }[];
  board?: PublicBoard;
}

// The TV has no seat. Build a fresh allowlist, never forward a room, engine or phone snapshot.
export function screenView(room: ScreenRoom, info: PartyInfo, invite: boolean): ScreenView {
  const seats = room.seats.map(({ seat, name, team, occupantType, connected }) => ({
    seat,
    team,
    isBot: occupantType === 'bot',
    connected,
    name: occupantType === 'empty' ? '' : name,
  }));
  const v: ScreenView = {
    gameId: room.gameId,
    phase: 'lobby',
    seats,
    votes: info.votes,
    details: [],
    labels: [],
    cards: [],
  };
  const s = room.gameState;
  if (room.status === 'lobby' || !s) {
    if (invite && !room.savedTable && room.status === 'lobby' && seats.some((p) => !p.name))
      v.joinCode = room.roomCode;
    return v;
  }
  v.phase = s.phase;
  const { gameId, phase, currentSeat, roundNumber } = s;
  if (phase !== 'match_over' && phase !== 'round_over' && phase !== 'challenge' && phase !== 'reveal')
    v.turn = currentSeat;
  if ('winnerSeat' in s && s.winnerSeat !== null) v.result = seats[s.winnerSeat].name + ' wins!';
  if ('winnerTeam' in s && s.winnerTeam !== null)
    v.result = 'Team ' + (s.winnerTeam === 0 ? 'A' : 'B') + ' wins!';
  const common = { currentSeat, seats, roundNumber, viewerSeat: -1 };
  if (s.gameId === 'snakes') {
    const { winnerSeat, squares, climbs, slides, rolls, last } = s;
    v.board = {
      ...common,
      gameId: s.gameId,
      phase: s.phase,
      winnerSeat,
      squares,
      climbs,
      slides,
      rolls,
      last,
    };
    v.labels = squares.map((n) => (n ? 'Square ' + n : 'Start'));
    if (last) v.details.push(seats[last.seat].name + ' rolled ' + last.die);
  } else if (s.gameId === 'four-in-a-row') {
    const { winnerSeat, grid, starter, winningLine, lastCell, moves, difficulty } = s;
    v.board = {
      ...common,
      gameId: s.gameId,
      phase: s.phase,
      winnerSeat,
      grid,
      starter,
      winningLine,
      lastCell,
      moves,
      difficulty,
    };
    v.details.push(moves + ' moves');
    if (phase === 'match_over' && winnerSeat === null) v.result = 'Draw';
  } else if ('positions' in s) {
    const { winnerSeat, positions, rules, difficulty, die, lastRoll, sixes, rolls, captures, lastMove } = s;
    v.board = {
      ...common,
      gameId: s.gameId,
      phase: s.phase,
      winnerSeat,
      positions,
      rules,
      difficulty,
      die,
      lastRoll,
      sixes,
      rolls,
      captures,
      lastMove,
      legal: [],
      statusMessage: '',
    };
    v.labels = positions.map((tokens) => tokens.filter((t) => t === HOME).length + ' home');
    if (lastRoll) v.details.push('Last roll · ' + lastRoll);
  } else {
    v.labels = s.hands.map((hand) => hand.length + ' cards');
    const card = (c: Card & { isPrintedJoker?: boolean }, label: string) =>
      c.isPrintedJoker ? { label, rank: '★', suit: 'J' } : { label, rank: c.rank, suit: SUIT_SYMBOL[c.suit] };
    if ('currentTrick' in s) {
      if (phase === 'playing') v.details.push('Trick ' + s.trickNumber);
      if ('pendingTrickResolution' in s && s.pendingTrickResolution) {
        v.turn = undefined;
        v.result = seats[s.pendingTrickResolution.winnerSeat].name + ' takes the trick';
      }
      if (s.gameId === 'donkey' && s.pendingResolution) {
        const { outcome, affectedSeat, cardsPickedUp } = s.pendingResolution;
        v.turn = undefined;
        v.result =
          outcome === 'vettu'
            ? 'Vettu! ' + seats[affectedSeat].name + ' picks up ' + cardsPickedUp + ' cards'
            : 'Clean trick · Cards discarded';
      }
      v.cards = s.currentTrick.map((play) => card(play.card, seats[play.seat].name));
    }
    if ('trumpRevealed' in s) {
      v.details.push('Match · A ' + s.matchScores[0] + ' – ' + s.matchScores[1] + ' B');
      if (phase === 'playing' || phase === 'round_over')
        v.details.push('Points · A ' + s.teamCardPoints[0] + ' – ' + s.teamCardPoints[1] + ' B');
      if (s.highestBid !== null) v.details.push('Bid ' + s.highestBid);
      if (s.trumpRevealed && s.trumpSuit) v.details.push('Trump ' + SUIT_SYMBOL[s.trumpSuit]);
      v.labels = seats.map((p) => 'Team ' + (p.team === 0 ? 'A' : 'B') + ' · ' + v.labels[p.seat]);
    } else if (gameId === 'callbreak') {
      v.labels = s.totalScores.map((points, i) => points + ' pts · ' + s.tricksWon[i] + ' tricks');
    } else if (gameId === 'rummy') {
      const open = s.discardPile.at(-1);
      if (open) v.cards.push(card(open, 'Open pile'));
      v.cards.push(card(s.wildJokerCard, s.wildJokerCard.isPrintedJoker ? 'Wild joker · A' : 'Wild joker'));
      v.labels = s.seats.map((p) => p.totalPoints + ' pts' + (p.dropped ? ' · Dropped' : ''));
    } else if (gameId === 'bluff') {
      v.details.push(s.pile.length + ' on the pile');
      if (s.rank) v.details.push('Claim · ' + s.count + ' × ' + s.rank);
      v.cards = s.exposed.map((c) => card(c, 'Revealed'));
    } else if (gameId === 'donkey' && s.lastRoundSummary && phase === 'round_over') {
      v.result = seats[s.lastRoundSummary.donkeySeat].name + ' is the Donkey';
    }
  }
  return v;
}
