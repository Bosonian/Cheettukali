import { PartyHub } from '../shared/partyHub.js';
import {applyOptions,switchSeats,type GameSettings} from '../shared/tableSettings.js';
import {features} from '../shared/features.js';
import {isFinished,isRematch} from '../shared/match.js';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import type { WebSocket } from 'ws';
import { SeatMeta } from '../shared/engine.js';
import { AnyGameState, getGameDefinition } from '../shared/games/index.js';
import { DEFAULT_TARGET_SCORE, getTeamForSeat } from '../shared/games/twentyEight.js';
import {
  ALLOWED_TABLE_REACTIONS,
  ClientMessage,
  RoomSeatSlot,
  RoomSnapshot,
  ServerMessage,
} from '../shared/protocol.js';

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
  hostPlayerId: string;
  createdAt: number;
  lastActivityAt: number;
  seats: RoomSeatSlot[];
  playersByToken: Map<string, ConnectedPlayer>;
  startedAt?: number;
  finishedAt?: number;
  revision?: number;
  gameState: AnyGameState | null;
  pendingTimer: NodeJS.Timeout | null;
}

export interface OpenRoomSummary {
  roomCode: string;
  gameId: string;
  hostName: string;
  humanCount: number;
  botCount: number;
  disconnectedCount: number;
  maxPlayers: number;
  status: 'lobby' | 'playing';
}

export class RoomManager {
  private rooms = new Map<string, RoomInstance>();
  private party = new PartyHub<WebSocket>((ws, msg) => this.send(ws, msg));
  private socketContext = new Map<WebSocket, { roomCode: string; clientToken: string }>();
  private baseUrlProvider: () => string;

  constructor(baseUrlProvider: () => string) {
    this.baseUrlProvider = baseUrlProvider;
  }

  public listOpenRooms(): OpenRoomSummary[] {
    const list: OpenRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      const host = room.seats.find((s) => s.playerId === room.hostPlayerId);
      const humanCount = room.seats.filter((s) => s.occupantType === 'human').length;
      const botCount = room.seats.filter((s) => s.occupantType === 'bot').length;
      const disconnectedCount = room.seats.filter(
        (s) => s.occupantType === 'human' && !s.connected
      ).length;
      if (humanCount === 0) continue;
      list.push({
        roomCode: room.roomCode,
        gameId: room.gameId,
        hostName: host?.name ?? 'Host',
        humanCount,
        botCount,
        disconnectedCount,
        maxPlayers: room.seats.length,
        status: room.status,
      });
    }
    return list.sort((a, b) => (a.status === 'lobby' ? -1 : 1) - (b.status === 'lobby' ? -1 : 1));
  }

  public async handleMessage(ws: WebSocket, raw: ClientMessage): Promise<void> {
    try {
      const context = this.socketContext.get(ws);
      if (this.party.handle(ws, raw, context, context && this.rooms.get(context.roomCode))) return;
      if (['create_room','join_room','reconnect_room'].includes(raw.type) && !('clientToken' in raw)) {
        this.send(ws,{type:'error',message:'Please reload Turup to refresh your session.'});
        return;
      }
      if ('clientToken' in raw && (typeof raw.clientToken !== 'string'|| !raw.clientToken || raw.clientToken.length>64 || raw.clientToken.trim()!==raw.clientToken)) return;
      switch (raw.type) {
        case 'create_room':
          await this.handleCreateRoom(ws, raw);
          break;
        case 'join_room':
          await this.handleJoinRoom(ws, raw);
          break;
        case 'reconnect_room':
          await this.handleReconnectRoom(ws, raw);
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
          this.handleGameAction(ws, raw.action, raw.revision);
          break;
        case 'send_emote':
          this.handleEmote(ws, raw.emote);
          break;
        case 'leave_room':
          this.handleLeaveRoom(ws);
          break;
        case 'ping':
          this.send(ws, { type: 'pong', ts: Date.now() });
          break;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected server error.';
      this.send(ws, { type: 'error', message });
    }
  }

  public handleDisconnect(ws: WebSocket): void {
    this.party.disconnect(ws);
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
      for (let i = 0; i < 6; i++) {
        code += ROOM_CODE_CHARS[crypto.getRandomValues(new Uint8Array(1))[0] % ROOM_CODE_CHARS.length];
      }
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomBytes(2).toString('hex').toUpperCase();
  }

  private sanitizeName(name: string, fallback: string): string {
    const cleaned = name.trim().replace(/\s+/g, ' ').slice(0, 18);
    return cleaned || fallback;
  }

  private async buildJoinAssets(roomCode: string): Promise<{ joinUrl: string; qrSvg: string }> {
    const base = this.baseUrlProvider().replace(/\/$/, '');
    const joinUrl = `${base}/?room=${roomCode}`;
    const qrSvg = await QRCode.toString(joinUrl, {
      type: 'svg',
      margin: 1,
      width: 200,
      color: { dark: '#0b2d22', light: '#ffffff' },
    });
    return { joinUrl, qrSvg };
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

  private async handleCreateRoom(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'create_room' }>
  ): Promise<void> {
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

    const player: ConnectedPlayer = {
      playerId,
      clientToken: msg.clientToken || crypto.randomUUID(),
      name: playerName,
      seat: 0,
      ws,
      connected: true,
    };

    const room: RoomInstance = {
      roomCode,
      gameId: game.meta.id,
      status: 'lobby',
      targetScore: msg.targetScore && msg.targetScore >= 2 && msg.targetScore <= 12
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

    const { joinUrl, qrSvg } = await this.buildJoinAssets(roomCode);
    this.send(ws, {
      type: 'joined',
      room: this.toSnapshot(room),
      playerId,
      seat: 0,
      joinUrl,
      qrSvg,
    });
  }

  private async handleJoinRoom(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'join_room' }>
  ): Promise<void> {
    const code = msg.roomCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      this.send(ws, { type: 'error', message: `Room "${code}" was not found on this Wi-Fi.`, code: 'ROOM_NOT_FOUND' });
      return;
    }

    // If this clientToken is already in the room, treat as seamless reconnect
    const existing = room.playersByToken.get(msg.clientToken);
    if (existing) {
      await this.attachExistingPlayer(ws, room, existing, msg.playerName);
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

    this.detachSocketFromCurrentRoom(ws);

    const playerId = crypto.randomUUID();
    const playerName = this.sanitizeName(msg.playerName, `Player ${targetSeat.seat + 1}`);

    const player: ConnectedPlayer = {
      playerId,
      clientToken: msg.clientToken || crypto.randomUUID(),
      name: playerName,
      seat: targetSeat.seat,
      ws,
      connected: true,
    };

    room.seats[targetSeat.seat] = {
      seat: targetSeat.seat,
      team: getTeamForSeat(targetSeat.seat),
      occupantType: 'human',
      playerId,
      name: playerName,
      connected: true,
      isHost: false,
    };
    room.playersByToken.set(player.clientToken, player);
    room.lastActivityAt = Date.now();
    this.socketContext.set(ws, { roomCode: code, clientToken: player.clientToken });

    const { joinUrl, qrSvg } = await this.buildJoinAssets(code);
    this.send(ws, {
      type: 'joined',
      room: this.toSnapshot(room),
      playerId,
      seat: player.seat,
      joinUrl,
      qrSvg,
    });
    this.broadcastRoomUpdate(room);
  }

  private async handleReconnectRoom(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'reconnect_room' }>
  ): Promise<void> {
    const code = msg.roomCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      this.send(ws, { type: 'error', message: 'Previous room no longer exists.', code: 'ROOM_NOT_FOUND' });
      return;
    }

    const existing = room.playersByToken.get(msg.clientToken);
    if (!existing) {
      this.send(ws, { type: 'error', message: 'Session expired. Join the room again.', code: 'SESSION_EXPIRED' });
      return;
    }

    await this.attachExistingPlayer(ws, room, existing);
  }

  private async attachExistingPlayer(
    ws: WebSocket,
    room: RoomInstance,
    player: ConnectedPlayer,
    updatedName?: string
  ): Promise<void> {
    if (player.ws && player.ws !== ws) {
      this.socketContext.delete(player.ws);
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

    const { joinUrl, qrSvg } = await this.buildJoinAssets(room.roomCode);
    this.send(ws, {
      type: 'joined',
      room: this.toSnapshot(room),
      playerId: player.playerId,
      seat: player.seat,
      joinUrl,
      qrSvg,
    });
    this.broadcastRoomUpdate(room);

    if (room.gameState) {
      this.broadcastGameState(room);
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

    // Move player to targetSeat; if target had a bot, move the bot to oldSeat or leave empty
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
    if (room.status !== 'lobby') {
      this.send(ws, { type: 'error', message: 'Cannot change bots while a match is running.' });
      return;
    }
    const slot = room.seats[seat];
    if (!slot || slot.occupantType === 'human') return;

    if (slot.occupantType === 'empty') {
      room.seats[seat] = {
        seat,
        team: getTeamForSeat(seat),
        occupantType: 'bot',
        playerId: `bot-${seat}`,
        name: BOT_NAMES[seat] ?? `Bot ${seat + 1}`,
        connected: true,
        isHost: false,
      };
    } else {
      room.seats[seat] = {
        seat,
        team: getTeamForSeat(seat),
        occupantType: 'empty',
        playerId: null,
        name: `Seat ${seat + 1}`,
        connected: false,
        isHost: false,
      };
    }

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

    if (room.hostPlayerId !== player.playerId) {
      this.send(ws, { type: 'error', message: 'Only the host can change table settings.' });
      return;
    }
    if (room.status !== 'lobby') return;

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

    const game = getGameDefinition(room.gameId);
    if (!game) {
      this.send(ws, { type: 'error', message: 'Selected game is unavailable.' });
      return;
    }

    if(room.status!=='lobby')return;
    // Automatically fill any empty seats with AI bots so 1–3 friends on Wi-Fi can start immediately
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
    room.startedAt=Date.now();
    room.status = 'playing';
    room.gameState = game.createMatch(seatMetas, {targetScore:room.targetScore,difficulty:room.difficulty,rules:room.rules});
    room.lastActivityAt = Date.now();

    this.broadcastRoomUpdate(room);
    this.broadcastGameState(room);
    this.scheduleNextServerStep(room);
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
    this.scheduleNextServerStep(room, result.pauseMs);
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
    this.socketContext.delete(ws);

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
        team: getTeamForSeat(seat),
        occupantType: 'empty',
        playerId: null,
        name: `Seat ${seat + 1}`,
        connected: false,
        isHost: false,
      };

      // Transfer host if host left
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

  private scheduleNextServerStep(room: RoomInstance, explicitPauseMs?: number): void {
    this.clearPendingTimer(room);
    if (room.status !== 'playing' || !room.gameState) return;
    const game = getGameDefinition(room.gameId);
    if (!game) return;

    // 1. Handle completed trick sweep pause
    if (game.hasPendingTransition?.(room.gameState)) {
      const delay = room.gameState.phase==='challenge'?Math.max(0,room.gameState.deadline-Date.now()):explicitPauseMs ?? 1450;
      room.pendingTimer = setTimeout(() => {
        if (!room.gameState || !game.advanceTransition) return;
        room.gameState = game.advanceTransition(room.gameState);
        this.broadcastGameState(room);
        this.scheduleNextServerStep(room);
      }, delay);
      return;
    }

    // 2. Handle AI bot turn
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
        this.scheduleNextServerStep(room, result.pauseMs);
      }, botDelay);
    }
  }

  private clearPendingTimer(room: RoomInstance): void {
    if (room.pendingTimer) {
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
      party: this.party.info(room),
      roomCode: room.roomCode,
      gameId: room.gameId,
      status: room.status,
      rules:room.rules, difficulty:room.difficulty,
      targetScore: room.targetScore,
      hostPlayerId: room.hostPlayerId,
      seats: room.seats.map((s) => ({ ...s })),
      createdAt: room.createdAt,
    };
  }

  private broadcastRoomUpdate(room: RoomInstance): void {
    this.party.publish(room);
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
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  private cleanupEmptyRooms(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const anyConnected = Array.from(room.playersByToken.values()).some((p) => p.connected);
      const anyHumans = room.seats.some((s) => s.occupantType === 'human');
      if (!anyHumans || (!anyConnected && now - room.lastActivityAt > 30 * 60 * 1000)) {
        this.clearPendingTimer(room);
        this.party.stop(room);
        this.rooms.delete(code);
      }
    }
  }
}
