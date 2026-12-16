import { afterEach, expect, it, vi } from 'vitest';
import { VoiceSession, type VoiceView } from '../src/utils/voice.js';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('stops late microphone grants after a player has already left', async () => {
  const stop = vi.fn();
  const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop }] }));
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.stubGlobal('window', globalThis);
  const send = vi.fn(() => true);
  const call = new VoiceSession('p', send, () => {});
  call.join();
  call.receive({ type: 'voice_roster', members: [{ id: 'one', playerId: 'p', muted: true }] });
  expect(getUserMedia).not.toHaveBeenCalled();
  const pending = call.toggleMic();
  call.leave();
  await pending;
  expect(stop).toHaveBeenCalledOnce();
  expect(send).not.toHaveBeenCalledWith({ type: 'voice_mute', muted: false });
});

it('reconnects non-connected peers after microphone grant, attaches stream, and unlocks playback', async () => {
  const track = { kind: 'audio', readyState: 'live', stop: vi.fn(), onended: null };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  const audios: {
    hidden?: boolean;
    playsInline?: boolean;
    autoplay?: boolean;
    muted?: boolean;
    srcObject?: unknown;
    style: Record<string, string>;
    attrs: Record<string, string>;
    setAttribute(k: string, v: string): void;
    play: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
  }[] = [];
  const transceivers: { args: unknown[]; setStreams: ReturnType<typeof vi.fn>; replaceTrack: ReturnType<typeof vi.fn> }[] = [];
  const pcs: {
    iceGatheringState: string;
    signalingState: string;
    connectionState: string;
    iceConnectionState: string;
    localDescription: { type: string; sdp: string };
    ontrack: ((e: { track: unknown; streams: unknown[] }) => void) | null;
    oniceconnectionstatechange: (() => void) | null;
    onconnectionstatechange: (() => void) | null;
    onicegatheringstatechange: (() => void) | null;
    onicecandidate: ((e: { candidate: unknown }) => void) | null;
    addTransceiver(trackOrKind: unknown, init?: unknown): unknown;
    createOffer(): Promise<{ type: string; sdp: string }>;
    setLocalDescription(d: unknown): Promise<void>;
    close(): void;
  }[] = [];

  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('location', { hostname: 'turup.app' });
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn(async () => stream) } });
  vi.stubGlobal('document', {
    body: { append: vi.fn() },
    createElement: () => {
      const a = {
        style: {} as Record<string, string>,
        attrs: {} as Record<string, string>,
        setAttribute(k: string, v: string) {
          this.attrs[k] = v;
        },
        play: vi.fn(async () => {}),
        pause: vi.fn(),
        remove: vi.fn(),
      };
      audios.push(a);
      return a;
    },
  });
  vi.stubGlobal(
    'RTCPeerConnection',
    class {
      iceGatheringState = 'complete';
      signalingState = 'stable';
      connectionState = 'new';
      iceConnectionState = 'new';
      localDescription = { type: 'offer', sdp: 'v=0\r\nm=audio 9\r\n' };
      ontrack = null;
      oniceconnectionstatechange = null;
      onconnectionstatechange = null;
      onicegatheringstatechange = null;
      onicecandidate = null;
      constructor() {
        pcs.push(this);
      }
      addTransceiver(trackOrKind: unknown, init?: unknown) {
        const sender = { replaceTrack: vi.fn(async () => {}), setStreams: vi.fn() };
        transceivers.push({ args: [trackOrKind, init], setStreams: sender.setStreams, replaceTrack: sender.replaceTrack });
        return { sender };
      }
      getTransceivers() {
        return [];
      }
      async createOffer() {
        return this.localDescription;
      }
      async setLocalDescription() {}
      close() {
        this.signalingState = 'closed';
      }
    },
  );

  const sent: unknown[] = [];
  let latest!: VoiceView;
  const call = new VoiceSession(
    'self',
    (cmd) => {
      sent.push(cmd);
      return true;
    },
    (v) => {
      latest = v;
    },
  );

  call.join();
  call.receive({
    type: 'voice_roster',
    members: [
      { playerId: 'self', id: 'a-old', muted: true },
      { playerId: 'friend', id: 'z-peer', muted: true },
    ],
  });

  expect(audios[0].hidden).toBeUndefined();
  expect(audios[0].attrs.playsinline).toBe('');

  // Simulated blocked autoplay prior to user gesture
  audios[0].play.mockRejectedValueOnce(new Error('NotAllowedError'));
  pcs[0].ontrack?.({ track: { kind: 'audio' }, streams: [{ id: 'remote-stream' }] });
  await Promise.resolve();
  expect(latest.needsPlay).toBe(true);

  await call.toggleMic();
  // Tapping toggleMic unlocked audio playback and triggered reconnect since peer wasn't Connected
  expect(audios[0].play).toHaveBeenCalledTimes(2);
  expect(sent).toContainEqual({ type: 'voice_leave' });
  expect(sent.filter((c) => (c as { type: string }).type === 'voice_join')).toHaveLength(2);
  expect(latest.joined).toBe(true);

  // Stale roster from old session is ignored
  call.receive({
    type: 'voice_roster',
    members: [
      { playerId: 'self', id: 'a-old', muted: true },
      { playerId: 'friend', id: 'z-peer', muted: true },
    ],
  });
  expect(pcs).toHaveLength(1);

  // Fresh roster connects with live mic track + stream and unmutes on server
  call.receive({
    type: 'voice_roster',
    members: [
      { playerId: 'self', id: 'a-new', muted: true },
      { playerId: 'friend', id: 'z-peer', muted: true },
    ],
  });
  expect(pcs).toHaveLength(2);
  expect(transceivers[1].args).toEqual([track, { direction: 'sendrecv', streams: [stream] }]);
  expect(sent).toContainEqual({ type: 'voice_mute', muted: false });

  // ICE connection state 'connected' marks peer Connected
  pcs[1].iceConnectionState = 'connected';
  pcs[1].oniceconnectionstatechange?.();
  expect(latest.peers[0].state).toBe('Connected');


  // A short interruption recovers in place. A sustained loss retries once,
  // and a player can still stop capture while waiting for the new roster.
  vi.useFakeTimers();
  const change = (state: string) => {
    pcs[1].iceConnectionState = state;
    pcs[1].oniceconnectionstatechange?.();
  };
  change('disconnected');
  vi.advanceTimersByTime(2000);
  change('connected');
  vi.advanceTimersByTime(4000);
  expect(latest.joining).toBe(false);
  change('disconnected');
  vi.advanceTimersByTime(5000);
  expect(latest.joining).toBe(true);
  expect(latest.speaking).toBe(true);
  await call.toggleMic();
  expect(track.stop).toHaveBeenCalledOnce();
  expect(latest.speaking).toBe(false);
  call.useNearbyPhone();
  expect(latest).toMatchObject({ nearby: true, joined: false, speaking: false });
  const before = sent.length;
  vi.advanceTimersByTime(60000);
  expect(sent).toHaveLength(before);
  call.join();
  expect(latest).toMatchObject({ nearby: false, joining: true, speaking: false });
  call.leave();
});

it('reports non-PII live WebRTC stats in inspect() without leaking IP addresses', async () => {
  const track = { kind: 'audio', readyState: 'live', enabled: true, muted: false, stop: vi.fn(), onended: null };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('location', { hostname: 'turup.app' });
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn(async () => stream) } });
  vi.stubGlobal('document', {
    body: { append: vi.fn() },
    createElement: () => ({
      style: {},
      paused: false,
      muted: false,
      setAttribute() {},
      play: vi.fn(async () => {}),
      pause: vi.fn(),
      remove: vi.fn(),
    }),
  });
  const statsMap = new Map<string, Record<string, unknown>>([
    ['lc1', { type: 'local-candidate', candidateType: 'host', address: '192.168.1.42', port: 54321 }],
    ['rc1', { type: 'remote-candidate', candidateType: 'srflx', address: '203.0.113.9', port: 40000 }],
    ['pair1', { type: 'candidate-pair', id: 'pair1', localCandidateId: 'lc1', remoteCandidateId: 'rc1', nominated: true, state: 'succeeded' }],
    ['tr1', { type: 'transport', selectedCandidatePairId: 'pair1' }],
    ['out1', { type: 'outbound-rtp', kind: 'audio', packetsSent: 42, bytesSent: 3360 }],
    ['in1', { type: 'inbound-rtp', kind: 'audio', packetsReceived: 30, bytesReceived: 2400 }],
  ]);
  vi.stubGlobal(
    'RTCPeerConnection',
    class {
      iceGatheringState = 'complete';
      signalingState = 'stable';
      connectionState = 'connected';
      iceConnectionState = 'connected';
      localDescription = { type: 'offer', sdp: 'v=0\r\nm=audio 9\r\n' };
      ontrack: ((e: { track: unknown; streams: unknown[] }) => void) | null = null;
      addTransceiver() {
        return { sender: { replaceTrack: vi.fn(async () => {}), setStreams: vi.fn() } };
      }
      async createOffer() {
        return this.localDescription;
      }
      async setLocalDescription() {}
      async getStats() {
        return statsMap;
      }
      close() {}
    },
  );

  const call = new VoiceSession('self', () => true, () => {});
  call.join();
  call.receive({
    type: 'voice_roster',
    members: [
      { playerId: 'self', id: 'a-self', muted: true },
      { playerId: 'friend', id: 'z-friend', muted: false },
    ],
  });
  await Promise.resolve();
  const lines = await call.inspect();
  expect(lines[0]).toBe('mic: off');
  expect(lines[1]).toContain('cand=L(1/0/0) R(0/1/0)');
  expect(lines[1]).toContain('pair=host->srflx');
  expect(lines[1]).toContain('tx=42/3360B rx=30/2400B');
  expect(lines.join('\n')).not.toContain('192.168.1.42');
  expect(lines.join('\n')).not.toContain('203.0.113.9');
  call.leave();
});
