import { features } from '../../shared/features.js';
import { prepareFeedbackGuard } from './feedback.js';
import { checkEcho, type EchoResult } from './echo.js';
import type { VoiceCommand, VoiceEvent, VoiceMember, TurnServer } from '../../shared/voice.js';

type Link = {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  state: string;
  timer: number;
  gatherMs: number;
  sender?: RTCRtpSender;
  needsPlay?: boolean;
  sigSent?: 'offer' | 'answer';
  sigRecv?: RTCSdpType;
  sdpLen?: number;
  lastErr?: string;
};
export type VoiceView = {
  joined: boolean;
  joining: boolean;
  feedback: boolean;
  nearby: boolean;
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
  feedback: false,
  nearby: false,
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
  private guard?: ReturnType<typeof prepareFeedbackGuard>;
  private feedback = false;
  private mic?: MediaStreamTrack;
  private micStream?: MediaStream;
  private staleId = '';
  private pending = false;
  private deaf = false;
  private waiting = false;
  private nearby = false;
  private timeout = 0;
  private generation = 0;
  private recovery = 0;
  private lastRecovery = -Infinity;
  private error = '';

  constructor(
    private player: string,
    private send: (cmd: VoiceCommand) => boolean,
    private render: (v: VoiceView) => void,
  ) {}

  get viewError() {
    return this.error;
  }

  useNearbyPhone() {
    // One mic and one speaker for the physical group. Drop all local
    // media and relay allocations, while leaving the game socket intact.
    this.nearby = true;
    this.leave();
  }

  checkEcho(signal: AbortSignal): Promise<EchoResult> {
    const audible = [...this.peers.values()]
      .filter((p) => p.state === 'Connected' && !p.audio.muted && !p.audio.paused)
      .map((p) => p.pc);
    if (!this.mic || !audible.length) return Promise.resolve('unclear');
    return checkEcho(audible, signal);
  }

  private refresh = () => {
    this.render({
      joined: !!this.id || !!this.staleId,
      joining: this.waiting,
      feedback: this.feedback,
      nearby: this.nearby,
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
    this.nearby = false;
    this.waiting = true;
    this.refresh();
    this.timeout = window.setTimeout(() => this.leave('Voice didn’t connect. You can still play.'), 10000);
    if (!this.send({ type: 'voice_join', supportsTurn: true })) this.leave('Reconnect to the table first.');
  }

  leave(message = '', notify = true) {
    clearTimeout(this.timeout);
    if (notify && (this.id || this.waiting)) this.send({ type: 'voice_leave' });
    clearTimeout(this.recovery);
    this.feedback = false;
    this.generation++;
    this.pending = this.waiting = this.deaf = false;
    this.id = '';
    this.staleId = '';
    this.members = [];
    this.stopTrack();
    for (const id of this.peers.keys()) this.closePeer(id);
    this.error = message;
    this.refresh();
  }

  reconnect() {
    if ((!this.id && !this.staleId) || this.waiting) return;
    clearTimeout(this.timeout);
    clearTimeout(this.recovery);
    this.staleId = this.id || this.staleId;
    this.id = '';
    this.members = [];
    this.error = '';
    this.waiting = true;
    for (const id of [...this.peers.keys()]) this.closePeer(id);
    this.refresh();
    this.timeout = window.setTimeout(() => this.leave('Voice didn’t connect. You can still play.'), 10000);
    this.send({ type: 'voice_leave' });
    if (!this.send({ type: 'voice_join', supportsTurn: true })) this.leave('Reconnect to the table first.');
  }

  // A phone can briefly lose ICE while changing networks. Give WebRTC a
  // chance to recover first. Never tear down a working link to fix another.
  private interrupted(link: Link) {
    if (link.state !== 'Connected') return;
    link.state = 'Interrupted';
    clearTimeout(this.recovery);
    this.recovery = window.setTimeout(() => {
      if (!this.id || this.waiting || this.pending || !this.peers.size) return;
      if ([...this.peers.values()].some((p) => p.state === 'Connecting' || p.state === 'Connected')) return;
      if (Date.now() - this.lastRecovery < 30000) return;
      this.lastRecovery = Date.now();
      this.reconnect();
    }, 5000);
  }

  private stopTrack() {
    this.guard?.stop();
    this.guard = undefined;
    if (this.mic) {
      this.mic.onended = null;
      this.mic.stop();
      this.mic = undefined;
    }
    this.micStream = undefined;
  }

  private async setMic(link: Link) {
    if (!link.sender) return;
    try {
      await link.sender.replaceTrack(this.mic ?? null);
      if (this.mic && this.micStream) {
        try {
          link.sender.setStreams?.(this.micStream);
        } catch {
          // Some engines don't support setStreams on an active sender.
        }
      }
    } catch {
      if (link.pc.signalingState !== 'closed') this.failed(link, 'replace-track');
    }
  }

  private muteMic() {
    this.stopTrack();
    for (const peer of this.peers.values()) void this.setMic(peer);
    if (this.id) this.send({ type: 'voice_mute', muted: true });
    this.refresh();
  }

  async toggleMic() {
    if (this.pending || (!this.id && !this.mic)) return;
    this.error = '';
    if (this.mic) return this.muteMic();
    this.playAll();
    this.feedback = false;
    const generation = this.generation;
    if (features.voiceFeedbackGuard) {
      this.guard = prepareFeedbackGuard(
        () => this.peers.size > 0,
        () => {
          if (generation !== this.generation || !this.mic) return;
          this.feedback = true;
          this.muteMic();
        },
      );
    }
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
      this.micStream = stream;
      this.guard?.attach(stream);
      mic.onended = () => this.leave('Microphone access ended. Join again when ready.');
      // A late joiner should not interrupt players who can already hear us.
      const links = [...this.peers.values()];
      const needsReconnect = links.length > 0 && links.every((link) => link.state !== 'Connected');
      if (needsReconnect) {
        this.reconnect();
      } else {
        for (const peer of this.peers.values()) void this.setMic(peer);
        this.send({ type: 'voice_mute', muted: false });
      }
    } catch {
      if (generation === this.generation) {
        this.stopTrack();
        this.error = 'Microphone unavailable. Check your browser permissions or keep listening.';
      }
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
    link.pc.ontrack =
      link.pc.onconnectionstatechange =
      link.pc.oniceconnectionstatechange =
      link.pc.onicegatheringstatechange =
      link.pc.onicecandidate =
        null;
    link.pc.close();
  }

  private failed(link: Link, reason?: string) {
    if (reason) link.lastErr = reason;
    this.interrupted(link);
    link.state = 'Couldn’t connect';
    link.audio.pause();
    link.pc.close();
    clearTimeout(link.timer);
    this.refresh();
  }

  private async play(link: Link) {
    if (!link.audio.srcObject || (link.audio.paused === false && !link.needsPlay)) return;
    try {
      await link.audio.play();
      link.needsPlay = false;
      if (link.lastErr === 'NotAllowedError' || link.lastErr === 'play-blocked') link.lastErr = undefined;
    } catch (err) {
      link.needsPlay = true;
      link.lastErr = err instanceof Error ? err.name : 'play-blocked';
    }
    this.refresh();
  }

  async inspect(): Promise<string[]> {
    const micLine = this.mic
      ? `mic: ${this.mic.readyState} (enabled=${this.mic.enabled}, muted=${this.mic.muted})`
      : 'mic: off';
    if (!this.peers.size) return [micLine, 'peers: none'];
    const lines = await Promise.all(
      [...this.peers.entries()].map(async ([id, link]) => {
        const { pc, audio } = link;
        const audioState = !audio.srcObject
          ? 'no-src'
          : audio.muted
            ? 'muted'
            : audio.paused
              ? 'paused'
              : 'playing';
        const loc = { host: 0, srflx: 0, relay: 0 };
        const rem = { host: 0, srflx: 0, relay: 0 };
        let pair = 'none';
        let txP = 0,
          txB = 0,
          rxP = 0,
          rxB = 0;
        if (typeof pc.getStats === 'function') {
          try {
            const report = await pc.getStats();
            const rows = new Map<string, Record<string, unknown>>();
            report.forEach((raw, key) => rows.set(key, raw as Record<string, unknown>));
            let selectedPairId: string | undefined;
            for (const row of rows.values()) {
              const type = row.type;
              if (type === 'local-candidate' || type === 'remote-candidate') {
                const ct = row.candidateType;
                const bucket = type === 'local-candidate' ? loc : rem;
                if (ct === 'host' || ct === 'srflx' || ct === 'relay') bucket[ct]++;
              } else if (type === 'transport' && typeof row.selectedCandidatePairId === 'string') {
                selectedPairId = row.selectedCandidatePairId;
              } else if (
                type === 'candidate-pair' &&
                !selectedPairId &&
                row.nominated &&
                row.state === 'succeeded' &&
                typeof row.id === 'string'
              ) {
                selectedPairId = row.id;
              } else if (type === 'outbound-rtp' && (row.kind === 'audio' || row.mediaType === 'audio')) {
                txP += Number(row.packetsSent ?? 0);
                txB += Number(row.bytesSent ?? 0);
              } else if (type === 'inbound-rtp' && (row.kind === 'audio' || row.mediaType === 'audio')) {
                rxP += Number(row.packetsReceived ?? 0);
                rxB += Number(row.bytesReceived ?? 0);
              }
            }
            if (selectedPairId) {
              const p = rows.get(selectedPairId);
              const l = typeof p?.localCandidateId === 'string' ? rows.get(p.localCandidateId) : undefined;
              const r = typeof p?.remoteCandidateId === 'string' ? rows.get(p.remoteCandidateId) : undefined;
              const lt = typeof l?.candidateType === 'string' ? l.candidateType : '?';
              const rt = typeof r?.candidateType === 'string' ? r.candidateType : '?';
              pair = `${lt}->${rt}`;
            }
          } catch {
            pair = 'stats-err';
          }
        }
        const sdp = `${link.sigSent ?? '-'}/${link.sigRecv ?? '-'}/${link.sdpLen ?? 0}`;
        const cand = `L(${loc.host}/${loc.srflx}/${loc.relay}) R(${rem.host}/${rem.srflx}/${rem.relay})`;
        const err = link.lastErr ? ` err=${link.lastErr}` : '';
        return (
          `${id.slice(0, 6)}: ${link.state} ice=${pc.iceConnectionState} conn=${pc.connectionState} ` +
          `sig=${pc.signalingState} gather=${pc.iceGatheringState} sdp=${sdp} cand=${cand} ` +
          `pair=${pair} tx=${txP}/${txB}B rx=${rxP}/${rxB}B audio=${audioState}${err}`
        );
      }),
    );
    return [micLine, ...lines];
  }

  playAll() {
    for (const link of this.peers.values()) if (!link.audio.muted) void this.play(link);
  }
  toggleSound(playerId?: string) {
    if (!playerId) this.deaf = !this.deaf;
    else if (this.silent.has(playerId)) this.silent.delete(playerId);
    else this.silent.add(playerId);
    for (const m of this.members) {
      const link = this.peers.get(m.id);
      if (link) link.audio.muted = this.deaf || this.silent.has(m.playerId);
    }
    if (!this.deaf && (!playerId || !this.silent.has(playerId))) this.playAll();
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
    if (this.waiting && this.staleId && mine.id === this.staleId) return;
    clearTimeout(this.timeout);
    this.waiting = false;
    this.staleId = '';
    this.id = mine.id;
    this.members = event.members;
    if (this.mic && mine.muted) this.send({ type: 'voice_mute', muted: false });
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
    audio.setAttribute?.('playsinline', '');
    if ('playsInline' in audio) (audio as HTMLAudioElement & { playsInline: boolean }).playsInline = true;
    if (audio.style) {
      audio.style.position = 'fixed';
      audio.style.width = '0';
      audio.style.height = '0';
      audio.style.opacity = '0';
      audio.style.pointerEvents = 'none';
    }
    audio.muted = this.deaf || this.silent.has(member.playerId);
    document.body.append(audio);
    const link: Link = {
      pc,
      audio,
      state: 'Connecting',
      timer: window.setTimeout(() => this.failed(link, 'timeout'), 20000),
      gatherMs: turn ? 6000 : 3500,
    };
    this.peers.set(member.id, link);
    pc.ontrack = ({ track, streams }) => {
      if (track.kind !== 'audio') return;
      audio.srcObject = streams?.[0] ?? new MediaStream([track]);
      void this.play(link);
    };
    const syncState = () => {
      if (pc.signalingState === 'closed') return;
      if (pc.connectionState === 'failed' || pc.iceConnectionState === 'failed')
        return this.failed(link, 'ice-failed');
      if (pc.connectionState === 'disconnected' || pc.iceConnectionState === 'disconnected') {
        this.interrupted(link);
        link.state = 'Interrupted';
      } else if (
        pc.connectionState === 'connected' ||
        pc.iceConnectionState === 'connected' ||
        pc.iceConnectionState === 'completed'
      ) {
        clearTimeout(link.timer);
        link.state = 'Connected';
      }
      this.refresh();
    };
    pc.onconnectionstatechange = syncState;
    pc.oniceconnectionstatechange = syncState;
    if (this.id < member.id) void this.apply(link, member.id);
  }

  // Wait for candidates before sending one audio-only description in each direction.
  private async apply(link: Link, to: string, remote?: RTCSessionDescriptionInit) {
    const { pc } = link;
    try {
      if (remote) {
        link.sigRecv = remote.type;
        await pc.setRemoteDescription(remote);
      }
      if (remote?.type === 'answer') return;
      let transceiver: RTCRtpTransceiver;
      if (remote) {
        transceiver =
          pc.getTransceivers?.().find((t) => t.receiver?.track?.kind === 'audio') ??
          pc.getTransceivers?.()[0] ??
          pc.addTransceiver('audio', { direction: 'sendrecv' });
        transceiver.direction = 'sendrecv';
      } else if (this.mic && this.micStream) {
        transceiver = pc.addTransceiver(this.mic, { direction: 'sendrecv', streams: [this.micStream] });
      } else {
        transceiver = pc.addTransceiver('audio', { direction: 'sendrecv' });
      }
      link.sender = transceiver.sender;
      if (remote || !this.mic) await this.setMic(link);
      await pc.setLocalDescription(remote ? await pc.createAnswer() : await pc.createOffer());
      if (pc.iceGatheringState !== 'complete') {
        await new Promise<void>((resolve) => {
          const finish = () => {
            clearTimeout(timer);
            pc.onicegatheringstatechange = null;
            pc.onicecandidate = null;
            resolve();
          };
          // TLS relay candidates can take longer on restricted networks.
          const timer = window.setTimeout(finish, link.gatherMs);
          pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === 'complete') finish();
          };
          pc.onicecandidate = (e) => {
            if (!e.candidate) finish();
          };
        });
      }
      if (this.peers.get(to) !== link || pc.signalingState === 'closed') return;
      const description = pc.localDescription;
      link.sdpLen = description?.sdp.length;
      if (!description) {
        this.failed(link, 'no-sdp');
      } else if (description.sdp.length > 10000) {
        this.failed(link, 'sdp-too-large');
      } else if (
        !this.send({
          type: 'voice_signal',
          to,
          description: { type: remote ? 'answer' : 'offer', sdp: description.sdp },
        })
      ) {
        this.failed(link, 'send-failed');
      } else {
        link.sigSent = remote ? 'answer' : 'offer';
      }
    } catch (err) {
      if (this.peers.get(to) === link) this.failed(link, err instanceof Error ? err.name : 'apply-error');
    }
  }
}
