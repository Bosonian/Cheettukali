import { afterEach, expect, it, vi } from 'vitest';
import { VoiceSession, type VoiceView } from '../src/utils/voice.js';

afterEach(() => {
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

  call.leave();
});
