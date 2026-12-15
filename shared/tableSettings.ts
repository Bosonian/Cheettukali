import { getMeta } from './games/catalog.js';
import { validRules, type LudoRules } from './ludoRules.js';
import type { Difficulty } from './engine.js';
import type { RoomSeatSlot } from './protocol.js';

export interface GameSettings {
  difficulty?: Difficulty;
  rules?: LudoRules;
}
export type TableChange = GameSettings & { gameId?: string; seatCount?: number; targetScore?: number };
export function applyOptions(room: GameSettings, change: TableChange) {
  if (change.difficulty && ['easy', 'normal', 'hard'].includes(change.difficulty))
    room.difficulty = change.difficulty;
  if (validRules(change.rules)) room.rules = change.rules;
}

export function switchSeats(gameId: string, slots: RoomSeatSlot[]) {
  const meta = getMeta(gameId);
  if (!meta?.playable) return null;
  const humans = slots.filter((s) => s.occupantType === 'human');
  if (humans.length > meta.maxPlayers) return null;
  const n = meta.exactPlayers ?? Math.max(meta.minPlayers, Math.min(slots.length, meta.maxPlayers));
  return Array.from({ length: n }, (_, seat): RoomSeatSlot => {
    const team = meta.teamBased ? seat % 2 : seat;
    return humans[seat]
      ? { ...humans[seat], team, seat }
      : {
          seat,
          team,
          occupantType: 'empty',
          playerId: null,
          name: 'Seat ' + (seat + 1),
          connected: false,
          isHost: false,
        };
  });
}
