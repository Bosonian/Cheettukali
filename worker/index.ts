import { PartyHub } from '../shared/partyHub.js';
import { createTurnIssuer, type TurnEnv } from './turn.js';
import { VoiceHub } from './voice.js';
import {applyOptions,switchSeats,type GameSettings} from '../shared/tableSettings.js';
import {features} from '../shared/features.js';
import {isFinished,isRematch} from '../shared/match.js';
import { SeatMeta } from '../shared/engine.js';
import { AnyGameState, getGameDefinition } from '../shared/games/index.js';
import { DEFAULT_TARGET_SCORE, getTeamForSeat } from '../shared/games/twentyEight.js';
import { inferLocaleFromRegion } from '../shared/regions.js';
import {
  ALLOWED_TABLE_REACTIONS,
  ClientMessage,
  NetworkInfoResponse,
  RoomSeatSlot,
  RoomSnapshot,
  SavedTablePreview,
  ServerMessage,
} from '../shared/protocol.js';
import {
  activeSeatLabels,
  cleanSavedLabel,
  hashRecoverySecret,
  insertSavedTable,
  newSavedTableSecret,
  parseSavedTableKey,
  removeSavedTable,
  savedHostSeat,
  SavedTableRecord,
  savedTableStorageKey,
  validateSavedSettings,
} from './savedTables.js';

export interface Env extends TurnEnv {
  GAME_HUB: DurableObjectNamespace;
  ASSETS: Fetcher;
}

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BOT_NAMES = [
  'Achu (Bot)',
  'Meenu (Bot)',
  'Unni (Bot)',
  'Devu (Bot)',
  'Appu (Bot)',
  'Ammu (Bot)',
];

interface ConnectedPlayer {
  reactionAt?: number;
  playerId: string;
  clientToken: string;
  name: string;
  seat: number;
  ws: WebSocket | null;
  connected: boolean;
}

interface RoomInstance extends GameSettings {
  roomCode: string;
  gameId: string;
  status: 'lobby' | 'playing';
  targetScore: number;
  hostPlayerId: string | null;
  createdAt: number;
  lastActivityAt: number;
  seats: RoomSeatSlot[];
  playersByToken: Map<string, ConnectedPlayer>;
  startedAt?: number;
  finishedAt?: number;
  revision?: number;
  gameState: AnyGameState | null;
  pendingTimer: ReturnType<typeof setTimeout> | null;
  savedTable?: SavedRoomTable;
}

interface SavedRoomTable {
  id: string;
  name: string;
  inviteSecret: string;
  hostSeat: number;
  seatLabels: string[];
}

interface SerializedPlayer {
  playerId: string;
  clientToken: string;
  name: string;
  seat: number;
}

interface SerializedRoom extends GameSettings {
  roomCode: string;
  gameId: string;
  status: 'lobby' | 'playing';
  targetScore: number;
  hostPlayerId: string | null;
  createdAt: number;
  lastActivityAt: number;
  seats: RoomSeatSlot[];
  players: SerializedPlayer[];
  startedAt?: number;
  finishedAt?: number;
  revision?: number;
  gameState: AnyGameState | null;
  savedTable?: SavedRoomTable;
}

const ROOM_STORAGE_PREFIX = 'room:';
const ROOM_IDLE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_WS_PAYLOAD_BYTES = 4096;
const MAX_ACTIVE_ROOMS = 250;
const WS_RATE_WINDOW_MS = 10_000;
const WS_RATE_MAX_MSGS = 50;

export class GameHub implements DurableObject {
  private state: DurableObjectState;
  private rooms = new Map<string, RoomInstance>();
  private party = new PartyHub<WebSocket>((ws, msg) => this.send(ws, msg));
  private socketContext = new Map<WebSocket, { roomCode: string; clientToken: string }>();
  private socketRates = new Map<WebSocket, { windowStart: number; count: number }>();
  private voice: VoiceHub<RoomInstance>;

  private releaseSocket(ws: WebSocket) {
    this.voice.leave(ws);
    this.socketContext.delete(ws);
  }

  private origin = '';

  constructor(state: DurableObjectState, env: Env) {
    this.voice = new VoiceHub<RoomInstance>(
      (ws, event) => this.send(ws, event),
      createTurnIssuer(env),
      (room, count) => {
        // Only the aggregate changes outside the call. No storage writes or room-list broadcasts.
        for (const { ws, connected } of room.playersByToken.values()) {
          if (ws && connected && this.socketContext.get(ws)?.roomCode === room.roomCode)
            this.send(ws, { type: 'table_voice_count', roomCode: room.roomCode, count });
        }
      },
    );
    this.state = state;
    this.state.blockConcurrencyWhile(async () => {
      await this.restoreRoomsFromStorage();
    });
  }

  private async restoreRoomsFromStorage(): Promise<void> {
    try {
      const stored = await this.state.storage.list<SerializedRoom>({ prefix: ROOM_STORAGE_PREFIX });
      const now = Date.now();
      const expiredKeys: string[] = [];

      const savedTableIds = new Set(
        Array.from(stored.values()).flatMap((room) => room?.savedTable ? [room.savedTable.id] : []),
      );
      const savedTables = new Map(await Promise.all(
        Array.from(savedTableIds, async (id) => [
          id, await this.state.storage.get<SavedTableRecord>(savedTableStorageKey(id)),
        ] as const),
      ));

      for (const [key, data] of stored.entries()) {
        if (!data || !data.roomCode || now - (data.lastActivityAt ?? 0) > ROOM_IDLE_TTL_MS) {
          expiredKeys.push(key);
          continue;
        }
        const anyHumans = data.seats?.some((s) => s.occupantType === 'human');
        if (!anyHumans) {
          expiredKeys.push(key);
          continue;
        }

        const savedTable = data.savedTable && savedTables.get(data.savedTable.id);
        if (data.savedTable && !savedTable) {
          expiredKeys.push(key);
          continue;
        }

        const playersByToken = new Map<string, ConnectedPlayer>();
        for (const p of data.players ?? []) {
          playersByToken.set(p.clientToken, {
            playerId: p.playerId,
            clientToken: p.clientToken,
            name: p.name,
            seat: p.seat,
            ws: null,
            connected: false,
          });
        }

        const savedSeats = savedTable && data.status === 'lobby'
          ? this.createEmptySeats(savedTable.seatCount, getGameDefinition(data.gameId)?.meta.teamBased)
              .map((seat) => data.seats[seat.seat] ?? seat)
          : data.seats ?? [];
        const seats: RoomSeatSlot[] = savedSeats.map((s) => ({
          ...s,
          connected: data.savedTable ? s.occupantType === 'bot' : false,
        }));

        const gameState: AnyGameState | null = data.gameState
          ? ({
              ...data.gameState,
              players: data.gameState.players.map((p) =>
                p.isBot ? p : { ...p, connected: false }
              ),
            } as AnyGameState)
          : null;

        this.rooms.set(data.roomCode, {
          roomCode: data.roomCode,
          gameId: data.gameId,
          status: data.status,
          targetScore: savedTable?.targetScore ?? data.targetScore,
          hostPlayerId: data.hostPlayerId,
          createdAt: data.createdAt,
          lastActivityAt: data.lastActivityAt,
          seats,
          playersByToken,
          rules:data.rules,difficulty:data.difficulty,
          startedAt:data.startedAt, finishedAt:data.finishedAt, revision:data.revision,
          gameState,
          pendingTimer: null,
          savedTable: savedTable && data.savedTable && {
            ...data.savedTable,
            inviteSecret: savedTable.inviteSecret,
            seatLabels: activeSeatLabels(savedTable),
          },
        });
      }

      this.cleanupEmptyRooms();
      for (let offset = 0; offset < expiredKeys.length; offset += 128) {
        await this.state.storage.delete(expiredKeys.slice(offset, offset + 128));
      }
    } catch {
      throw new Error('Temporary table storage outage. Please retry.');
    }
  }

  private latestSave = new WeakMap<RoomInstance, symbol>();

  private persistRoom(room: RoomInstance): void {
    const serialized: SerializedRoom = {
      roomCode: room.roomCode,
      gameId: room.gameId,
      status: room.status,
      rules:room.rules, difficulty:room.difficulty,
      targetScore: room.targetScore,
      hostPlayerId: room.hostPlayerId,
      createdAt: room.createdAt,
      lastActivityAt: room.lastActivityAt,
      seats: room.seats.map((s) => ({ ...s })),
      players: Array.from(room.playersByToken.values()).map((p) => ({
        playerId: p.playerId,
        clientToken: p.clientToken,
        name: p.name,
        seat: p.seat,
      })),
      startedAt:room.startedAt, finishedAt:room.finishedAt, revision:room.revision,
      gameState: room.gameState,
      savedTable: room.savedTable,
    };
    // A replay of an older snapshot must never undo a move or resurrect a deleted room.
    const save = Symbol();
    this.latestSave.set(room, save);
    const isCurrent = () => this.rooms.get(room.roomCode) === room && this.latestSave.get(room) === save;
    const write = async (retry: boolean): Promise<void> => {
      try {
        await this.state.storage.put(`${ROOM_STORAGE_PREFIX}${room.roomCode}`, serialized);
      } catch {
        if (!isCurrent()) return;
        if (retry) {
          await new Promise(resolve => setTimeout(resolve, 250));
          if (isCurrent()) await write(false);
          return;
        }
        for (const player of room.playersByToken.values()) {
          if (player.ws && player.connected) {
            this.send(player.ws, {
              type: 'error',
              message: 'We couldn’t save this turn. Stay connected. Rejoining may restore an earlier turn.',
            });
          }
        }
      }
    };
    void write(true);
  }

  private deletePersistedRoom(roomCode: string): void {
    void this.state.storage.delete(`${ROOM_STORAGE_PREFIX}${roomCode}`).catch(() => {});
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    this.origin = url.origin;

    if (url.pathname === '/api/rooms') {
      // Public internet deployment: keep family/friend tables strictly private by Room Code / QR / WhatsApp invite
      // so strangers cannot browse or jump into private lobbies.
      this.cleanupEmptyRooms();
      return Response.json({ rooms: [] });
    }

    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('Expected WebSocket upgrade', { status: 426 });
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      server.accept();

      server.addEventListener('message', (event) => {
        try {
          const text = typeof event.data === 'string' ? event.data : '';
          if (text.length === 0 || text.length > 12288) {
            this.send(server, { type: 'error', message: 'Message too large.' });
            return;
          }
          if (!this.allowSocketMessage(server)) {
            this.send(server, { type: 'error', message: 'Slow down a moment and try again.' });
            return;
          }
          const parsed = JSON.parse(text) as ClientMessage;
          if (!parsed || typeof parsed !== 'object' || typeof parsed.type !== 'string') {
            this.send(server, { type: 'error', message: 'Invalid message format.' });
            return;
          }
          if (text.length > MAX_WS_PAYLOAD_BYTES && parsed.type !== 'voice_signal') {
            this.send(server, { type: 'error', message: 'Message too large.' });
            return;
          }
          this.handleMessage(server, parsed);
        } catch {
          this.send(server, { type: 'error', message: 'Invalid JSON payload.' });
        }
      });

      server.addEventListener('close', () => {
        this.socketRates.delete(server);
        this.handleDisconnect(server);
      });

      server.addEventListener('error', () => {
        this.socketRates.delete(server);
        this.handleDisconnect(server);
      });

      return new Response(null, { status: 101, webSocket: client });
    }

    return new Response('Not Found', { status: 404 });
  }

  private allowSocketMessage(ws: WebSocket): boolean {
    const now = Date.now();
    const rec = this.socketRates.get(ws);
    if (!rec || now - rec.windowStart > WS_RATE_WINDOW_MS) {
      this.socketRates.set(ws, { windowStart: now, count: 1 });
      return true;
    }
    rec.count += 1;
    return rec.count <= WS_RATE_MAX_MSGS;
  }

  private sanitizeToken(token: string | undefined): string {
    const cleaned = (token ?? '').trim().slice(0, 64);
    return cleaned || crypto.randomUUID();
  }

  private handleMessage(ws: WebSocket, raw: ClientMessage): void {
    try {
      const context = this.socketContext.get(ws);
      if (this.party.handle(ws, raw, context, context && this.rooms.get(context.roomCode))) return;
      if (['create_room','join_room','reconnect_room'].includes(raw.type) && !('clientToken' in raw)) {
        this.send(ws,{type:'error',message:'Please reload Turup to refresh your session.'});
        return;
      }
      if ('clientToken' in raw && (typeof raw.clientToken !== 'string'|| !raw.clientToken || raw.clientToken.length>64 || raw.clientToken.trim()!==raw.clientToken)) return;
      switch (raw.type) {
        case 'create_saved_table':
        case 'preview_saved_table':
        case 'enter_saved_table':
        case 'manage_saved_table':
          this.runSavedTableOperation(ws, () => this.handleSavedTableMessage(ws, raw));
          break;
        case 'create_room':
          this.handleCreateRoom(ws, raw);
          break;
        case 'join_room':
          this.handleJoinRoom(ws, raw);
          break;
        case 'reconnect_room':
          this.handleReconnectRoom(ws, raw);
          break;
        case 'claim_seat':
          this.handleClaimSeat(ws, raw.seat);
          break;
        case 'swap_seats':
          this.handleSwapSeats(ws, raw.seatA, raw.seatB);
          break;
        case 'shuffle_teams':
          this.handleShuffleTeams(ws);
          break;
        case 'toggle_bot':
          this.handleToggleBot(ws, raw.seat);
          break;
        case 'update_settings':
          if (this.rooms.get(this.socketContext.get(ws)?.roomCode ?? '')?.savedTable) {
            this.runSavedTableOperation(ws, () => this.handleSavedSettings(ws, raw));
          } else {
            this.handleUpdateSettings(ws, raw);
          }
          break;
        case 'start_game':
          this.handleStartGame(ws);
          break;
        case 'return_to_lobby':
          this.handleReturnToLobby(ws);
          break;
        case 'game_action':
          this.handleGameAction(ws, raw.action, raw.revision);
          break;
        case 'voice_join':
        case 'voice_leave':
        case 'voice_mute':
        case 'voice_remove':
        case 'voice_signal': {
          if (!features.voiceChat) return;
          const resolved = this.resolveRoomAndPlayer(ws);
          if (!resolved) return;
          const { room, player } = resolved;
          const seat = room.seats[player.seat];
          if (!player.connected || player.ws !== ws || seat?.occupantType !== 'human' ||
              seat.playerId !== player.playerId || !seat.connected) return;
          this.voice.handle(room, ws, player.playerId, room.hostPlayerId === player.playerId, raw);
          return;
        }
        case 'send_emote':
          this.handleEmote(ws, raw.emote);
          break;
        case 'leave_room':
          this.handleLeaveRoom(ws);
          break;
        case 'ping': {
          const ctx = this.socketContext.get(ws);
          if (ctx) {
            const rm = this.rooms.get(ctx.roomCode);
            if (rm) rm.lastActivityAt = Date.now();
          }
          this.send(ws, { type: 'pong', ts: Date.now() });
          break;
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected server error.';
      this.send(ws, { type: 'error', message });
    }
  }

  private handleDisconnect(ws: WebSocket): void {
    this.party.disconnect(ws);
    const ctx = this.socketContext.get(ws);
    if (!ctx) return;
    this.releaseSocket(ws);

    const room = this.rooms.get(ctx.roomCode);
    if (!room) return;

    const player = room.playersByToken.get(ctx.clientToken);
    if (!player || player.ws !== ws) return;

    player.ws = null;
    player.connected = false;

    const slot = room.seats[player.seat];
    if (slot && slot.playerId === player.playerId) {
      slot.connected = false;
    }

    if (room.gameState) {
      room.gameState = {
        ...room.gameState,
        players: room.gameState.players.map((p) =>
          p.seat === player.seat ? { ...p, connected: false } : p
        ),
      };
      this.broadcastGameState(room);
    }

    this.broadcastRoomUpdate(room);
    this.cleanupEmptyRooms();
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += ROOM_CODE_CHARS[crypto.getRandomValues(new Uint8Array(1))[0] % ROOM_CODE_CHARS.length];
      }
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomUUID().slice(0, 4).toUpperCase();
  }

  private sanitizeName(name: string, fallback: string): string {
    const cleaned = name.trim().replace(/\s+/g, ' ').slice(0, 18);
    return cleaned || fallback;
  }

  private buildJoinUrl(room: RoomInstance): string {
    const root = this.origin.replace(/\/$/, '');
    if (room.savedTable) return `${root}/#table=${room.savedTable.id}.${room.savedTable.inviteSecret}`;
    return `${root}/?room=${room.roomCode}`;
  }

  private createEmptySeats(count: number, teamBased = true): RoomSeatSlot[] {
    return Array.from({ length: count }, (_, seat) => ({
      seat,
      team: teamBased ? getTeamForSeat(seat) : seat,
      occupantType: 'empty',
      playerId: null,
      name: `Seat ${seat + 1}`,
      connected: false,
      isHost: false,
    }));
  }

  private runSavedTableOperation(ws: WebSocket, operation: () => Promise<void>): void {
    // Keep storage reads, invite validation, and seat assignment in the same serialized operation.
    void this.state.blockConcurrencyWhile(async () => {
      try {
        await operation();
      } catch (error) {
        this.send(ws, {
          type: 'error',
          code: 'SAVED_TABLE_ERROR',
          message: error instanceof Error ? error.message : 'Saved Tables is unavailable. Try again.',
        });
      }
    });
  }

  private findSavedRoom(id: string): RoomInstance | undefined {
    this.cleanupEmptyRooms();
    return Array.from(this.rooms.values()).find((room) => room.savedTable?.id === id);
  }

  private assertRoomCapacity(): void {
    if (this.rooms.size >= MAX_ACTIVE_ROOMS) throw new Error('Tables are busy. Try again shortly.');
  }

  private openSavedRoom(table: SavedTableRecord): RoomInstance {
    const game = getGameDefinition(table.gameId);
    this.assertRoomCapacity();
    return {
      roomCode: this.generateRoomCode(),
      gameId: table.gameId,
      targetScore: table.targetScore,
      status: 'lobby',
      hostPlayerId: null,
      seats: this.createEmptySeats(table.seatCount, game?.meta.teamBased),
      playersByToken: new Map(),
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
      gameState: null,
      pendingTimer: null,
      savedTable: {
        id: table.id,
        name: table.name,
        hostSeat: savedHostSeat(table),
        seatLabels: activeSeatLabels(table),
        inviteSecret: table.inviteSecret,
      },
    };
  }

  private savedPreview(
    table: SavedTableRecord,
    room: RoomInstance | undefined,
    token: string,
  ): SavedTablePreview {
    const game = getGameDefinition(table.gameId);
    const seats = room?.seats ?? this.createEmptySeats(table.seatCount, game?.meta.teamBased);
    const reservedSeat = room?.savedTable?.hostSeat ?? savedHostSeat(table);
    const labels = activeSeatLabels(table);
    return {
      name: table.name,
      gameId: table.gameId,
      status: room?.status ?? 'lobby',
      seatCount: seats.length,
      targetScore: table.targetScore,
      returningSeat: room?.playersByToken.get(token)?.seat ?? null,
      seats: seats.map((slot) => ({
        seat: slot.seat,
        team: slot.team,
        label: !room?.hostPlayerId && slot.seat === reservedSeat ? 'Reserved for host' : labels[slot.seat] ?? '',
        available: room?.status !== 'playing'
          && (Boolean(room?.hostPlayerId) || slot.seat !== reservedSeat)
          && slot.occupantType !== 'human',
      })),
    };
  }

  private sendSavedOwner(ws: WebSocket, table: SavedTableRecord, recoveryKey?: string): void {
    const { id, name, gameId, seatCount, targetScore, lineups, activeLineupId } = table;
    this.send(ws, {
      type: 'saved_table_owner',
      table: { id, name, gameId, seatCount, targetScore, lineups, activeLineupId },
      recoveryKey,
    });
  }

  private async handleSavedTableMessage(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'create_saved_table' | 'preview_saved_table' | 'enter_saved_table' | 'manage_saved_table' }>,
  ): Promise<void> {
    if (msg.type === 'manage_saved_table') {
      await this.manageSavedTable(ws, msg.change);
      return;
    }

    if (typeof msg.clientToken !== 'string' || !msg.clientToken || msg.clientToken !== this.sanitizeToken(msg.clientToken)) {
      throw new Error('Reload Turup and try again.');
    }
    if (msg.type !== 'preview_saved_table' && typeof msg.playerName !== 'string') {
      throw new Error('Enter a player name.');
    }

    if (msg.type === 'create_saved_table') {
      const settings = validateSavedSettings(msg.settings);
      this.cleanupEmptyRooms();
      this.assertRoomCapacity();
      const recoverySecret = newSavedTableSecret();
      const table: SavedTableRecord = {
        ...settings,
        id: newSavedTableSecret(),
        inviteSecret: newSavedTableSecret(),
        recoveryHash: await hashRecoverySecret(recoverySecret),
        lineups: [],
        activeLineupId: null,
      };
      await insertSavedTable(this.state.storage, table);
      if (ws.readyState !== WebSocket.OPEN) {
        await removeSavedTable(this.state.storage, table.id);
        return;
      }
      this.seatPlayer(ws, this.openSavedRoom(table), 0, msg, true);
      this.sendSavedOwner(ws, table, `${table.id}.${recoverySecret}`);
      return;
    }

    const hostAccess = msg.type === 'enter_saved_table' && msg.access === 'host';
    const credential = msg.type === 'preview_saved_table' ? msg.invite : msg.key;
    const parsed = parseSavedTableKey(credential);
    const table = parsed && await this.state.storage.get<SavedTableRecord>(savedTableStorageKey(parsed.id));
    if (!parsed || !table || (hostAccess
      ? await hashRecoverySecret(parsed.secret) !== table.recoveryHash
      : parsed.secret !== table.inviteSecret)) {
      throw new Error(hostAccess ? 'This recovery key is invalid.' : 'This invite link is invalid or has been replaced. Ask the host for the current link.');
    }

    const room = this.findSavedRoom(table.id);
    if (msg.type === 'preview_saved_table') {
      this.send(ws, { type: 'saved_table_preview', invite: msg.invite, table: this.savedPreview(table, room, msg.clientToken) });
      return;
    }
    if (ws.readyState !== WebSocket.OPEN) return;

    const existing = room?.playersByToken.get(msg.clientToken);
    if (hostAccess) {
      if (existing && existing.playerId !== room?.hostPlayerId) {
        throw new Error('This browser already holds a guest seat. Leave the lobby or use another browser to recover the host seat.');
      }
      const activeRoom = room ?? this.openSavedRoom(table);
      const host = Array.from(activeRoom.playersByToken.values()).find((player) => player.playerId === activeRoom.hostPlayerId);
      if (host) {
        if (host.clientToken !== msg.clientToken) {
          activeRoom.playersByToken.delete(host.clientToken);
          if (host.ws && host.ws !== ws) {
            this.releaseSocket(host.ws);
            this.send(host.ws, { type: 'error', code: 'SESSION_EXPIRED', message: 'The host seat was restored on another device.' });
            this.send(host.ws, { type: 'left_room' });
          }
          host.clientToken = msg.clientToken;
          activeRoom.playersByToken.set(host.clientToken, host);
        }
        this.attachExistingPlayer(ws, activeRoom, host, msg.playerName, false);
      } else {
        this.seatPlayer(ws, activeRoom, activeRoom.savedTable?.hostSeat ?? 0, msg, true);
      }
      this.sendSavedOwner(ws, table, credential);
      return;
    }

    if (room && existing) {
      this.attachExistingPlayer(ws, room, existing, msg.playerName, false);
      if (existing.playerId === room.hostPlayerId) this.sendSavedOwner(ws, table);
      return;
    }

    const preview = this.savedPreview(table, room, msg.clientToken);
    if (preview.status === 'playing') throw new Error('A match is in progress. Try again when the host returns to the lobby.');
    const seat = msg.seat;
    if (typeof seat !== 'number' || !Number.isInteger(seat) || !preview.seats[seat]?.available) {
      this.send(ws, { type: 'saved_table_preview', invite: credential, table: preview });
      throw new Error('That seat is no longer available. Choose an open seat.');
    }
    this.seatPlayer(ws, room ?? this.openSavedRoom(table), seat, msg, false);
  }

  private async manageSavedTable(
    ws: WebSocket,
    change: Extract<ClientMessage, { type: 'manage_saved_table' }>['change'],
  ): Promise<void> {
    const resolved = this.resolveRoomAndPlayer(ws);
    const saved = resolved?.room.savedTable;
    if (!resolved || !saved || resolved.room.hostPlayerId !== resolved.player.playerId || resolved.room.status !== 'lobby') {
      throw new Error('Only the host can manage a saved table from its lobby.');
    }
    const { room } = resolved;
    const key = savedTableStorageKey(saved.id);
    const table = await this.state.storage.get<SavedTableRecord>(key);
    if (!table) throw new Error('This saved table no longer exists.');

    switch (change?.kind) {
      case 'save_lineup': {
        const name = cleanSavedLabel(change.name, 32);
        if (!name || !Array.isArray(change.seatLabels) || change.seatLabels.length !== table.seatCount) {
          throw new Error('Enter a lineup name and include all seats.');
        }
        const existing = table.lineups.find((lineup) => lineup.id === change.lineupId);
        if (change.lineupId && !existing) throw new Error('This lineup no longer exists.');
        if (!existing && table.lineups.length >= 12) throw new Error('Delete a lineup before saving another.');
        const id = existing?.id ?? newSavedTableSecret();
        const seatLabels = change.seatLabels.map((label) => cleanSavedLabel(label, 18));
        if (existing) Object.assign(existing, { name, seatLabels });
        else table.lineups.push({ id, name, hostSeat: resolved.player.seat, seatLabels });
        table.activeLineupId = id;
        break;
      }
      case 'apply_lineup':
        if (change.lineupId !== null && !table.lineups.some((lineup) => lineup.id === change.lineupId)) {
          throw new Error('This lineup no longer exists.');
        }
        table.activeLineupId = change.lineupId;
        break;
      case 'delete_lineup':
        table.lineups = table.lineups.filter((lineup) => lineup.id !== change.lineupId);
        if (table.activeLineupId === change.lineupId) table.activeLineupId = null;
        break;
      case 'remove_guest': {
        if(!features.privateClubs)throw Error('Guest removal disabled.');
        const guest=Array.from(room.playersByToken.values()).find(p=>p.playerId===change.playerId);
        if(!guest||guest.playerId===room.hostPlayerId)throw Error('Choose a guest in this lobby.');
        table.inviteSecret=newSavedTableSecret();
        await this.state.storage.put(key,table);
        room.playersByToken.delete(guest.clientToken);
        room.seats[guest.seat]=this.createEmptySeats(room.seats.length,getGameDefinition(room.gameId)?.meta.teamBased)[guest.seat];
        if(guest.ws){
          this.releaseSocket(guest.ws);
          this.send(guest.ws,{type:'left_room'});
          this.send(guest.ws,{type:'error',message:'The host removed this seat and replaced the invitation.'});
        }
        break;
      }
      case 'rotate_link':
        table.inviteSecret = newSavedTableSecret();
        break;
      case 'delete_table':
        await removeSavedTable(this.state.storage, table.id);
        this.party.stop(room);
        this.rooms.delete(room.roomCode);
        this.deletePersistedRoom(room.roomCode);
        for (const player of room.playersByToken.values()) {
          if (!player.ws) continue;
          this.releaseSocket(player.ws);
          this.send(player.ws, { type: 'saved_table_deleted', tableId: table.id });
          this.send(player.ws, { type: 'left_room' });
        }
        return;
      default:
        throw new Error('Unsupported saved table action.');
    }

    if(change.kind!=='remove_guest')await this.state.storage.put(key, table);
    saved.seatLabels = activeSeatLabels(table);
    saved.inviteSecret = table.inviteSecret;
    room.lastActivityAt = Date.now();
    this.broadcastRoomUpdate(room);
    if (change.kind === 'rotate_link'||change.kind==='remove_guest') {
      for (const player of room.playersByToken.values()) {
        if (player.ws) this.send(player.ws, { type: 'saved_table_link', joinUrl: this.buildJoinUrl(room) });
      }
    }
    this.sendSavedOwner(ws, table);
  }

  private async handleSavedSettings(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'update_settings' }>,
  ): Promise<void> {
    const resolved = this.resolveRoomAndPlayer(ws);
    const saved = resolved?.room.savedTable;
    if (!resolved || !saved || resolved.room.hostPlayerId !== resolved.player.playerId || resolved.room.status !== 'lobby') return;
    const { room } = resolved;
    const key = savedTableStorageKey(saved.id);
    const table = await this.state.storage.get<SavedTableRecord>(key);
    if (!table) throw new Error('This saved table no longer exists.');
    const settings = validateSavedSettings({
      ...table,
      targetScore: msg.targetScore ?? table.targetScore,
      seatCount: msg.seatCount ?? table.seatCount,
    });
    if (room.seats.slice(settings.seatCount).some((slot) => slot.occupantType === 'human')) {
      throw new Error('Move players out of the seats you want to remove first.');
    }
    applyOptions(room,msg);
    Object.assign(table, settings);
    await this.state.storage.put(key, table);
    const game = getGameDefinition(room.gameId);
    room.seats = this.createEmptySeats(table.seatCount, game?.meta.teamBased).map((slot) => room.seats[slot.seat] ?? slot);
    room.targetScore = table.targetScore;
    saved.seatLabels = activeSeatLabels(table);
    room.lastActivityAt = Date.now();
    this.broadcastRoomUpdate(room);
    this.sendSavedOwner(ws, table);
  }

  private handleCreateRoom(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'create_room' }>
  ): void {
    this.detachSocketFromCurrentRoom(ws);

    const game = getGameDefinition(msg.gameId);
    if (!game) {
      this.send(ws, { type: 'error', message: `Unsupported game "${msg.gameId}".` });
      return;
    }

    const roomCode = this.generateRoomCode();
    const playerId = crypto.randomUUID();
    const playerName = this.sanitizeName(msg.playerName, 'Host');
    const seatCount = game.meta.exactPlayers ?? Math.min(4, game.meta.maxPlayers);
    const seats = this.createEmptySeats(seatCount, game.meta.teamBased);

    seats[0] = {
      seat: 0,
      team: game.meta.teamBased ? getTeamForSeat(0) : 0,
      occupantType: 'human',
      playerId,
      name: playerName,
      connected: true,
      isHost: true,
    };

    this.cleanupEmptyRooms();
    if (this.rooms.size >= MAX_ACTIVE_ROOMS) {
      // Evict oldest inactive room if global cap is reached
      let oldestCode: string | null = null;
      let oldestAt = Infinity;
      for (const [code, r] of this.rooms.entries()) {
        if (!r.savedTable && r.lastActivityAt < oldestAt) {
          oldestAt = r.lastActivityAt;
          oldestCode = code;
        }
      }
      if (oldestCode) {
        const old = this.rooms.get(oldestCode);
        if (old) this.clearPendingTimer(old);
        if (old) this.party.stop(old);
        this.rooms.delete(oldestCode);
        this.deletePersistedRoom(oldestCode);
      } else {
        this.send(ws, { type: 'error', message: 'Tables are busy. Try again shortly.' });
        return;
      }
    }

    const player: ConnectedPlayer = {
      playerId,
      clientToken: this.sanitizeToken(msg.clientToken),
      name: playerName,
      seat: 0,
      ws,
      connected: true,
    };

    const room: RoomInstance = {
      roomCode,
      gameId: game.meta.id,
      status: 'lobby',
      targetScore:
        msg.targetScore && msg.targetScore >= 2 && msg.targetScore <= 12
          ? msg.targetScore
          : DEFAULT_TARGET_SCORE,
      hostPlayerId: playerId,
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
      seats,
      playersByToken: new Map([[player.clientToken, player]]),
      gameState: null,
      pendingTimer: null,
    };

    this.rooms.set(roomCode, room);
    this.socketContext.set(ws, { roomCode, clientToken: player.clientToken });
    this.persistRoom(room);

    this.send(ws, {
      type: 'joined',
      room: this.toSnapshot(room),
      playerId,
      seat: 0,
      joinUrl: this.buildJoinUrl(room),
    });
  }

  private handleJoinRoom(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'join_room' }>
  ): void {
    const code = msg.roomCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      this.send(ws, {
        type: 'error',
        message: `Room "${code}" was not found.`,
        code: 'ROOM_NOT_FOUND',
      });
      return;
    }

    const existing = room.playersByToken.get(msg.clientToken);
    if (existing) {
      this.attachExistingPlayer(ws, room, existing, msg.playerName);
      return;
    }

    if (room.savedTable) {
      this.send(ws, { type: 'error', code: 'SAVED_INVITE_REQUIRED', message: 'Use the permanent invite link to join this saved table.' });
      return;
    }

    if (room.status !== 'lobby') {
      this.send(ws, {type:'error', code:'GAME_IN_PROGRESS', message:'Game in progress. Rejoin using the original browser and device, or wait for the next game.'});
      return;
    }

    let targetSeat = room.seats.find((s) => s.occupantType === 'empty');
    if (!targetSeat) {
      targetSeat = room.seats.find((s) => s.occupantType === 'bot');
    }
    if (!targetSeat) {
      this.send(ws, { type: 'error', message: `Room "${code}" is full.`, code: 'ROOM_FULL' });
      return;
    }

    this.seatPlayer(ws, room, targetSeat.seat, msg, false);
  }

  private seatPlayer(
    ws: WebSocket,
    room: RoomInstance,
    seat: number,
    identity: { playerName: string; clientToken: string },
    isHost: boolean,
  ): void {
    this.detachSocketFromCurrentRoom(ws);
    const playerId = crypto.randomUUID();
    const playerName = this.sanitizeName(identity.playerName, isHost ? 'Host' : `Player ${seat + 1}`);
    const player: ConnectedPlayer = {
      playerId,
      clientToken: this.sanitizeToken(identity.clientToken),
      name: playerName,
      seat,
      ws,
      connected: true,
    };

    if (isHost) room.hostPlayerId = playerId;
    const game = getGameDefinition(room.gameId);
    room.seats[seat] = {
      seat,
      team: game?.meta.teamBased ? getTeamForSeat(seat) : seat,
      occupantType: 'human',
      playerId,
      name: playerName,
      connected: true,
      isHost,
    };
    room.playersByToken.set(player.clientToken, player);
    room.lastActivityAt = Date.now();
    this.rooms.set(room.roomCode, room);
    this.socketContext.set(ws, { roomCode: room.roomCode, clientToken: player.clientToken });

    this.send(ws, {
      type: 'joined',
      room: this.toSnapshot(room),
      playerId,
      seat: player.seat,
      joinUrl: this.buildJoinUrl(room),
    });
    this.broadcastRoomUpdate(room);
  }

  private handleReconnectRoom(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'reconnect_room' }>
  ): void {
    const code = msg.roomCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      this.send(ws, {
        type: 'error',
        message: 'Previous room no longer exists.',
        code: 'ROOM_NOT_FOUND',
      });
      return;
    }

    const existing = room.playersByToken.get(msg.clientToken);
    if (!existing) {
      this.send(ws, {
        type: 'error',
        message: 'Session expired. Join the room again.',
        code: 'SESSION_EXPIRED',
      });
      return;
    }

    this.attachExistingPlayer(ws, room, existing);
  }

  private attachExistingPlayer(
    ws: WebSocket,
    room: RoomInstance,
    player: ConnectedPlayer,
    updatedName?: string,
    loadSavedOwner = true,
  ): void {
    const currentRoom = this.socketContext.get(ws)?.roomCode;
    if (currentRoom && currentRoom !== room.roomCode) {
      this.detachSocketFromCurrentRoom(ws);
    }
    if (player.ws && player.ws !== ws) {
      this.releaseSocket(player.ws);
      this.send(player.ws,{type:"left_room",superseded:true});
    }

    player.ws = ws;
    player.connected = true;
    if (updatedName && room.status === 'lobby') {
      player.name = this.sanitizeName(updatedName, player.name);
    }

    const slot = room.seats[player.seat];
    if (slot) {
      slot.connected = true;
      slot.name = player.name;
    }

    if (room.gameState) {
      room.gameState = {
        ...room.gameState,
        players: room.gameState.players.map((p) =>
          p.seat === player.seat ? { ...p, connected: true, name: player.name } : p
        ),
      };
    }

    room.lastActivityAt = Date.now();
    this.socketContext.set(ws, { roomCode: room.roomCode, clientToken: player.clientToken });

    this.send(ws, {
      type: 'joined',
      room: this.toSnapshot(room),
      playerId: player.playerId,
      seat: player.seat,
      joinUrl: this.buildJoinUrl(room),
    });
    const savedTableId = room.savedTable?.id;
    if (loadSavedOwner && savedTableId && room.hostPlayerId === player.playerId) {
      this.runSavedTableOperation(ws, async () => {
        const table = await this.state.storage.get<SavedTableRecord>(savedTableStorageKey(savedTableId));
        if (table && this.resolveRoomAndPlayer(ws)?.player === player) this.sendSavedOwner(ws, table);
      });
    }
    this.broadcastRoomUpdate(room);

    if (room.gameState) {
      this.broadcastGameState(room);
      // Resume pending trick transition or bot turn if DO woke up from storage mid-hand
      if (room.status === 'playing' && room.pendingTimer === null) {
        this.scheduleNextStep(room);
      }
    }
  }

  private handleClaimSeat(ws: WebSocket, targetSeat: number): void {
    const resolved = this.resolveRoomAndPlayer(ws);
    if (!resolved) return;
    const { room, player } = resolved;

    if (room.status !== 'lobby') {
      this.send(ws, { type: 'error', message: 'Seats can only be changed in the lobby.' });
      return;
    }

    if (targetSeat < 0 || targetSeat >= room.seats.length || targetSeat === player.seat) {
      return;
    }

    if (room.savedTable && !room.hostPlayerId && targetSeat === room.savedTable.hostSeat) {
      this.send(ws, { type: 'error', message: 'That seat is reserved for the host.' });
      return;
    }
    const destination = room.seats[targetSeat];
    if (destination.occupantType === 'human') {
      this.send(ws, { type: 'error', message: 'That seat is already taken by another player.' });
      return;
    }

    const oldSeat = player.seat;
    const wasBot = destination.occupantType === 'bot';

    room.seats[targetSeat] = {
      seat: targetSeat,
      team: room.savedTable ? destination.team : getTeamForSeat(targetSeat),
      occupantType: 'human',
      playerId: player.playerId,
      name: player.name,
      connected: true,
      isHost: room.hostPlayerId === player.playerId,
    };

    room.seats[oldSeat] = wasBot
      ? {
          seat: oldSeat,
          team: room.savedTable ? room.seats[oldSeat].team : getTeamForSeat(oldSeat),
          occupantType: 'bot',
          playerId: `bot-${oldSeat}`,
          name: BOT_NAMES[oldSeat] ?? `Bot ${oldSeat + 1}`,
          connected: true,
          isHost: false,
        }
      : {
          seat: oldSeat,
          team: room.savedTable ? room.seats[oldSeat].team : getTeamForSeat(oldSeat),
          occupantType: 'empty',
          playerId: null,
          name: `Seat ${oldSeat + 1}`,
          connected: false,
          isHost: false,
        };

    player.seat = targetSeat;
    room.lastActivityAt = Date.now();
    this.broadcastRoomUpdate(room);
  }

  private handleSwapSeats(ws: WebSocket, seatA: number, seatB: number): void {
    const resolved = this.resolveRoomAndPlayer(ws);
    if (!resolved) return;
    const { room, player } = resolved;

    if (room.hostPlayerId !== player.playerId) {
      this.send(ws, { type: 'error', message: 'Only the table host can swap teammates.' });
      return;
    }
    if (room.status !== 'lobby') {
      this.send(ws, { type: 'error', message: 'Teammates can only be changed in the lobby.' });
      return;
    }
    if (
      seatA === seatB ||
      seatA < 0 ||
      seatB < 0 ||
      seatA >= room.seats.length ||
      seatB >= room.seats.length
    ) {
      return;
    }

    const game = getGameDefinition(room.gameId);
    const teamBased = game?.meta.teamBased ?? true;
    const slotA = { ...room.seats[seatA] };
    const slotB = { ...room.seats[seatB] };

    room.seats[seatA] = {
      ...slotB,
      seat: seatA,
      team: teamBased ? getTeamForSeat(seatA) : seatA,
      name: slotB.occupantType === 'empty' ? `Seat ${seatA + 1}` : slotB.name,
    };
    room.seats[seatB] = {
      ...slotA,
      seat: seatB,
      team: teamBased ? getTeamForSeat(seatB) : seatB,
      name: slotA.occupantType === 'empty' ? `Seat ${seatB + 1}` : slotA.name,
    };

    for (const p of room.playersByToken.values()) {
      if (p.playerId === slotA.playerId) p.seat = seatB;
      else if (p.playerId === slotB.playerId) p.seat = seatA;
    }

    room.lastActivityAt = Date.now();
    this.broadcastRoomUpdate(room);
  }

  private handleShuffleTeams(ws: WebSocket): void {
    const resolved = this.resolveRoomAndPlayer(ws);
    if (!resolved) return;
    const { room, player } = resolved;

    if (room.hostPlayerId !== player.playerId) {
      this.send(ws, { type: 'error', message: 'Only the table host can shuffle teammates.' });
      return;
    }
    if (room.status !== 'lobby') return;

    const game = getGameDefinition(room.gameId);
    const teamBased = game?.meta.teamBased ?? true;
    const beforeOrder = room.seats.map((s) => s.playerId ?? `e-${s.seat}`).join(',');

    // Fisher-Yates shuffle (retry up to 5 times so order actually changes when >= 2 players exist)
    let shuffled = [...room.seats];
    for (let attempt = 0; attempt < 5; attempt++) {
      shuffled = [...room.seats];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = shuffled[i];
        shuffled[i] = shuffled[j];
        shuffled[j] = tmp;
      }
      const afterOrder = shuffled.map((s) => s.playerId ?? `e-${s.seat}`).join(',');
      if (afterOrder !== beforeOrder) break;
    }

    room.seats = shuffled.map((slot, newSeat) => ({
      ...slot,
      seat: newSeat,
      team: teamBased ? getTeamForSeat(newSeat) : newSeat,
      name: slot.occupantType === 'empty' ? `Seat ${newSeat + 1}` : slot.name,
    }));

    for (const p of room.playersByToken.values()) {
      const updated = room.seats.find((s) => s.playerId === p.playerId);
      if (updated) p.seat = updated.seat;
    }

    room.lastActivityAt = Date.now();
    this.broadcastRoomUpdate(room);
  }

  private handleToggleBot(ws: WebSocket, seat: number): void {
    const resolved = this.resolveRoomAndPlayer(ws);
    if (!resolved) return;
    const { room, player } = resolved;

    if (room.hostPlayerId !== player.playerId) {
      this.send(ws, { type: 'error', message: 'Only the table host can add or remove bots.' });
      return;
    }
    if (room.status !== 'lobby') return;

    const slot = room.seats[seat];
    if (!slot || slot.occupantType === 'human') return;

    room.seats[seat] =
      slot.occupantType === 'empty'
        ? {
            seat,
            team: room.savedTable ? slot.team : getTeamForSeat(seat),
            occupantType: 'bot',
            playerId: `bot-${seat}`,
            name: BOT_NAMES[seat] ?? `Bot ${seat + 1}`,
            connected: true,
            isHost: false,
          }
        : {
            seat,
            team: room.savedTable ? slot.team : getTeamForSeat(seat),
            occupantType: 'empty',
            playerId: null,
            name: `Seat ${seat + 1}`,
            connected: false,
            isHost: false,
          };

    room.lastActivityAt = Date.now();
    this.broadcastRoomUpdate(room);
  }

  private handleUpdateSettings(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'update_settings' }>
  ): void {
    const resolved = this.resolveRoomAndPlayer(ws);
    if (!resolved) return;
    const { room, player } = resolved;

    if (room.hostPlayerId !== player.playerId || room.status !== 'lobby') return;

    if(msg.gameId && msg.gameId!==room.gameId){
      const seats=switchSeats(msg.gameId,room.seats);
      if(!seats){this.send(ws,{type:'error',message:'Choose a game with enough seats.'});return}
      room.gameId=msg.gameId;
      room.rules=undefined;
      room.seats=seats;
      for(const player of room.playersByToken.values())player.seat=seats.find(s=>s.playerId===player.playerId)!.seat;
    }
    applyOptions(room,msg);
    if (msg.targetScore && msg.targetScore >= 2 && msg.targetScore <= 12) {
      room.targetScore = msg.targetScore;
    }
    const game = getGameDefinition(room.gameId);
    const desiredSeats = msg.seatCount;
    if (
      desiredSeats && Number.isInteger(desiredSeats) &&
      game &&
      !game.meta.exactPlayers &&
      desiredSeats >= game.meta.minPlayers &&
      desiredSeats <= game.meta.maxPlayers &&
      desiredSeats !== room.seats.length
    ) {
      const humans = room.seats.filter((s) => s.occupantType === 'human');
      if (desiredSeats >= humans.length) {
        const nextSeats = this.createEmptySeats(desiredSeats, game.meta.teamBased);
        humans.forEach((h, idx) => {
          const targetIdx = h.seat < desiredSeats ? h.seat : nextSeats.findIndex((s) => s.occupantType === 'empty');
          const assigned = targetIdx >= 0 ? targetIdx : idx;
          nextSeats[assigned] = { ...h, seat: assigned, team: game.meta.teamBased ? getTeamForSeat(assigned) : assigned };
          for (const p of room.playersByToken.values()) {
            if (p.playerId === h.playerId) p.seat = assigned;
          }
        });
        room.seats = nextSeats;
      }
    }
    this.broadcastRoomUpdate(room);
  }

  private handleStartGame(ws: WebSocket): void {
    const resolved = this.resolveRoomAndPlayer(ws);
    if (!resolved) return;
    const { room, player } = resolved;

    if (room.hostPlayerId !== player.playerId) {
      this.send(ws, { type: 'error', message: 'Only the table host can start the game.' });
      return;
    }
    if (room.status !== 'lobby') return;

    const game = getGameDefinition(room.gameId);
    if (!game) return;

    for (let i = 0; i < room.seats.length; i++) {
      if (room.seats[i].occupantType === 'empty') {
        room.seats[i] = {
          seat: i,
          team: room.savedTable ? room.seats[i].team : getTeamForSeat(i),
          occupantType: 'bot',
          playerId: `bot-${i}`,
          name: BOT_NAMES[i] ?? `Bot ${i + 1}`,
          connected: true,
          isHost: false,
        };
      }
    }

    const seatMetas: SeatMeta[] = room.seats.map((s) => ({
      seat: s.seat,
      name: s.name,
      isBot: s.occupantType === 'bot',
      connected: s.connected,
      team: s.team,
    }));

    this.clearPendingTimer(room);
    room.startedAt=Date.now();
    room.status = 'playing';
    room.gameState = game.createMatch(seatMetas, {targetScore:room.targetScore,difficulty:room.difficulty,rules:room.rules});
    room.lastActivityAt = Date.now();

    this.broadcastRoomUpdate(room);
    this.broadcastGameState(room);
    this.scheduleNextStep(room);
  }

  private handleReturnToLobby(ws: WebSocket): void {
    const resolved = this.resolveRoomAndPlayer(ws);
    if (!resolved) return;
    const { room, player } = resolved;

    if (room.hostPlayerId !== player.playerId) {
      this.send(ws, { type: 'error', message: 'Only the host can return the table to the lobby.' });
      return;
    }

    this.clearPendingTimer(room);
    room.status = 'lobby';
    room.gameState = null;
    room.lastActivityAt = Date.now();
    this.broadcastRoomUpdate(room);
  }

  private handleGameAction(
    ws: WebSocket,
    action: Extract<ClientMessage, { type: 'game_action' }>['action'], revision?: number
  ): void {
    const resolved = this.resolveRoomAndPlayer(ws);
    if (!resolved) return;
    const { room, player } = resolved;

    if (room.status !== 'playing' || !room.gameState) {
      this.send(ws, { type: 'error', message: 'No active game in this room.' });
      return;
    }

    const game = getGameDefinition(room.gameId);
    if (!game) return;

    if ((revision !== undefined || (game.meta.board || room.gameId === 'bluff')) && revision !== (room.revision ?? 0)) {
      this.send(ws, {type:'error', message:'Table changed. Check the latest turn.'});
      return;
    }
    const result = game.applyAction(room.gameState, player.seat, action);
    if (!result.ok) {
      this.send(ws, { type: 'error', message: result.error ?? 'Illegal move.' });
      return;
    }

    const rematch = isRematch(room.gameId,action.type);
    if(rematch)room.startedAt=Date.now();
    if (action.type !== 'next_round' || rematch) this.send(ws,{type:'action_accepted',gameId:room.gameId,rematch});
    room.gameState = result.state;
    room.lastActivityAt = Date.now();
    this.broadcastGameState(room);
    this.scheduleNextStep(room, result.pauseMs);
  }

  private handleEmote(ws: WebSocket, emote: string): void {
    const resolved = this.resolveRoomAndPlayer(ws);
    if (!resolved) return;
    const { room, player } = resolved;

    if (!features.reactions || room.status!=='playing'|| !ALLOWED_TABLE_REACTIONS.has(emote)) return;
    if(Date.now()-(player.reactionAt??0)<1500)return;
    player.reactionAt=Date.now();

    const payload: ServerMessage = {
      type: 'emote',
      seat: player.seat,
      name: player.name,
      emote,
      timestamp: Date.now(),
    };
    for (const p of room.playersByToken.values()) {
      if (p.ws && p.connected) {
        this.send(p.ws, payload);
      }
    }
  }

  private handleLeaveRoom(ws: WebSocket): void {
    this.detachSocketFromCurrentRoom(ws, true);
    this.send(ws, { type: 'left_room' });
  }

  private detachSocketFromCurrentRoom(ws: WebSocket, permanent = false): void {
    const ctx = this.socketContext.get(ws);
    if (!ctx) return;
    this.releaseSocket(ws);

    const room = this.rooms.get(ctx.roomCode);
    if (!room) return;
    const player = room.playersByToken.get(ctx.clientToken);
    if (!player) return;

    if (permanent && room.hostPlayerId === player.playerId) this.party.stop(room);
    if (permanent && room.status === 'lobby') {
      room.playersByToken.delete(ctx.clientToken);
      const seat = player.seat;
      room.seats[seat] = {
        seat,
        team: room.savedTable ? room.seats[seat].team : getTeamForSeat(seat),
        occupantType: 'empty',
        playerId: null,
        name: `Seat ${seat + 1}`,
        connected: false,
        isHost: false,
      };

      if (room.hostPlayerId === player.playerId && room.savedTable) {
        room.savedTable.hostSeat = seat;
        room.hostPlayerId = null;
      } else if (room.hostPlayerId === player.playerId) {
        const nextHuman = room.seats.find((s) => s.occupantType === 'human' && s.playerId);
        if (nextHuman && nextHuman.playerId) {
          room.hostPlayerId = nextHuman.playerId;
          nextHuman.isHost = true;
        }
      }
    } else {
      player.ws = null;
      player.connected = false;
      const slot = room.seats[player.seat];
      if (slot && slot.playerId === player.playerId) {
        slot.connected = false;
      }
      if (room.gameState) {
        room.gameState = {
          ...room.gameState,
          players: room.gameState.players.map((p) =>
            p.seat === player.seat ? { ...p, connected: false } : p
          ),
        };
        this.broadcastGameState(room);
      }
    }

    this.broadcastRoomUpdate(room);
    this.cleanupEmptyRooms();
  }

  private scheduleNextStep(room: RoomInstance, explicitPauseMs?: number): void {
    this.clearPendingTimer(room);
    if (room.status !== 'playing' || !room.gameState) return;
    const game = getGameDefinition(room.gameId);
    if (!game) return;

    if (game.hasPendingTransition?.(room.gameState)) {
      const delay = room.gameState.phase==='challenge'?Math.max(0,room.gameState.deadline-Date.now()):explicitPauseMs ?? 1450;
      room.pendingTimer = setTimeout(() => {
        if (!room.gameState || !game.advanceTransition) return;
        room.gameState = game.advanceTransition(room.gameState);
        this.broadcastGameState(room);
        this.scheduleNextStep(room);
      }, delay);
      return;
    }

    const activeSeat = game.getActiveSeat(room.gameState);
    if (activeSeat === null) return;

    const slot = room.seats[activeSeat];
    const ludo=room.gameId==='ludo'||room.gameId==='quick-ludo';
    if (slot && (slot.occupantType === 'bot'||(ludo&&room.rules?.takeover))) {
      const botDelay = slot.occupantType!=='bot'?60000:room.gameState.phase === 'bidding' ? 850 : 720;
      room.pendingTimer = setTimeout(() => {
        if (room.status !== 'playing' || !room.gameState) return;
        const botAction = game.computeBotAction(room.gameState, activeSeat);
        if (!botAction) return;
        const result = game.applyAction(room.gameState, activeSeat, botAction);
        if (!result.ok) return;
        room.gameState = result.state;
        this.broadcastGameState(room);
        this.scheduleNextStep(room, result.pauseMs);
      }, botDelay);
    }
  }

  private clearPendingTimer(room: RoomInstance): void {
    if (room.pendingTimer !== null) {
      clearTimeout(room.pendingTimer);
      room.pendingTimer = null;
    }
  }

  private resolveRoomAndPlayer(
    ws: WebSocket
  ): { room: RoomInstance; player: ConnectedPlayer } | null {
    const ctx = this.socketContext.get(ws);
    if (!ctx) {
      this.send(ws, { type: 'error', message: 'You are not in a room.' });
      return null;
    }
    const room = this.rooms.get(ctx.roomCode);
    if (!room) {
      this.send(ws, { type: 'error', message: 'Room no longer exists.' });
      return null;
    }
    const player = room.playersByToken.get(ctx.clientToken);
    if (!player) {
      this.send(ws, { type: 'error', message: 'Player session not found.' });
      return null;
    }
    return { room, player };
  }

  private toSnapshot(room: RoomInstance): RoomSnapshot {
    const saved = room.savedTable;
    return {
      party: this.party.info(room),
      voiceAvailable: features.voiceChat,
      voiceCount: this.voice.count(room),
      roomCode: room.roomCode,
      gameId: room.gameId,
      status: room.status,
      rules:room.rules, difficulty:room.difficulty,
      targetScore: room.targetScore,
      hostPlayerId: room.hostPlayerId,
      seats: room.seats.map((s) => ({ ...s })),
      createdAt: room.createdAt,
      ...(saved && {
        savedTable: {
          id: saved.id,
          name: saved.name,
          hostSeat: room.seats.find((seat) => seat.isHost)?.seat ?? saved.hostSeat,
          hostPresent: room.seats.some((seat) => seat.isHost && seat.connected),
          seatLabels: saved.seatLabels,
        },
      }),
    };
  }

  private broadcastRoomUpdate(room: RoomInstance): void {
    this.party.publish(room);
    this.persistRoom(room);
    const snapshot = this.toSnapshot(room);
    for (const player of room.playersByToken.values()) {
      if (player.ws && player.connected) {
        this.send(player.ws, { type: 'room_update', room: snapshot });
      }
    }
  }

  private broadcastGameState(room: RoomInstance): void {
    if (!room.gameState) return;
    this.party.publish(room);
    room.revision = (room.revision ?? 0) + 1;
    room.finishedAt = isFinished(room.gameId,room.gameState.phase) ? room.finishedAt ?? Date.now() : undefined;
    this.persistRoom(room);
    const game = getGameDefinition(room.gameId);
    if (!game) return;

    for (const player of room.playersByToken.values()) {
      if (player.ws && player.connected) {
        const view = game.getPlayerView(room.gameState, player.seat);
        this.send(player.ws, { type: 'game_state', view, finishedAt:room.finishedAt, startedAt:room.startedAt ?? room.createdAt, revision:room.revision??0 });
      }
    }
  }

  private send(ws: WebSocket, msg: ServerMessage): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // ignore closed socket
    }
  }

  async alarm() { this.cleanupEmptyRooms(); }

  private cleanupEmptyRooms(): void {
    let next = Infinity;
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const anyConnected = Array.from(room.playersByToken.values()).some((p) => p.connected);
      const anyHumans = room.seats.some((s) => s.occupantType === 'human');
      if (!anyHumans || (!anyConnected && now - room.lastActivityAt > ROOM_IDLE_TTL_MS)) {
        this.clearPendingTimer(room);
        this.party.stop(room);
        this.rooms.delete(code);
        this.deletePersistedRoom(code);
      } else if(!anyConnected) {
        next = Math.min(next,room.lastActivityAt+ROOM_IDLE_TTL_MS+1000);
      }
    }
    if(Number.isFinite(next)) void this.state.storage.setAlarm?.(next);
  }
}

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  headers.set('Permissions-Policy', 'camera=(), microphone=(self), geolocation=(), payment=()');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return withSecurityHeaders(
        Response.json({
          ok: true,
          runtime: 'cloudflare-workers',
          brand: 'turup',
          timestamp: Date.now(),
        })
      );
    }

    if (url.pathname === '/api/geo') {
      const cf = (request as Request & { cf?: { country?: string; region?: string; city?: string } }).cf;
      const country = cf?.country ?? null;
      const region = cf?.region ?? null;
      const city = cf?.city ?? null;
      return withSecurityHeaders(
        Response.json({
          country,
          region,
          city,
          suggestedLocale: inferLocaleFromRegion(region, country),
        })
      );
    }

    if (url.pathname === '/api/network-info') {
      const payload: NetworkInfoResponse = {
        port: url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80,
        lanUrls: [url.origin],
        primaryUrl: url.origin,
        savedTables: true,
      };
      return withSecurityHeaders(Response.json(payload));
    }

    if (url.pathname === '/api/rooms') return withSecurityHeaders(Response.json({ rooms: [] }));
    if (url.pathname === '/ws') {
      const hubId = env.GAME_HUB.idFromName('global');
      const stub = env.GAME_HUB.get(hubId);
      return stub.fetch(request);
    }

    // Serve built PWA static assets with SPA fallback + security headers
    const assetRes = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetRes);
  },
} satisfies ExportedHandler<Env>;
