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
  ServerMessage,
} from '../shared/protocol.js';

export interface Env {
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
  playerId: string;
  clientToken: string;
  name: string;
  seat: number;
  ws: WebSocket | null;
  connected: boolean;
}

interface RoomInstance {
  roomCode: string;
  gameId: string;
  status: 'lobby' | 'playing';
  targetScore: number;
  hostPlayerId: string;
  createdAt: number;
  lastActivityAt: number;
  seats: RoomSeatSlot[];
  playersByToken: Map<string, ConnectedPlayer>;
  gameState: AnyGameState | null;
  pendingTimer: ReturnType<typeof setTimeout> | null;
}

interface SerializedPlayer {
  playerId: string;
  clientToken: string;
  name: string;
  seat: number;
}

interface SerializedRoom {
  roomCode: string;
  gameId: string;
  status: 'lobby' | 'playing';
  targetScore: number;
  hostPlayerId: string;
  createdAt: number;
  lastActivityAt: number;
  seats: RoomSeatSlot[];
  players: SerializedPlayer[];
  gameState: AnyGameState | null;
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
  private socketContext = new Map<WebSocket, { roomCode: string; clientToken: string }>();
  private socketRates = new Map<WebSocket, { windowStart: number; count: number }>();
  private origin = '';

  constructor(state: DurableObjectState, _env: Env) {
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

        const seats: RoomSeatSlot[] = (data.seats ?? []).map((s) => ({
          ...s,
          connected: false,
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
          targetScore: data.targetScore,
          hostPlayerId: data.hostPlayerId,
          createdAt: data.createdAt,
          lastActivityAt: data.lastActivityAt,
          seats,
          playersByToken,
          gameState,
          pendingTimer: null,
        });
      }

      if (expiredKeys.length > 0) {
        await this.state.storage.delete(expiredKeys);
      }
    } catch {
      // ignore storage restore errors — start fresh cleanly
    }
  }

  private persistRoom(room: RoomInstance): void {
    const serialized: SerializedRoom = {
      roomCode: room.roomCode,
      gameId: room.gameId,
      status: room.status,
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
      gameState: room.gameState,
    };
    void this.state.storage.put(`${ROOM_STORAGE_PREFIX}${room.roomCode}`, serialized).catch(() => {});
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
          if (text.length === 0 || text.length > MAX_WS_PAYLOAD_BYTES) {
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
      switch (raw.type) {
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
          this.handleUpdateSettings(ws, raw);
          break;
        case 'start_game':
          this.handleStartGame(ws);
          break;
        case 'return_to_lobby':
          this.handleReturnToLobby(ws);
          break;
        case 'game_action':
          this.handleGameAction(ws, raw.action);
          break;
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
    const ctx = this.socketContext.get(ws);
    if (!ctx) return;
    this.socketContext.delete(ws);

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
      for (let i = 0; i < 4; i++) {
        code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomUUID().slice(0, 4).toUpperCase();
  }

  private sanitizeName(name: string, fallback: string): string {
    const cleaned = name.trim().replace(/\s+/g, ' ').slice(0, 18);
    return cleaned || fallback;
  }

  private buildJoinUrl(roomCode: string): string {
    return `${this.origin.replace(/\/$/, '')}/?room=${roomCode}`;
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
        if (r.lastActivityAt < oldestAt) {
          oldestAt = r.lastActivityAt;
          oldestCode = code;
        }
      }
      if (oldestCode) {
        const old = this.rooms.get(oldestCode);
        if (old) this.clearPendingTimer(old);
        this.rooms.delete(oldestCode);
        this.deletePersistedRoom(oldestCode);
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
      joinUrl: this.buildJoinUrl(roomCode),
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

    if (room.status !== 'lobby') {
      // Failsafe: allow a player who accidentally left or switched browser/device
      // to reclaim their disconnected seat using the same room code!
      const disconnectedPlayers = Array.from(room.playersByToken.values()).filter(
        (p) => !p.connected
      );
      const requestedName = this.sanitizeName(msg.playerName, '').toLowerCase();

      let reclaimed: ConnectedPlayer | undefined = requestedName
        ? disconnectedPlayers.find((p) => p.name.toLowerCase() === requestedName)
        : undefined;

      if (!reclaimed && disconnectedPlayers.length === 1) {
        reclaimed = disconnectedPlayers[0];
      }

      if (reclaimed) {
        const newToken = msg.clientToken || crypto.randomUUID();
        room.playersByToken.delete(reclaimed.clientToken);
        reclaimed.clientToken = newToken;
        room.playersByToken.set(newToken, reclaimed);
        this.attachExistingPlayer(ws, room, reclaimed);
        return;
      }

      if (disconnectedPlayers.length > 1) {
        const seatNames = disconnectedPlayers.map((p) => p.name).join(' or ');
        this.send(ws, {
          type: 'error',
          message: `Room "${code}" is in progress. Enter your original name (${seatNames}) to reclaim your seat.`,
          code: 'GAME_IN_PROGRESS',
        });
        return;
      }

      this.send(ws, {
        type: 'error',
        message: `Room "${code}" is already full and playing. Wait for the host to return to the lobby.`,
        code: 'GAME_IN_PROGRESS',
      });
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

    this.detachSocketFromCurrentRoom(ws);

    const playerId = crypto.randomUUID();
    const playerName = this.sanitizeName(msg.playerName, `Player ${targetSeat.seat + 1}`);

    const player: ConnectedPlayer = {
      playerId,
      clientToken: this.sanitizeToken(msg.clientToken),
      name: playerName,
      seat: targetSeat.seat,
      ws,
      connected: true,
    };

    const joinGame = getGameDefinition(room.gameId);
    room.seats[targetSeat.seat] = {
      seat: targetSeat.seat,
      team: joinGame?.meta.teamBased ? getTeamForSeat(targetSeat.seat) : targetSeat.seat,
      occupantType: 'human',
      playerId,
      name: playerName,
      connected: true,
      isHost: false,
    };
    room.playersByToken.set(player.clientToken, player);
    room.lastActivityAt = Date.now();
    this.socketContext.set(ws, { roomCode: code, clientToken: player.clientToken });

    this.send(ws, {
      type: 'joined',
      room: this.toSnapshot(room),
      playerId,
      seat: player.seat,
      joinUrl: this.buildJoinUrl(code),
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
    updatedName?: string
  ): void {
    if (player.ws && player.ws !== ws) {
      this.socketContext.delete(player.ws);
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
      joinUrl: this.buildJoinUrl(room.roomCode),
    });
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

    const destination = room.seats[targetSeat];
    if (destination.occupantType === 'human') {
      this.send(ws, { type: 'error', message: 'That seat is already taken by another player.' });
      return;
    }

    const oldSeat = player.seat;
    const wasBot = destination.occupantType === 'bot';

    room.seats[targetSeat] = {
      seat: targetSeat,
      team: getTeamForSeat(targetSeat),
      occupantType: 'human',
      playerId: player.playerId,
      name: player.name,
      connected: true,
      isHost: room.hostPlayerId === player.playerId,
    };

    room.seats[oldSeat] = wasBot
      ? {
          seat: oldSeat,
          team: getTeamForSeat(oldSeat),
          occupantType: 'bot',
          playerId: `bot-${oldSeat}`,
          name: BOT_NAMES[oldSeat] ?? `Bot ${oldSeat + 1}`,
          connected: true,
          isHost: false,
        }
      : {
          seat: oldSeat,
          team: getTeamForSeat(oldSeat),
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
            team: getTeamForSeat(seat),
            occupantType: 'bot',
            playerId: `bot-${seat}`,
            name: BOT_NAMES[seat] ?? `Bot ${seat + 1}`,
            connected: true,
            isHost: false,
          }
        : {
            seat,
            team: getTeamForSeat(seat),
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

    if (msg.targetScore && msg.targetScore >= 2 && msg.targetScore <= 12) {
      room.targetScore = msg.targetScore;
    }
    const game = getGameDefinition(room.gameId);
    const desiredSeats = msg.seatCount;
    if (
      desiredSeats &&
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

    const game = getGameDefinition(room.gameId);
    if (!game) return;

    for (let i = 0; i < room.seats.length; i++) {
      if (room.seats[i].occupantType === 'empty') {
        room.seats[i] = {
          seat: i,
          team: getTeamForSeat(i),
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
    room.status = 'playing';
    room.gameState = game.createMatch(seatMetas, { targetScore: room.targetScore });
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
    action: Extract<ClientMessage, { type: 'game_action' }>['action']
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

    const result = game.applyAction(room.gameState, player.seat, action);
    if (!result.ok) {
      this.send(ws, { type: 'error', message: result.error ?? 'Illegal move.' });
      return;
    }

    room.gameState = result.state;
    room.lastActivityAt = Date.now();
    this.broadcastGameState(room);
    this.scheduleNextStep(room, result.pauseMs);
  }

  private handleEmote(ws: WebSocket, emote: string): void {
    const resolved = this.resolveRoomAndPlayer(ws);
    if (!resolved) return;
    const { room, player } = resolved;

    if (!ALLOWED_TABLE_REACTIONS.has(emote)) return;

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
    this.socketContext.delete(ws);

    const room = this.rooms.get(ctx.roomCode);
    if (!room) return;
    const player = room.playersByToken.get(ctx.clientToken);
    if (!player) return;

    if (permanent && room.status === 'lobby') {
      room.playersByToken.delete(ctx.clientToken);
      const seat = player.seat;
      room.seats[seat] = {
        seat,
        team: getTeamForSeat(seat),
        occupantType: 'empty',
        playerId: null,
        name: `Seat ${seat + 1}`,
        connected: false,
        isHost: false,
      };

      if (room.hostPlayerId === player.playerId) {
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
      const delay = explicitPauseMs ?? 1450;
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
    if (slot && slot.occupantType === 'bot') {
      const botDelay = room.gameState.phase === 'bidding' ? 850 : 720;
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
    return {
      roomCode: room.roomCode,
      gameId: room.gameId,
      status: room.status,
      targetScore: room.targetScore,
      hostPlayerId: room.hostPlayerId,
      seats: room.seats.map((s) => ({ ...s })),
      createdAt: room.createdAt,
    };
  }

  private broadcastRoomUpdate(room: RoomInstance): void {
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
    this.persistRoom(room);
    const game = getGameDefinition(room.gameId);
    if (!game) return;

    for (const player of room.playersByToken.values()) {
      if (player.ws && player.connected) {
        const view = game.getPlayerView(room.gameState, player.seat);
        this.send(player.ws, { type: 'game_state', view });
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

  private cleanupEmptyRooms(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const anyConnected = Array.from(room.playersByToken.values()).some((p) => p.connected);
      const anyHumans = room.seats.some((s) => s.occupantType === 'human');
      if (!anyHumans || (!anyConnected && now - room.lastActivityAt > ROOM_IDLE_TTL_MS)) {
        this.clearPendingTimer(room);
        this.rooms.delete(code);
        this.deletePersistedRoom(code);
      }
    }
  }
}

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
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
      };
      return withSecurityHeaders(Response.json(payload));
    }

    if (url.pathname === '/api/rooms' || url.pathname === '/ws') {
      const hubId = env.GAME_HUB.idFromName('global');
      const stub = env.GAME_HUB.get(hubId);
      return stub.fetch(request);
    }

    // Serve built PWA static assets with SPA fallback + security headers
    const assetRes = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetRes);
  },
} satisfies ExportedHandler<Env>;
