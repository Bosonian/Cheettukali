import { AnyGameAction, AnyPlayerView } from './games/index.js';
import { ALL_LOCALE_WHISPERS } from './regions.js';

export const TABLE_EMOTES = ['☕', '🔥', '👏', '😂', '😮', '💪'] as const;

export const TABLE_WHISPERS = [
  'Saadhanam kayyilundo? 🃏',
  'Pavanayi shavamayi! 💀',
  'Savari Giri Giri! 😎',
  'Sense venam! 🧐',
  'Ithu njan ingu edukkua! 🏆',
  'Entha mwone! 😏',
  'Poli saadhanam! 🔥',
  'Chaya break ☕',
] as const;

export const ALLOWED_TABLE_REACTIONS = new Set<string>([
  ...TABLE_EMOTES,
  ...TABLE_WHISPERS,
  ...ALL_LOCALE_WHISPERS,
  '🃏',
  '👍',
  '😅',
]);

export interface RoomSeatSlot {
  seat: number;
  team: number;
  occupantType: 'empty' | 'human' | 'bot';
  playerId: string | null;
  name: string;
  connected: boolean;
  isHost: boolean;
}

export interface RoomSnapshot {
  roomCode: string;
  gameId: string;
  status: 'lobby' | 'playing';
  targetScore: number;
  hostPlayerId: string;
  seats: RoomSeatSlot[];
  createdAt: number;
}

export interface NetworkInfoResponse {
  port: number;
  lanUrls: string[];
  primaryUrl: string;
  qrSvg?: string;
}

// Client -> Server WebSocket messages
export type ClientMessage =
  | {
      type: 'create_room';
      playerName: string;
      gameId: string;
      targetScore?: number;
      clientToken: string;
    }
  | {
      type: 'join_room';
      roomCode: string;
      playerName: string;
      clientToken: string;
    }
  | {
      type: 'reconnect_room';
      roomCode: string;
      clientToken: string;
    }
  | {
      type: 'claim_seat';
      seat: number;
    }
  | {
      type: 'swap_seats';
      seatA: number;
      seatB: number;
    }
  | {
      type: 'shuffle_teams';
    }
  | {
      type: 'toggle_bot';
      seat: number;
    }
  | {
      type: 'update_settings';
      targetScore?: number;
      gameId?: string;
      seatCount?: number;
    }
  | {
      type: 'start_game';
    }
  | {
      type: 'return_to_lobby';
    }
  | {
      type: 'game_action';
      action: AnyGameAction;
    }
  | {
      type: 'send_emote';
      emote: string;
    }
  | {
      type: 'leave_room';
    }
  | {
      type: 'ping';
    };

// Server -> Client WebSocket messages
export type ServerMessage =
  | {
      type: 'joined';
      room: RoomSnapshot;
      playerId: string;
      seat: number;
      joinUrl: string;
      qrSvg?: string;
    }
  | {
      type: 'room_update';
      room: RoomSnapshot;
    }
  | {
      type: 'game_state';
      view: AnyPlayerView;
    }
  | {
      type: 'emote';
      seat: number;
      name: string;
      emote: string;
      timestamp: number;
    }
  | {
      type: 'error';
      message: string;
      code?: string;
    }
  | {
      type: 'left_room';
    }
  | {
      type: 'pong';
      ts: number;
    };
