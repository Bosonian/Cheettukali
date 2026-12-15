import type { VoiceCommand, VoiceEvent, VoiceMember, TurnServer } from '../../shared/voice.js';

type Link = {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  state: string;
  timer: number;
  gatherMs: number;
  sender?: RTCRtpSender;
  needsPlay?: boolean;
};
export type VoiceView = {
  joined: boolean;
  joining: boolean;
  speaking: boolean;
  requesting: boolean;
  deaf: boolean;
  error: string;
  needsPlay: boolean;
  peers: (VoiceMember & { state: string; silent: boolean; blocked: boolean })[];
};
export const initialVoice: VoiceView = {
  joined: false,
  joining: false,
  speaking: false,
  requesting: false,
  deaf: false,
  error: '',
  needsPlay: false,
  peers: [],
};

// WebRTC prefers direct paths. Only the peer connection needs its temporary TURN credentials.
export class VoiceSession {
  private id = '';
  private members: VoiceMember[] = [];
  private peers = new Map<string, Link>();
  private silent = new Set<string>();
  private blocked = new Set<string>();
  private mic?: MediaStreamTrack;
  private pending = false;
  private deaf = false;
  private waiting = false;
  private timeout = 0;
  private generation = 0;
  private error = '';

  constructor(
    private player: string,
    private send: (cmd: VoiceCommand) => boolean,
    private render: (v: VoiceView) => void,
  ) {}

  private refresh = () => {
    this.render({
      joined: !!this.id,
      joining: this.waiting,
      speaking: !!this.mic,
      requesting: this.pending,
      deaf: this.deaf,
      error: this.error,
      needsPlay: [...this.peers.values()].some((p) => p.needsPlay),
      peers: this.members
        .filter((m) => m.id !== this.id)
        .map((m) => ({
          ...m,
          state: this.peers.get(m.id)?.state ?? 'Connecting',
          silent: this.silent.has(m.playerId),
          blocked: this.blocked.has(m.playerId),
        })),
    });
  };

  join() {
    if (this.id || this.waiting) return;
    this.error = '';
    this.waiting = true;
    this.refresh();
    this.timeout = window.setTimeout(() => this.leave('Voice didn’t connect. You can still play.'), 10000);
    if (!this.send({ type: 'voice_join', supportsTurn: true })) this.leave('Reconnect to the table first.');
  }

  leave(message = '', notify = true) {
    clearTimeout(this.timeout);
    if (notify && (this.id || this.waiting)) this.send({ type: 'voice_leave' });
    this.generation++;
    this.pending = this.waiting = this.deaf = false;
    this.id = '';
    this.members = [];
    this.stopTrack();
    for (const id of this.peers.keys()) this.closePeer(id);
    this.error = message;
    this.refresh();
  }

  private stopTrack() {
    if (this.mic) {
      this.mic.onended = null;
      this.mic.stop();
      this.mic = undefined;
    }
  }

  private async setMic(link: Link) {
    if (!link.sender) return;
    try {
      await link.sender.replaceTrack(this.mic ?? null);
    } catch {
      if (link.pc.signalingState !== 'closed') this.failed(link);
    }
  }

  async toggleMic() {
    if (!this.id || this.pending) return;
    this.error = '';
    if (this.mic) {
      this.stopTrack();
      for (const peer of this.peers.values()) void this.setMic(peer);
      this.send({ type: 'voice_mute', muted: true });
      this.refresh();
      return;
    }
    const generation = this.generation;
    this.pending = true;
    this.refresh();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (generation !== this.generation) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const mic = stream.getAudioTracks()[0];
      if (!mic || mic.readyState !== 'live') {
        stream.getTracks().forEach((track) => track.stop());
        throw Error();
      }
      this.mic = mic;
      mic.onended = () => this.leave('Microphone access ended. Join again when ready.');
      for (const peer of this.peers.values()) void this.setMic(peer);
      this.send({ type: 'voice_mute', muted: false });
    } catch {
      if (generation === this.generation)
        this.error = 'Microphone unavailable. Check your browser permissions or keep listening.';
    } finally {
      if (generation === this.generation) {
        this.pending = false;
        this.refresh();
      }
    }
  }

  private closePeer(id: string) {
    const link = this.peers.get(id);
    if (!link) return;
    this.peers.delete(id);
    clearTimeout(link.timer);
    link.audio.pause();
    link.audio.srcObject = null;
    link.audio.remove();
    link.pc.ontrack = link.pc.onconnectionstatechange = null;
    link.pc.close();
  }

  private failed(link: Link) {
    link.state = 'Couldn’t connect';
    link.audio.pause();
    link.pc.close();
    clearTimeout(link.timer);
    this.refresh();
  }

  private async play(link: Link) {
    if (!link.audio.srcObject) return;
    try {
      await link.audio.play();
      link.needsPlay = false;
    } catch {
      link.needsPlay = true;
    }
    this.refresh();
  }

  playAll() {
    for (const link of this.peers.values()) void this.play(link);
  }
  toggleSound(playerId?: string) {
    if (!playerId) this.deaf = !this.deaf;
    else if (this.silent.has(playerId)) this.silent.delete(playerId);
    else this.silent.add(playerId);
    for (const m of this.members) {
      const link = this.peers.get(m.id);
      if (link) link.audio.muted = this.deaf || this.silent.has(m.playerId);
    }
    this.refresh();
  }

  block(member: VoiceMember) {
    this.blocked.add(member.playerId);
    this.closePeer(member.id);
    this.refresh();
  }
  remove(to: string) {
    this.send({ type: 'voice_remove', to });
  }

  receive = (event: VoiceEvent) => {
    if (!this.id && !this.waiting) return;
    if (event.type === 'voice_removed') {
      this.leave('The host has removed your voice access.', false);
      return;
    }
    if (event.type === 'voice_signal') {
      const link = this.peers.get(event.from);
      if (link && event.to === this.id) void this.apply(link, event.from, event.description);
      return;
    }
    const mine = event.members.find((m) => m.playerId === this.player);
    if (!mine) return this.leave('Voice session ended.', false);
    clearTimeout(this.timeout);
    this.waiting = false;
    this.id = mine.id;
    this.members = event.members;
    for (const id of this.peers.keys()) if (!this.members.some((m) => m.id === id)) this.closePeer(id);
    for (const m of this.members) {
      if (m.id === this.id || this.peers.has(m.id) || this.blocked.has(m.playerId)) continue;
      try {
        this.connect(m, event.turn);
      } catch {
        this.error = 'Voice is unavailable in this browser.';
      }
    }
    this.refresh();
  };

  private connect(member: VoiceMember, turn?: TurnServer) {
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    const direct = local ? [] : [{ urls: 'stun:stun.cloudflare.com:3478' }];
    let pc: RTCPeerConnection;
    try {
      pc = new RTCPeerConnection({ iceServers: turn ? [...direct, turn] : direct });
    } catch (error) {
      // Some browser engines reject an unsupported TURN transport at construction.
      if (!turn) throw error;
      pc = new RTCPeerConnection({ iceServers: direct });
    }
    const audio = document.createElement('audio');
    audio.autoplay = true;
    audio.hidden = true;
    audio.muted = this.deaf || this.silent.has(member.playerId);
    document.body.append(audio);
    const link: Link = {
      pc,
      audio,
      state: 'Connecting',
      timer: window.setTimeout(() => this.failed(link), 20000),
      gatherMs: turn ? 6000 : 3500,
    };
    this.peers.set(member.id, link);
    pc.ontrack = ({ track }) => {
      if (track.kind !== 'audio') return;
      audio.srcObject = new MediaStream([track]);
      void this.play(link);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') return this.failed(link);
      if (pc.connectionState === 'connected') {
        clearTimeout(link.timer);
        link.state = 'Connected';
      }
      if (pc.connectionState === 'disconnected') link.state = 'Interrupted';
      this.refresh();
    };
    if (this.id < member.id) void this.apply(link, member.id);
  }

  // Wait for candidates before sending one audio-only description in each direction.
  private async apply(link: Link, to: string, remote?: RTCSessionDescriptionInit) {
    const { pc } = link;
    try {
      if (remote) await pc.setRemoteDescription(remote);
      if (remote?.type === 'answer') return;
      const transceiver = remote ? pc.getTransceivers()[0] : pc.addTransceiver('audio');
      transceiver.direction = 'sendrecv';
      link.sender = transceiver.sender;
      await this.setMic(link);
      await pc.setLocalDescription(remote ? await pc.createAnswer() : await pc.createOffer());
      if (pc.iceGatheringState !== 'complete') {
        await new Promise<void>((resolve) => {
          const finish = () => {
            clearTimeout(timer);
            pc.onicegatheringstatechange = null;
            resolve();
          };
          // TLS relay candidates can take longer on restricted networks.
          const timer = window.setTimeout(finish, link.gatherMs);
          pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === 'complete') finish();
          };
        });
      }
      if (this.peers.get(to) !== link || pc.signalingState === 'closed') return;
      const description = pc.localDescription;
      if (
        !description ||
        description.sdp.length > 10000 ||
        !this.send({
          type: 'voice_signal',
          to,
          description: { type: remote ? 'answer' : 'offer', sdp: description.sdp },
        })
      )
        this.failed(link);
    } catch {
      if (this.peers.get(to) === link) this.failed(link);
    }
  }
}
