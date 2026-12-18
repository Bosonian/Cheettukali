import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameHub } from '../worker/index.ts';

class MemoryStorage {
  records = new Map();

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

function startHub(storage = new MemoryStorage(), env = {}) {
  let pending = Promise.resolve();
  const state = {
    storage,
    blockConcurrencyWhile(operation) {
      pending = pending.then(operation);
      return pending;
    },
  };
  const hub = new GameHub(state, env);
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

it('protects disconnected hands and rejects duplicate starts and stale actions',async()=>{
  const server=startHub(),host=player('owner'),guest=player('guest'),other=player('other');
  await server.send(host,{type:'create_room',gameId:'twenty-eight'});
  const roomCode=host.last('joined').room.roomCode;
  await server.send(guest,{type:'join_room',roomCode});
  await server.send(host,{type:'start_game'});
  const first=host.last('game_state');
  await server.send(host,{type:'start_game'});
  expect(host.last('game_state')).toEqual(first);
  await server.send(host,{type:'game_action',action:{type:'pass'},revision:-1});
  expect(host.last('error').message).toContain('changed');
  server.hub.handleDisconnect(guest.socket);
  await server.send(other,{type:'join_room',roomCode,playerName:'guest'});
  expect(other.last('error').code).toBe('GAME_IN_PROGRESS');
  expect(other.last('game_state')).toBeUndefined();
  await server.send(guest,{type:'reconnect_room',roomCode});
  expect(guest.last('game_state').view.viewerSeat).toBe(1);
});

it('accepts only fixed reactions with per-player throttling',async()=>{
  const server=startHub(),host=player('sender');
  await server.send(host,{type:'create_room',gameId:'twenty-eight'});
  await server.send(host,{type:'start_game'});
  for(const emote of ['unlisted','ml:1','u:1'])await server.send(host,{type:'send_emote',emote});
  expect(host.last('emote').emote).toBe('ml:1');
});

it('rejects invalid joins, full rooms, forged rolls and duplicate moves, restores Ludo',async()=>{
 const server=startHub(),host=player('tab-1'),guest=player('tab-2'),third=player('tab-3');
 await server.send(third,{type:'join_room',roomCode:'BAD'});
 expect(third.last('error').code).toBe('ROOM_NOT_FOUND');
 await server.send(host,{type:'create_room',gameId:'quick-ludo'});
 const roomCode=host.last('joined').room.roomCode;
 await server.send(host,{type:'update_settings',seatCount:2});
 await server.send(guest,{type:'join_room',roomCode});
 await server.send(third,{type:'join_room',roomCode});
 expect(third.last('error').code).toBe('ROOM_FULL');
 await server.send(host,{type:'start_game'});
 const roll={type:'game_action',action:{type:'roll',value:42},revision:host.last('game_state').revision};
 await server.send(guest,roll);
 expect(host.last('game_state').view.lastRoll).toBeNull();
 await server.send(host,roll);
 const after=host.last('game_state');
 expect(after.view.die).toBeGreaterThan(0);
 expect(after.view.die).toBeLessThan(7);
 await server.send(host,roll);
 expect(host.last('game_state')).toEqual(after);
 const restored=startHub(server.storage);
 await restored.send(host,{type:'reconnect_room',roomCode});
 expect(host.last('game_state').view.die).toEqual(after.view.die);
 await restored.send(host,{type:'return_to_lobby'});
 await restored.send(host,{type:'update_settings',gameId:'bluff'});
 expect(host.last('room_update').room.gameId).toBe('bluff');
 expect(host.last('room_update').room.seats).toHaveLength(3);
});
it('arbitrates competing challenges and never sends another hand',async()=>{
 const server=startHub(),host=player('p1'),guest=player('p2'),third=player('p3');
 await server.send(host,{type:'create_room',gameId:'bluff'});
 const roomCode=host.last('joined').room.roomCode;
 await server.send(host,{type:'update_settings',seatCount:3});
 for(const who of [guest,third])await server.send(who,{type:'join_room',roomCode});
 await server.send(host,{type:'start_game'});
 const {revision,view}=host.last('game_state');
 const card=view.myHand[0];
 await server.send(host,{type:'game_action',revision,action:{type:'declare',ids:[card.id],rank:card.rank}});
 expect(JSON.stringify(guest.last('game_state'))).not.toContain(card.id);
 const challenge={type:'game_action',revision:guest.last('game_state').revision,action:{type:'challenge'}};
 await Promise.all([server.send(guest,challenge),server.send(third,challenge)]);
 const result=host.last('game_state').view;
 expect(result.phase).toBe('reveal');
 expect(result.seats[1].cardCount).toBe(18);
 expect(result.seats[2].cardCount).toBe(17);
});
it('limits removal to hosts, revokes old access and keeps remaining guests',async()=>{
 const server=startHub(),host=player('leader'),one=player('one'),two=player('two');
 const {invite,roomCode}=await createTable(server,host);
 await server.send(one,guestJoin(invite,1));await server.send(two,guestJoin(invite,2));
 const remove={type:'manage_saved_table',change:{kind:'remove_guest',playerId:one.last('joined').playerId}};
 await server.send(two,remove);
 expect(two.last('error').code).toBe('SAVED_TABLE_ERROR');
 await server.send(host,remove);
 expect(one.last('left_room')).toBeDefined();
 expect(two.last('saved_table_link').joinUrl).not.toContain(invite);
 await server.send(one,guestJoin(invite,1));
 expect(one.last('error').code).toBe('SAVED_TABLE_ERROR');
 await server.send(one,{type:'reconnect_room',roomCode});
 expect(one.last('error').code).toBe('SESSION_EXPIRED');
});

it('retries only current saves, warns on a persistent failure and restores the last saved turn', async () => {
  vi.useFakeTimers();
  try {
    const server = startHub();
    const host = player('test-host');
    await server.send(host, { type: 'create_room', gameId: 'quick-ludo' });
    const roomCode = host.last('joined').room.roomCode;
    await server.send(host, { type: 'start_game' });
    const put = vi.spyOn(server.storage, 'put').mockRejectedValue(new Error('offline storage'));
    const revision = host.last('game_state').revision;
    await server.send(host, { type: 'game_action', action: { type: 'roll' }, revision });
    expect(host.last('game_state').view.die).toBeGreaterThan(0);
    await vi.advanceTimersByTimeAsync(300);
    expect(put).toHaveBeenCalledTimes(2);
    expect(host.last('error').message).toContain('earlier turn');
    put.mockRestore();
    const restored = startHub(server.storage);
    await restored.send(host, { type: 'reconnect_room', roomCode });
    expect(host.last('game_state').view.lastRoll).toBeNull();

    const failOnce = vi.spyOn(server.storage, 'put').mockRejectedValueOnce(new Error('transient'));
    await restored.send(host, { type: 'game_action', action: { type: 'roll' }, revision: host.last('game_state').revision });
    await restored.send(host, { type: 'return_to_lobby' });
    const latestCount = failOnce.mock.calls.length;
    await vi.advanceTimersByTimeAsync(300);
    expect(failOnce).toHaveBeenCalledTimes(latestCount);
    const reopened = player('test-host');
    await startHub(server.storage).send(reopened, { type: 'reconnect_room', roomCode });
    expect(reopened.last('joined').room.status).toBe('lobby');
  } finally {
    vi.useRealTimers();
  }
});

describe('private voice', () => {
  it('issues temporary TURN data only to the matching connected voice seat and never saves it', async () => {
    const server = startHub(undefined, {
      TURN_ENABLED: 'true', TURN_KEY_ID: 'b'.repeat(32), TURN_KEY_API_TOKEN: 'worker-only',
    });
    let count = 0;
    const api = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({
      iceServers: [{ urls: ['turns:turn.cloudflare.com:443?transport=tcp'],
        username: 'user-' + ++count, credential: 'private-' + count }],
    }));
    const host = player('a'), guest = player('b'), observer = player('c'), outsider = player('d');
    const join = { type: 'voice_join', supportsTurn: true };
    await server.send(host, { type: 'create_room', gameId: 'twenty-eight' });
    for (const seat of [guest, observer])
      await server.send(seat, { type: 'join_room', roomCode: host.last('joined').room.roomCode });
    const before = structuredClone(server.storage.records);
    await server.send(outsider, join);
    await server.send(host, join);
    expect(api).not.toHaveBeenCalled();
    await server.send(guest, join);
    await vi.waitFor(() => expect(guest.last('voice_roster')).toBeDefined());
    expect(api).toHaveBeenCalledTimes(2);
    expect(host.last('voice_roster').turn.credential).toBe('private-1');
    expect(guest.last('voice_roster').turn.credential).toBe('private-2');
    for (const seat of [host, guest]) {
      const roster = seat.last('voice_roster');
      expect(JSON.stringify(roster.members)).not.toContain('private-');
      expect(JSON.stringify(roster)).not.toContain('worker-only');
    }
    expect(observer.last('voice_roster')).toBeUndefined();
    expect(outsider.last('voice_roster')).toBeUndefined();
    const presence = observer.last('table_voice_count');
    expect(presence).toEqual({ type: 'table_voice_count', count: 2, roomCode: host.last('joined').room.roomCode });
    expect(outsider.last('table_voice_count')).toBeUndefined();
    await server.send(host, { type: 'voice_mute', muted: false });
    expect(guest.last('voice_roster').turn).toBeUndefined();
    expect(observer.last('table_voice_count')).toBe(presence);
    await server.send(guest, { type: 'voice_leave' });
    expect(observer.last('table_voice_count').count).toBe(1);
    await server.send(host, { type: 'voice_leave' });
    expect(observer.last('table_voice_count').count).toBe(0);
    expect(server.storage.records).toEqual(before);
  });

  it('only relays a bounded audio offer and answer to consenting players at the same table', async () => {
    const server=startHub(), a=player('a'), b=player('b'), observer=player('c'), other=player('d');
    await server.send(a,{type:'create_room',gameId:'twenty-eight'});
    const {room}=a.last('joined');
    expect(room.voiceAvailable).toBe(true);
    for(const seat of [b,observer])await server.send(seat,{type:'join_room',roomCode:room.roomCode});
    await server.send(other,{type:'create_room',gameId:'ludo'});
    const before=structuredClone(server.storage.records);
    for(const seat of [a,b,other])await server.send(seat,{type:'voice_join'});
    expect(observer.last('voice_roster')).toBeUndefined();
    const [left,right]=a.last('voice_roster').members;
    expect(left.muted&&right.muted).toBe(true);
    const [sender,recipient,src,dst]=left.id<right.id?[a,b,left,right]:[b,a,right,left];
    const sdp='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n';
    const signal={type:'voice_signal',to:dst.id,from:'forged',description:{type:'offer',sdp,extra:'private'}};
    await server.send(observer,signal);
    await server.send(other,signal);
    await server.send(sender,{...signal,description:{type:'offer',sdp:sdp+'m=video 9\r\n'}});
    await server.send(sender,{...signal,description:{type:'offer',sdp:sdp+'a'.repeat(10000)}});
    expect(recipient.last('voice_signal')).toBeUndefined();
    await server.send(sender,signal);
    expect(recipient.last('voice_signal')).toEqual({type:'voice_signal',to:dst.id,from:src.id,description:{type:'offer',sdp}});
    await server.send(sender,{...signal,description:{type:'offer',sdp:sdp+'a=duplicate\r\n'}});
    expect(recipient.last('voice_signal').description.sdp).toBe(sdp);
    await server.send(recipient,{type:'voice_signal',to:src.id,description:{type:'answer',sdp}});
    expect(sender.last('voice_signal').description.type).toBe('answer');
    expect(observer.last('voice_signal')).toBeUndefined();
    expect(other.last('voice_signal')).toBeUndefined();
    expect(server.storage.records).toEqual(before);
    server.hub.handleDisconnect(sender.socket);
    expect(recipient.last('voice_roster').members).toHaveLength(1);
  });

  it('drops an old tab, requires opt-in again and limits removal to the host', async()=>{
    const server=startHub(), host=player('host-voice'),guest=player('guest-voice');
    const {invite}=await createTable(server,host);
    await server.send(guest,guestJoin(invite,1));
    for(const seat of [host,guest])await server.send(seat,{type:'voice_join'});
    const [owner]=guest.last('voice_roster').members;
    await server.send(guest,{type:'voice_remove',to:owner.id});
    expect(host.last('voice_removed')).toBeUndefined();
    const replacement=player(guest.clientToken);
    await server.send(replacement,{type:'reconnect_room',roomCode:guest.last('joined').room.roomCode});
    expect(host.last('voice_roster').members).toHaveLength(1);
    expect(replacement.last('voice_roster')).toBeUndefined();
    await server.send(replacement,{type:'voice_join'});
    const [,member]=host.last('voice_roster').members;
    await server.send(host,{type:'voice_remove',to:member.id});
    expect(replacement.last('voice_removed')).toBeDefined();
    await server.send(replacement,{type:'voice_join'});
    expect(host.last('voice_roster').members).toHaveLength(1);
    await server.send(host,{type:'start_game'});
    expect(replacement.last('game_state')).toBeDefined();
  });
});

it.each([
  ['snakes', { type: 'roll', value: 42 }],
  ['four-in-a-row', { type: 'drop_piece', column: 3 }],
])('validates %s moves and restores the board after a Worker restart', async (gameId, action) => {
  const server = startHub(), host = player('board1'), guest = player('board2');
  await server.send(host, { type: 'create_room', gameId });
  const { roomCode } = host.last('joined').room;
  if (gameId === 'snakes') await server.send(host, { type: 'update_settings', seatCount: 2 });
  await server.send(guest, { type: 'join_room', roomCode });
  await server.send(host, { type: 'start_game' });
  const initial = host.last('game_state');
  const move = { type: 'game_action', action, revision: initial.revision };
  await server.send(guest, move);
  await server.send(host, { type: 'game_action', action });
  expect(host.last('game_state')).toEqual(initial);
  await server.send(host, move);
  const after = host.last('game_state');
  if (gameId === 'snakes') {
    expect(after.view.last.die).toBeGreaterThan(0);
    expect(after.view.last.die).toBeLessThan(7);
  } else expect(after.view.grid[38]).toBe(0);
  expect(guest.last('game_state').view).toEqual({ ...after.view, viewerSeat: 1 });
  await server.send(host, move);
  expect(host.last('game_state')).toEqual(after);
  const restored = startHub(server.storage);
  await restored.send(guest, { type: 'reconnect_room', roomCode });
  const { view } = guest.last('game_state');
  expect(view.viewerSeat).toBe(1);
  expect(view.grid ?? view.squares).toEqual(after.view.grid ?? after.view.squares);
});

describe('Shared displays through GameHub', () => {
  async function setup() {
    const server = startHub();
    const host = player('Host'),
      guest = player('Guest'),
      tv = player('Display');
    await server.send(host, { type: 'create_room', gameId: 'twenty-eight' });
    const { roomCode } = host.last('joined').room;
    await server.send(guest, { type: 'join_room', roomCode });
    await server.send(tv, { type: 'open_screen' });
    const code = tv.last('screen_code').code;
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    return { server, host, guest, tv, roomCode, pair: { type: 'pair_screen', code, invite: true } };
  }

  it('requires both devices to agree and keeps the shortcut out of guest, lobby and saved state', async () => {
    const { server, host, guest, tv, pair } = await setup();
    await server.send(host, { ...pair, remember: true });
    expect(tv.last('screen_paired').offerSave).toBe(true);
    expect(host.last('screen_saved')).toBeUndefined();
    await server.send(guest, { type: 'remember_phone' });
    expect(host.last('screen_saved')).toBeUndefined();
    await server.send(tv, { type: 'remember_phone' });
    const { link } = tv.last('screen_saved');
    expect(link).toBeTruthy();
    expect(host.last('screen_saved').link).toBe(link);
    expect(guest.last('screen_saved')).toBeUndefined();
    expect(JSON.stringify([...server.storage.records])).not.toContain(link);
    expect(JSON.stringify(guest.last('party_update'))).not.toContain(link);
    expect(JSON.stringify(tv.last('screen_view'))).not.toContain(link);
    await server.send(tv, { type: 'remember_phone' });
    expect(host.last('screen_saved').link).toBe(link);

    await server.send(host, { type: 'stop_screens' });
    const next = player('Returning');
    await server.send(next, { type: 'open_screen', link });
    const shortcut = { type: 'pair_remembered', link, invite: true };
    await server.send(next, { type: 'screen_visibility', visible: false });
    await server.send(host, shortcut);
    expect(next.last('screen_view')).toBeUndefined();
    await server.send(next, { type: 'screen_visibility', visible: true });
    await server.send(guest, shortcut);
    expect(guest.last('error').message).toContain('host');
    await server.send(host, { ...shortcut, link: 'invalid' });
    await server.send(host, { ...shortcut, link: crypto.randomUUID() });
    expect(next.last('screen_view')).toBeUndefined();
    await server.send(host, shortcut);
    expect(next.last('screen_view').view.joinCode).toBeUndefined();
    expect(next.last('screen_paired').offerSave).toBe(false);
    await server.send(host, shortcut);
    expect(host.last('party_update').party.screens).toBe(1);
  });

  it.each(['no opt-in', 'expired', 'game started'])('ignores a TV save request with %s', async (reason) => {
    const { server, host, tv, pair } = await setup();
    await server.send(host, { ...pair, remember: reason !== 'no opt-in' });
    if (reason === 'expired') vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60001);
    if (reason === 'game started') await server.send(host, { type: 'start_game' });
    await server.send(tv, { type: 'remember_phone' });
    expect(tv.last('screen_saved')).toBeUndefined();
    expect(host.last('screen_saved')).toBeUndefined();
    expect(tv.last('screen_end')).toBeUndefined();
  });

  it('requires a current host, a single-use code and a display-only socket', async () => {
    const { server, host, guest, tv, roomCode, pair } = await setup();
    await server.send(guest, pair);
    expect(guest.last('error').message).toContain('host');
    expect(tv.last('screen_view')).toBeUndefined();
    await server.send(host, pair);
    expect(tv.last('screen_view').view.joinCode).toEqual(roomCode);
    await server.send(host, pair);
    expect(host.last('error').message).toContain('Check the code');
    await server.send(host, { type: 'open_screen' });
    expect(host.last('screen_code')).toBeUndefined();
    for (const type of [
      'join_room',
      'voice_join',
      'start_game',
      'game_action',
      'vote_game',
      'stop_screens',
    ]) {
      await server.send(tv, { type, roomCode });
      expect(tv.last('error').message).toContain('view only');
    }
    expect(tv.last('joined')).toBeUndefined();
    expect(tv.last('voice_roster')).toBeUndefined();
    await server.send(host, { type: 'start_game' });
    expect(tv.last('screen_view').view.joinCode).toBeUndefined();
    expect(tv.last('game_state')).toBeUndefined();
    expect(tv.last('room_update')).toBeUndefined();
    await server.send(guest, { type: 'stop_screens' });
    expect(tv.last('screen_end')).toBeUndefined();
    await server.send(host, { type: 'stop_screens' });
    expect(tv.last('screen_end')).toBeDefined();
    expect(guest.last('party_update').party.screens).toBe(0);
  });

  it('never sends Saved Table keys or enables voting on a fixed table', async () => {
    const server = startHub(),
      host = player('Host'),
      tv = player('Display');
    const { invite, recovery, roomCode } = await createTable(server, host);
    await server.send(tv, { type: 'open_screen' });
    await server.send(host, { type: 'pair_screen', code: tv.last('screen_code').code, invite: true });
    const { view } = tv.last('screen_view');
    expect(view.joinCode).toBeUndefined();
    for (const secret of [invite, recovery, roomCode, 'Sunday 28'])
      expect(JSON.stringify(view)).not.toContain(secret);
    await server.send(host, { type: 'vote_game', gameId: 'rummy' });
    expect(host.last('error').message).toContain('regular lobby');
  });

  it('keeps votes scoped to connected humans, valid games and the lobby', async () => {
    const { server, host, guest, tv, roomCode, pair } = await setup();
    await server.send(host, { ...pair, invite: false });
    expect(tv.last('screen_view').view.joinCode).toBeUndefined();
    await server.send(guest, { type: 'vote_game', gameId: 'unknown' });
    expect(guest.last('error').message).toContain('fits');
    await server.send(guest, { type: 'vote_game', gameId: 'four-in-a-row' });
    expect(host.last('party_update').party.votes.filter(Boolean)).toEqual(['four-in-a-row']);
    await server.send(player('Third'), { type: 'join_room', roomCode });
    expect(tv.last('screen_view').view.votes.filter(Boolean)).toEqual([]);
    await server.send(host, { type: 'vote_game', gameId: 'four-in-a-row' });
    expect(host.last('error').message).toContain('fits');
    await server.send(host, { type: 'vote_game', gameId: 'ludo' });
    expect(tv.last('screen_view').view.votes.filter(Boolean)).toEqual(['ludo']);
    await server.send(host, { type: 'start_game' });
    expect(tv.last('screen_view').view.votes.filter(Boolean)).toEqual([]);
    await server.send(guest, { type: 'vote_game', gameId: 'rummy' });
    expect(guest.last('error').message).toContain('regular lobby');
  });

  it('rotates reconnect keys, replaces a lingering socket and expires detached displays', async () => {
    const { server, host, tv, pair } = await setup();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now());
    await server.send(host, pair);
    const { resume } = tv.last('screen_paired');
    const next = player('Next');
    await server.send(next, { type: 'open_screen', resume });
    expect(tv.last('screen_end')).toBeDefined();
    const rotated = next.last('screen_paired').resume;
    expect(rotated).not.toBe(resume);
    const stale = player('Stale');
    await server.send(stale, { type: 'open_screen', resume });
    expect(stale.last('screen_view')).toBeUndefined();
    server.hub.handleDisconnect(next.socket);
    clock.mockReturnValue(Date.now() + 121000);
    const late = player('Late');
    await server.send(late, { type: 'open_screen', resume: rotated });
    expect(late.last('screen_code')).toBeDefined();
    expect(host.last('party_update').party.screens).toBe(0);
  });

  it('expires pairing codes and active displays even at a quiet table', async () => {
    const { server, host, tv, pair } = await setup();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 601000);
    await server.send(host, pair);
    expect(tv.last('screen_view')).toBeUndefined();
    const fresh = player('Other');
    await server.send(fresh, { type: 'open_screen' });
    await server.send(host, { ...pair, code: fresh.last('screen_code').code });
    clock.mockReturnValue(Date.now() + 14401000);
    await server.send(fresh, { type: 'ping' });
    expect(fresh.last('screen_end')).toBeDefined();
  });

  it('disconnects displays when a host leaves mid-match', async () => {
    const { server, host, guest, tv, pair } = await setup();
    await server.send(host, pair);
    await server.send(host, { type: 'start_game' });
    await server.send(host, { type: 'leave_room' });
    expect(tv.last('screen_end')).toBeDefined();
    expect(guest.last('room_update').room.party.screens).toBe(0);
  });

  it('limits paired displays per room, and clears a vote after disconnection', async () => {
    const { server, host, guest, tv, pair } = await setup();
    await server.send(host, pair);
    for (let i = 2; i <= 5; i++) {
      const receiver = player('Screen' + i);
      await server.send(receiver, { type: 'open_screen' });
      await server.send(host, { ...pair, code: receiver.last('screen_code').code });
      expect(!!receiver.last('screen_view')).toBe(i <= 4);
    }
    expect(host.last('error').message).toContain('Four screens');
    await server.send(guest, { type: 'vote_game', gameId: 'ludo' });
    expect(tv.last('screen_view').view.votes.filter(Boolean)).toEqual(['ludo']);
    server.hub.handleDisconnect(guest.socket);
    expect(tv.last('screen_view').view.votes.filter(Boolean)).toEqual([]);
  });
});

describe('TV controller presence', () => {
  it('only enables phones while a paired display is visible and connected', async () => {
    const server = startHub(), host = player('Host'), first = player('First'), second = player('Second');
    await server.send(host, { type: 'create_room', gameId: 'snakes' });
    const display = (receiver, visible) => server.send(receiver, {type: 'screen_visibility', visible});
    const pair = async (receiver, resume) => {
      await server.send(receiver, {type:'open_screen', resume});
      if (!resume) await server.send(host,{type:'pair_screen',code:receiver.last('screen_code').code});
    };
    const status = () => host.last('party_update').party.displaying;
    await pair(first);
    await display(host, true);
    expect(status()).toBe(false);
    await display(first, true);
    expect(status()).toBe(true);
    await pair(second);
    await display(second, true);
    await display(first, false);
    expect(status()).toBe(true);
    server.hub.handleDisconnect(second.socket);
    expect(status()).toBe(false);
    expect(host.last('party_update').party.screens).toBe(2);
    const fresh = player('Fresh');
    await pair(fresh,second.last('screen_paired').resume);
    expect(status()).toBe(false);
    await display(fresh, true);
    expect(status()).toBe(true);
    await server.send(host, {type:'stop_screens'});
    await display(first, true);
    expect(status()).toBe(false);
  });
});
