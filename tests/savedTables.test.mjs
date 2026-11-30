import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameHub } from '../worker/index.ts';

class MemoryStorage {
  records = new Map();

  kv = {
    get: (key) => structuredClone(this.records.get(key)),
    put: (key, value) => this.records.set(key, structuredClone(value)),
  };

  transactionSync(operation) {
    return operation();
  }

  async list({ prefix }) {
    return new Map(
      Array.from(this.records).filter(([key]) => key.startsWith(prefix))
        .map(([key, value]) => [key, structuredClone(value)]),
    );
  }

  async get(key) {
    return structuredClone(this.records.get(key));
  }

  async put(key, value) {
    const entries = typeof key === 'string' ? [[key, value]] : Object.entries(key);
    for (const [name, data] of entries) this.records.set(name, structuredClone(data));
  }

  async delete(key) {
    if (Array.isArray(key)) return key.filter((name) => this.records.delete(name)).length;
    return this.records.delete(key);
  }

  async transaction(operation) {
    return operation(this);
  }
}

function player(clientToken) {
  const inbox = [];
  return {
    clientToken,
    socket: { readyState: WebSocket.OPEN, send: (text) => inbox.push(JSON.parse(text)) },
    last: (type) => inbox.findLast((message) => message.type === type),
  };
}

function startHub(storage = new MemoryStorage()) {
  let pending = Promise.resolve();
  const state = {
    storage,
    blockConcurrencyWhile(operation) {
      pending = pending.then(operation);
      return pending;
    },
  };
  const hub = new GameHub(state, {});
  return {
    hub,
    storage,
    async send(actor, message) {
      await pending;
      hub.handleMessage(actor.socket, { clientToken: actor.clientToken, playerName: actor.clientToken, ...message });
      await pending;
    },
  };
}

function guestJoin(key, seat) {
  return { type: 'enter_saved_table', access: 'guest', key, seat };
}

async function createTable(server, host) {
  await server.send(host, {
    type: 'create_saved_table',
    settings: { name: 'Sunday 28', gameId: 'twenty-eight', seatCount: 4, targetScore: 8 },
  });
  return {
    invite: host.last('joined').joinUrl.split('#table=')[1],
    recovery: host.last('saved_table_owner').recoveryKey,
    roomCode: host.last('joined').room.roomCode,
  };
}

afterEach(() => vi.restoreAllMocks());

describe('Saved Tables through GameHub', () => {
  it('opens a guest-first lobby, rejects duplicate and reserved claims, and starts only for the host', async () => {
    const server = startHub();
    const host = player('Host');
    const guest = player('Meenu');
    const other = player('Achu');
    const { invite, recovery } = await createTable(server, host);
    await server.send(host, { type: 'leave_room' });
    await server.send(guest, { type: 'create_room', gameId: 'twenty-eight' });
    await server.send(guest, guestJoin(invite, 0));
    expect(guest.last('error').message).toContain('no longer available');

    await Promise.all([server.send(guest, guestJoin(invite, 1)), server.send(other, guestJoin(invite, 1))]);
    expect(guest.last('joined').room.hostPlayerId).toBeNull();
    expect(other.last('error').message).toContain('no longer available');
    expect(other.last('saved_table_preview').table.seats[1].available).toBe(false);
    await server.send(other, guestJoin(invite, 2));
    expect(other.last('joined').room.roomCode).toBe(guest.last('joined').room.roomCode);

    await server.send(guest, { type: 'start_game' });
    expect(guest.last('error').message).toContain('Only the table host');
    await server.send(guest, { type: 'manage_saved_table', change: { kind: 'delete_table' } });
    expect(guest.last('error').message).toContain('Only the host');

    const recovered = player('NewHost');
    await server.send(recovered, { type: 'enter_saved_table', access: 'host', key: recovery });
    expect(recovered.last('joined').seat).toBe(0);
    expect(guest.last('room_update').room.savedTable.hostPresent).toBe(true);
    expect(guest.last('saved_table_owner')).toBeUndefined();
    expect(JSON.stringify(guest.last('room_update'))).not.toContain(recovery);

    await server.send(recovered, { type: 'start_game' });
    expect(guest.last('room_update').room.status).toBe('playing');
    expect(guest.last('game_state').view.viewerSeat).toBe(1);
    await server.send(recovered, { type: 'return_to_lobby' });
  });

  it('restores host credentials and live sessions across restarts, then reopens expired sessions with saved settings', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(100_000);
    let server = startHub();
    const host = player('Host');
    const { invite, recovery, roomCode } = await createTable(server, host);
    await server.send(host, { type: 'swap_seats', seatA: 0, seatB: 3 });
    await server.send(host, { type: 'manage_saved_table', change: {
      kind: 'save_lineup', name: 'Regular Four', seatLabels: ['', 'Meenu', 'Achu', 'Host'],
    } });
    await server.send(host, { type: 'update_settings', targetScore: 4 });

    server = startHub(server.storage);
    await server.send(host, { type: 'reconnect_room', roomCode });
    expect(host.last('saved_table_owner').table.lineups[0].name).toBe('Regular Four');
    const recovered = player('NewHost');
    await server.send(recovered, { type: 'enter_saved_table', access: 'host', key: recovery });
    expect(recovered.last('joined').room.roomCode).toBe(roomCode);
    expect(host.last('left_room')).toBeDefined();
    await server.send(host, { type: 'reconnect_room', roomCode });
    expect(host.last('error').code).toBe('SESSION_EXPIRED');
    await server.send(recovered, { type: 'manage_saved_table', change: { kind: 'rotate_link' } });
    const newInvite = recovered.last('saved_table_link').joinUrl.split('#table=')[1];
    expect(newInvite).not.toBe(invite);
    const guest = player('Meenu');
    await server.send(guest, guestJoin(invite, 1));
    expect(guest.last('error').message).toContain('has been replaced');
    await server.send(guest, { type: 'join_room', roomCode });
    expect(guest.last('error').code).toBe('SAVED_INVITE_REQUIRED');

    clock.mockReturnValue(100_000 + 2 * 60 * 60 * 1000 + 1);
    server = startHub(server.storage);
    await server.send(guest, { type: 'preview_saved_table', invite: newInvite });
    expect(await server.storage.get(`room:${roomCode}`)).toBeUndefined();
    expect(guest.last('saved_table_preview').table.seats[3].available).toBe(false);
    await server.send(guest, guestJoin(newInvite, 1));
    const reopened = guest.last('joined').room;
    expect(reopened).toMatchObject({ status: 'lobby', hostPlayerId: null, targetScore: 4 });
    expect(reopened.savedTable.seatLabels).toEqual(['', 'Meenu', 'Achu', 'Host']);
    await server.send(recovered, { type: 'enter_saved_table', access: 'host', key: recovery });
    expect(recovered.last('joined').seat).toBe(3);
    await server.send(recovered, { type: 'manage_saved_table', change: { kind: 'delete_table' } });
    expect(guest.last('saved_table_deleted')).toBeDefined();
    await server.send(guest, guestJoin(newInvite, 1));
    expect(guest.last('error').message).toContain('invalid');
  });

  it('still lets players use a temporary room code and transfers the lobby host on leave', async () => {
    const server = startHub();
    const host = player('Host');
    const guest = player('Guest');
    await server.send(host, { type: 'create_room', gameId: 'callbreak' });
    const joined = host.last('joined');
    expect(joined.joinUrl).toContain(`/?room=${joined.room.roomCode}`);
    await server.send(guest, { type: 'join_room', roomCode: joined.room.roomCode });
    expect(guest.last('joined').room.savedTable).toBeUndefined();
    await server.send(host, { type: 'leave_room' });
    expect(guest.last('room_update').room.hostPlayerId).toBe(guest.last('joined').playerId);
  });
});

describe('Finished games counter through GameHub', () => {
  const statsUrl = 'https://turup.test/api/finished-games';
  const stats = async (server) => (await server.hub.fetch(new Request(statsUrl))).json();

  it('counts completed Rummy rounds once across reconnects and restarts', async () => {
    let server = startHub();
    const host = player('RummyHost');
    const guest = player('RummyGuest');
    await server.send(host, { type: 'create_room', gameId: 'rummy' });
    const { roomCode } = host.last('joined').room;
    await server.send(host, { type: 'update_settings', seatCount: 2 });
    await server.send(guest, { type: 'join_room', roomCode });
    await server.send(host, { type: 'start_game' });
    expect(await stats(server)).toEqual({ total: 0, byGame: {} });

    await server.send(guest, { type: 'game_action', action: { type: 'drop' } });
    expect(await stats(server)).toEqual({ total: 1, byGame: { rummy: 1 } });
    await server.send(guest, { type: 'reconnect_room', roomCode });
    expect(await stats(server)).toEqual({ total: 1, byGame: { rummy: 1 } });

    server = startHub(server.storage);
    await server.send(host, { type: 'reconnect_room', roomCode });
    await server.send(guest, { type: 'reconnect_room', roomCode });
    expect(await stats(server)).toEqual({ total: 1, byGame: { rummy: 1 } });
    await server.send(host, { type: 'game_action', action: { type: 'next_round' } });
    expect(await stats(server)).toEqual({ total: 1, byGame: { rummy: 1 } });
    await server.send(host, { type: 'game_action', action: { type: 'drop' } });
    expect(await stats(server)).toEqual({ total: 2, byGame: { rummy: 2 } });
    expect((await server.hub.fetch(new Request(statsUrl, { method: 'POST' }))).status).toBe(405);
  });

  it('counts completed 28 matches and preserves totals when the room disappears', async () => {
    const server = startHub();
    const host = player('Host');
    await server.send(host, { type: 'create_room', gameId: 'twenty-eight' });
    const { roomCode } = host.last('joined').room;
    await server.send(host, { type: 'start_game' });
    const room = server.hub.rooms.get(roomCode);
    server.hub.clearPendingTimer(room);
    room.gameState.phase = 'round_over';
    server.hub.broadcastGameState(room);
    expect(await stats(server)).toEqual({ total: 0, byGame: {} });
    room.gameState.phase = 'match_over';
    server.hub.broadcastGameState(room);
    await server.send(host, { type: 'return_to_lobby' });
    await server.send(host, { type: 'leave_room' });
    expect(server.hub.rooms.has(roomCode)).toBe(false);
    expect(await stats(server)).toEqual({ total: 1, byGame: { 'twenty-eight': 1 } });
  });
});
