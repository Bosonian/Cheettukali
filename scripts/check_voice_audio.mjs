// Optional Linux QA runner. Use node --import tsx scripts/check_voice_audio.mjs with
// NODE_PATH pointing to a temporary installation of @roamhq/wrtc. Synthetic audio only.
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { VoiceSession } from '../src/utils/voice.ts';
import { setTimeout as sleep } from 'node:timers/promises';
const wrtc = createRequire(import.meta.url)('@roamhq/wrtc');
const { RTCAudioSink, RTCAudioSource } = wrtc.nonstandard;
const source = new RTCAudioSource();
const sinks = [];
const controllers = [];
const clients = [];
const output = new Map();
globalThis.window = globalThis;
globalThis.location = { hostname: '127.0.0.1' };
// Optional isolated coturn fixture. Require the app to pass the relay through
// from the roster and prohibit direct candidates in this test process only.
const relayOnly = process.env.VOICE_TEST_RELAY === '1';
const relay = {
  urls: ['turn:127.0.0.1:34789?transport=udp'],
  username: 'local-qa',
  credential: process.env.VOICE_TEST_PASSWORD,
};
if (relayOnly && !relay.credential) throw Error('Set VOICE_TEST_PASSWORD for local coturn');
globalThis.RTCPeerConnection = relayOnly
  ? class extends wrtc.RTCPeerConnection {
      constructor(config) {
        if (!config.iceServers.includes(relay)) throw Error('Missing relay');
        super({ ...config, iceTransportPolicy: 'relay' });
      }
    }
  : wrtc.RTCPeerConnection;
globalThis.MediaStream = wrtc.MediaStream;
globalThis.document = {
  body: { append() {} },
  createElement() {
    return {
      remove() {},
      pause() {},
      play() {
        // Browser play() is idempotent. Unlocking playback on a mic tap
        // must not count the same receiving track twice.
        const track = this.srcObject.getAudioTracks()[0];
        if (this.playing === track) return Promise.resolve();
        this.playing = track;
        const sink = new RTCAudioSink(track);
        sinks.push(sink);
        sink.ondata = ({ samples }) => {
          if (samples.some((n) => Math.abs(n) > 100)) output.set(sink, (output.get(sink) ?? 0) + 1);
        };
        return Promise.resolve();
      },
    };
  },
};
Object.defineProperty(navigator, 'mediaDevices', {
  value: {
    async getUserMedia() {
      return new MediaStream([source.createTrack()]);
    },
  },
});
async function waitFor(fn, what) {
  for (let i = 0; i < 200; i++) {
    if (fn()) return;
    await sleep(100);
  }
  throw Error('Timed out waiting for ' + what);
}
async function seat(roomCode) {
  const socket = new WebSocket('ws://127.0.0.1:3000/ws');
  clients.push(socket);
  const send = (message) => {
    socket.send(JSON.stringify(message));
    return true;
  };
  const participant = {};
  socket.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.type === 'joined') {
      participant.room = msg.room.roomCode;
      participant.call = new VoiceSession(msg.playerId, send, (v) => (participant.view = v));
      controllers.push(participant);
    }
    if (relayOnly && msg.type === 'voice_roster') msg.turn = relay;
    if (msg.type.startsWith('voice_')) participant.call.receive(msg);
  };
  await waitFor(() => socket.readyState === 1, 'websocket');
  send({
    type: roomCode ? 'join_room' : 'create_room',
    roomCode,
    gameId: 'bluff',
    playerName: 'QA',
    clientToken: randomUUID(),
  });
  await waitFor(() => participant.call, 'room');
  participant.call.join();
  await waitFor(() => participant.view?.joined, 'voice roster');
  return participant;
}
try {
  const a = await seat();
  const count = Number(process.env.VOICE_PLAYERS ?? 2);
  if (count > 4) clients[0].send(JSON.stringify({ type: 'update_settings', seatCount: count }));
  await seat(a.room);
  for (let i = 2; i < count; i++) await seat(a.room);
  await waitFor(
    () =>
      controllers.every(
        ({ view }) => view.peers.length === count - 1 && view.peers.every((p) => p.state === 'Connected'),
      ),
    'connected audio mesh',
  );
  console.log(
    count,
    'independent game sockets connected over native WebRTC',
    relayOnly ? '(forced local TURN)' : '(direct)',
  );
  for (const person of controllers) await person.call.toggleMic();
  const samples = Int16Array.from({ length: 480 }, (_, i) => Math.round(Math.sin((Math.PI * i) / 48) * 8000));
  const timer = setInterval(
    () =>
      source.onData({ samples, sampleRate: 48000, bitsPerSample: 16, channelCount: 1, numberOfFrames: 480 }),
    10,
  );
  await waitFor(
    () => output.size === count * (count - 1) && [...output.values()].every((frames) => frames > 5),
    'decoded sound at every receiver',
  );
  clearInterval(timer);
  console.log(output.size, 'directed streams received non-silent decoded audio');
  for (const person of controllers) person.call.leave();
  if (controllers.some((p) => p.view.speaking || p.view.joined)) throw Error('cleanup');
  process.exitCode = 0;
} catch (error) {
  console.error(
    error.message,
    controllers.map((p) => p.view?.peers.map((m) => m.state)),
  );
  process.exitCode = 1;
} finally {
  for (const sink of sinks) sink.stop();
  for (const socket of clients) socket.close();
  process.exit(process.exitCode);
}
