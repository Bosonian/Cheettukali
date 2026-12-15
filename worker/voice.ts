import type { VoiceCommand, VoiceEvent, VoiceMember } from '../shared/voice.js';

// Memory only. Never copy signalling, microphone state or bans into persisted game snapshots.
type Participant = VoiceMember & { socket: WebSocket; signals: Set<string> };
type Call = { participants: Map<WebSocket, Participant>; removed: Set<string> };

export class VoiceHub {
  private calls = new WeakMap<object, Call>();
  private sessions = new WeakMap<WebSocket, Call>();
  private limits = new WeakMap<WebSocket, { since: number; count: number }>();

  constructor(private send: (ws: WebSocket, event: VoiceEvent) => void) {}

  private announce(call: Call) {
    const members = Array.from(call.participants.values(), ({ playerId, id, muted }) => ({
      playerId,
      id,
      muted,
    }));
    for (const socket of call.participants.keys()) this.send(socket, { type: 'voice_roster', members });
  }

  leave(socket: WebSocket) {
    const call = this.sessions.get(socket);
    if (!call) return;
    const id = call.participants.get(socket)?.id;
    this.sessions.delete(socket);
    call.participants.delete(socket);
    if (id) for (const other of call.participants.values()) other.signals.delete(id);
    this.announce(call);
  }

  handle(room: object, socket: WebSocket, playerId: string, host: boolean, cmd: VoiceCommand) {
    if (cmd.type === 'voice_leave') return this.leave(socket);
    const now = Date.now();
    const limit = this.limits.get(socket);
    if (!limit || now - limit.since > 10000) this.limits.set(socket, { since: now, count: 1 });
    else if (++limit.count > 24) return;
    let call = this.calls.get(room);
    if (cmd.type === 'voice_join') {
      if (!call) {
        call = { participants: new Map(), removed: new Set() };
        this.calls.set(room, call);
      }
      if (call.removed.has(playerId)) return this.send(socket, { type: 'voice_removed' });
      if (call.participants.has(socket) || call.participants.size >= 6) return;
      this.leave(socket);
      this.sessions.set(socket, call);
      call.participants.set(socket, {
        playerId,
        socket,
        id: crypto.randomUUID(),
        muted: true,
        signals: new Set(),
      });
      this.announce(call);
      return;
    }

    const sender = call?.participants.get(socket);
    if (!call || !sender || sender.playerId !== playerId) return;
    if (cmd.type === 'voice_mute') {
      if (typeof cmd.muted === 'boolean' && sender.muted !== cmd.muted) {
        sender.muted = cmd.muted;
        this.announce(call);
      }
      return;
    }
    const target = Array.from(call.participants.values()).find((p) => p.id === cmd.to);
    if (!target || target === sender) return;
    if (cmd.type === 'voice_remove') {
      if (!host) return;
      call.removed.add(target.playerId);
      this.leave(target.socket);
      this.send(target.socket, { type: 'voice_removed' });
      return;
    }

    // One non-trickle audio offer and answer per pair, in server-assigned order.
    const expected = sender.id < target.id ? 'offer' : 'answer';
    const data = cmd.description;
    if (
      sender.signals.has(target.id) ||
      !data ||
      data.type !== expected ||
      (expected === 'answer' && !target.signals.has(sender.id))
    )
      return;
    const sdp = data.sdp;
    if (
      typeof sdp !== 'string' ||
      sdp.length > 10000 ||
      !sdp.startsWith('v=0') ||
      !/^m=audio /m.test(sdp) ||
      sdp.match(/^m=/gm)?.length !== 1
    )
      return;
    sender.signals.add(target.id);
    this.send(target.socket, {
      type: 'voice_signal',
      from: sender.id,
      to: target.id,
      description: { type: expected, sdp },
    });
  }
}
