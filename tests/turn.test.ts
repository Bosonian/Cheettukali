import { afterEach, expect, it, vi } from 'vitest';
import { createTurnIssuer } from '../worker/turn.js';
import { VoiceHub } from '../worker/voice.js';
import { VoiceSession } from '../src/utils/voice.js';

const env = { TURN_ENABLED: 'true', TURN_KEY_ID: 'a'.repeat(32), TURN_KEY_API_TOKEN: 'test-key' };
const relay = {
  urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'],
  username: 'temporary',
  credential: 'ephemeral',
};
const ok = () =>
  Response.json(
    {
      iceServers: [
        { urls: ['stun:stun.cloudflare.com:3478'] },
        { ...relay, urls: [...relay.urls, 'turn:other.invalid'], extra: 'ignored' },
      ],
    },
    { status: 201 },
  );
const socket = () => ({}) as WebSocket;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('requires explicit enablement and two valid Worker bindings', () => {
  expect(createTurnIssuer({})).toBeUndefined();
  for (const bad of [{ TURN_ENABLED: 'false' }, { TURN_KEY_ID: 'invalid/' }, { TURN_KEY_API_TOKEN: '' }])
    expect(createTurnIssuer({ ...env, ...bad })).toBeUndefined();
});

it('issues scoped credentials once across concurrent requests, reusing for half their lifetime', async () => {
  vi.useFakeTimers();
  const api = vi.fn(ok);
  vi.stubGlobal('fetch', api);
  const issue = createTurnIssuer(env)!;
  const peer = socket();
  const pending = issue(peer);
  expect(issue(peer)).toBe(pending);
  expect(await pending).toEqual(relay);
  expect(api).toHaveBeenCalledWith(
    'https://rtc.live.cloudflare.com/v1/turn/keys/' + env.TURN_KEY_ID + '/credentials/generate-ice-servers',
    expect.objectContaining({
      method: 'POST',
      redirect: 'manual',
      body: JSON.stringify({ ttl: 7200 }),
      signal: expect.any(AbortSignal),
      headers: { Authorization: 'Bearer test-key', 'Content-Type': 'application/json' },
    }),
  );
  expect(await issue(peer)).toEqual(relay);
  expect(api).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(3600000);
  expect(await issue(peer)).toEqual(relay);
  expect(api).toHaveBeenCalledTimes(2);
});

it('limits new credentials across sockets and resets the per-hub budget', async () => {
  vi.useFakeTimers();
  const api = vi.fn(ok);
  vi.stubGlobal('fetch', api);
  const issue = createTurnIssuer(env)!;
  for (let i = 0; i < 60; i++) await issue(socket());
  expect(await issue(socket())).toBeUndefined();
  expect(api).toHaveBeenCalledTimes(60);
  vi.advanceTimersByTime(60000);
  expect(await issue(socket())).toEqual(relay);
});

it.each([
  () => Promise.reject(new Error('offline')),
  () => Response.redirect('https://other.invalid/', 307),
  () => new Response(null, { status: 429 }),
  () => new Response('invalid json'),
  () => Response.json({ iceServers: [{ ...relay, urls: ['turn:other.invalid'] }] }),
  () => Response.json({ iceServers: [{ ...relay, credential: '' }] }),
])('falls back to direct calls and backs off after credential failure %#', async (failure) => {
  vi.useFakeTimers();
  const api = vi.fn().mockImplementationOnce(failure).mockImplementation(ok);
  vi.stubGlobal('fetch', api);
  const issue = createTurnIssuer(env)!;
  const peer = socket();
  expect(await issue(peer)).toBeUndefined();
  expect(await issue(peer)).toBeUndefined();
  expect(api).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(30000);
  expect(await issue(peer)).toEqual(relay);
});

it('discards late credentials after leaving and keeps legacy players on direct connections', async () => {
  const send = vi.fn();
  const room = {},
    host = socket(),
    guest = socket(),
    legacy = socket();
  let resolve!: (value: typeof relay) => void;
  const pending = new Promise<typeof relay>((done) => {
    resolve = done;
  });
  const issue = vi.fn((_socket: WebSocket) => pending);
  const calls = new VoiceHub(send, issue);
  const join = { type: 'voice_join', supportsTurn: true } as const;
  calls.handle(room, host, 'a', true, join);
  expect(issue).not.toHaveBeenCalled();
  calls.handle(room, guest, 'b', false, join);
  calls.handle(room, guest, 'b', false, join);
  calls.handle(room, host, 'a', true, { type: 'voice_mute', muted: false });
  expect(send.mock.calls.at(-1)?.[1].members).toHaveLength(1);
  calls.leave(guest);
  send.mockClear();
  resolve(relay);
  await new Promise((done) => setTimeout(done, 0));
  expect(send).not.toHaveBeenCalled();
  calls.handle(room, legacy, 'c', false, { type: 'voice_join' });
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  expect(issue.mock.calls.map(([target]) => target).includes(legacy)).toBe(false);
  expect(send.mock.calls[0][1].turn).toEqual(relay);
  expect(send.mock.calls[1][1].turn).toBeUndefined();
});

it('retries STUN alone if a browser rejects a TURN configuration and keeps credentials out of the UI', () => {
  const configs: RTCConfiguration[] = [];
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('location', { hostname: 'turup.app' });
  vi.stubGlobal('document', { body: { append() {} }, createElement: () => ({ remove() {}, pause() {} }) });
  vi.stubGlobal(
    'RTCPeerConnection',
    class {
      constructor(config: RTCConfiguration) {
        configs.push(config);
        if (config.iceServers?.includes(relay)) throw new Error('unsupported transport');
      }
      close() {}
    },
  );
  const render = vi.fn();
  const session = new VoiceSession('self', () => true, render);
  session.join();
  session.receive({
    type: 'voice_roster',
    turn: relay,
    members: [
      { playerId: 'self', id: 'z', muted: true },
      { playerId: 'friend', id: 'a', muted: true },
    ],
  });
  expect(configs.map((c) => c.iceServers)).toEqual([
    [{ urls: 'stun:stun.cloudflare.com:3478' }, relay],
    [{ urls: 'stun:stun.cloudflare.com:3478' }],
  ]);
  expect(JSON.stringify(render.mock.calls)).not.toContain(relay.credential);
  session.leave();
});

it('introduces concurrent joins once and keeps direct voice available through a provider outage', async () => {
  const request = vi.fn(async () => new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', request);
  const send = vi.fn();
  const calls = new VoiceHub(send, createTurnIssuer(env));
  const room = {};
  const peers = [socket(), socket(), socket()];
  for (const [index, peer] of peers.entries()) {
    calls.handle(room, peer, String(index), index === 0, { type: 'voice_join', supportsTurn: true });
  }
  await vi.waitFor(() => expect(send.mock.calls.at(-1)?.[1].members).toHaveLength(3));
  expect(request).toHaveBeenCalledTimes(3);
  const complete = send.mock.calls.filter(([, event]) => event.members.length === 3);
  expect(complete).toHaveLength(3);
  expect(new Set(complete.map(([peer]) => peer)).size).toBe(3);
  for (const [, event] of complete) expect(event.turn).toBeUndefined();
});
