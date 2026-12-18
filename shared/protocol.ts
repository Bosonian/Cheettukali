import type { PartyInfo, PartyEvent, PartyCommand } from './party.js';
import type {VoiceCommand,VoiceEvent} from './voice.js';
import type {GameSettings} from './tableSettings.js';
import { AnyGameAction, AnyPlayerView } from './games/index.js';
export {reactionIds as ALLOWED_TABLE_REACTIONS} from './reactions.js';

export interface RoomSeatSlot {
  seat: number;
  team: number;
  occupantType: 'empty' | 'human' | 'bot';
  playerId: string | null;
  name: string;
  connected: boolean;
  isHost: boolean;
}

export interface RoomSnapshot extends GameSettings {
  party?: PartyInfo;
  voiceAvailable?: boolean;
  voiceCount?: number;
  roomCode: string;
  gameId: string;
  status: 'lobby' | 'playing';
  targetScore: number;
  hostPlayerId: string | null;
  seats: RoomSeatSlot[];
  createdAt: number;
  savedTable?: SavedTableLobby;
}

export interface SavedTableSettings {
  name: string;
  gameId: string;
  seatCount: number;
  targetScore: number;
}

export interface SavedLineup {
  id: string;
  name: string;
  hostSeat: number;
  seatLabels: string[];
}

export interface SavedTableLobby {
  id: string;
  name: string;
  hostSeat: number;
  hostPresent: boolean;
  seatLabels: string[];
}

export interface SavedTablePreview extends SavedTableSettings {
  status: RoomSnapshot['status'];
  seats: { seat: number; team: number; label: string; available: boolean }[];
  returningSeat: number | null;
}

export type SavedTableChange =
  | { kind: 'save_lineup'; name: string; seatLabels: string[]; lineupId?: string }
  | { kind: 'apply_lineup'; lineupId: string | null }
  | { kind: 'delete_lineup'; lineupId: string }
  | { kind: 'rotate_link' }
  | { kind: 'remove_guest'; playerId:string }
  | { kind: 'delete_table' };

export interface NetworkInfoResponse {
  port: number;
  lanUrls: string[];
  primaryUrl: string;
  qrSvg?: string;
  savedTables?: boolean;
}

// Client -> Server WebSocket messages
export type ClientMessage =
  | PartyCommand
  | VoiceCommand
  | { type: 'create_saved_table'; settings: SavedTableSettings; playerName: string; clientToken: string }
  | { type: 'preview_saved_table'; invite: string; clientToken: string }
  | { type: 'enter_saved_table'; access: 'host' | 'guest'; key: string; playerName: string; clientToken: string; seat?: number }
  | { type: 'manage_saved_table'; change: SavedTableChange }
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
      difficulty?:GameSettings['difficulty']; rules?:GameSettings['rules'];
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
      revision?: number;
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
  | PartyEvent
  | VoiceEvent
  | { type: 'table_voice_count'; roomCode: string; count: number }
  | {type:'action_accepted'; gameId:string; rematch:boolean}
  | { type: 'saved_table_preview'; invite: string; table: SavedTablePreview }
  | { type: 'saved_table_owner'; table: SavedTableSettings & { id: string; lineups: SavedLineup[]; activeLineupId: string | null }; recoveryKey?: string }
  | { type: 'saved_table_link'; joinUrl: string }
  | { type: 'saved_table_deleted'; tableId: string }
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
      startedAt?: number;
      finishedAt?: number;
      revision?: number;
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
      superseded?: boolean;
    }
  | {
      type: 'pong';
      ts: number;
    };
