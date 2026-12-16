import type { VoiceCommand, VoiceEvent, VoiceMember, TurnServer } from '../shared/voice.js';

// Memory only. Never copy signalling, microphone state or bans into persisted game snapshots.
type Participant = VoiceMember & {
  socket: WebSocket;
  signals: Set<string>;
  ready: boolean;
  supportsTurn: boolean;
};
type Call = {
  count: number;
  publish: (count: number) => void;
  participants: Map<WebSocket, Participant>;
  removed: Set<string>;
};

export class VoiceHub<Room extends object = object> {
  private calls = new WeakMap<object, Call>();
  private sessions = new WeakMap<WebSocket, Call>();
  private limits = new WeakMap<WebSocket, { since: number; count: number }>();

  constructor(
    private send: (ws: WebSocket, event: VoiceEvent) => void,
    private turn?: (socket: WebSocket) => Promise<TurnServer | undefined>,
    private onCount?: (room: Room, count: number) => void,
  ) {}

  count(room: Room) {
    return this.calls.get(room)?.count ?? 0;
  }

  private announce(call: Call, servers?: Map<Participant, TurnServer | undefined>) {
    const ready = [...call.participants.values()].filter((p) => p.ready);
    if (ready.length !== call.count) {
      call.count = ready.length;
      call.publish(call.count);
    }
    const members = ready.map(({ playerId, id, muted }) => ({ playerId, id, muted }));
    for (const participant of ready) {
      // Never include credentials in a shared member record.
      const turn = ready.length > 1 && servers?.get(participant);
      this.send(participant.socket, { type: 'voice_roster', members, ...(turn ? { turn } : {}) });
    }
  }

  private async prepare(call: Call, joining: Participant) {
    // The first player can listen immediately. Only fetch when a pair can connect.
    // Wait before advertising a new peer so even the first offer can carry relay candidates.
    const servers = new Map<Participant, TurnServer | undefined>();
    await Promise.all(
      [...call.participants.values()].map(async (p) => {
        if (p.supportsTurn) servers.set(p, await this.turn?.(p.socket));
      }),
    );
    // A socket may have left, been replaced or joined again during the fetch.
    if (call.participants.get(joining.socket) !== joining) return;
    joining.ready = true;
    this.announce(call, servers);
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

  handle(room: Room, socket: WebSocket, playerId: string, host: boolean, cmd: VoiceCommand) {
    if (cmd.type === 'voice_leave') return this.leave(socket);
    const now = Date.now();
    const limit = this.limits.get(socket);
    if (!limit || now - limit.since > 10000) this.limits.set(socket, { since: now, count: 1 });
    else if (++limit.count > 24) return;
    let call = this.calls.get(room);
    if (cmd.type === 'voice_join') {
      if (!call) {
        call = {
          participants: new Map(),
          removed: new Set(),
          count: 0,
          publish: (count) => this.onCount?.(room, count),
        };
        this.calls.set(room, call);
      }
      if (call.removed.has(playerId)) return this.send(socket, { type: 'voice_removed' });
      if (call.participants.has(socket) || call.participants.size >= 6) return;
      this.leave(socket);
      this.sessions.set(socket, call);
      const participant: Participant = {
        ready: !this.turn || call.participants.size === 0,
        supportsTurn: cmd.supportsTurn === true,
        playerId,
        socket,
        id: crypto.randomUUID(),
        muted: true,
        signals: new Set(),
      };
      call.participants.set(socket, participant);
      if (participant.ready) this.announce(call);
      else void this.prepare(call, participant);
      return;
    }

    const sender = call?.participants.get(socket);
    if (!call || !sender?.ready || sender.playerId !== playerId) return;
    if (cmd.type === 'voice_mute') {
      if (typeof cmd.muted === 'boolean' && sender.muted !== cmd.muted) {
        sender.muted = cmd.muted;
        this.announce(call);
      }
      return;
    }
    const target = Array.from(call.participants.values()).find((p) => p.id === cmd.to);
    if (!target?.ready || target === sender) return;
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
