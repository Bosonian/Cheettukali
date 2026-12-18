import { features } from './features.js';
import { getMeta } from './games/catalog.js';
import { validTvLink } from './tvLink.js';
import { screenView, type ScreenRoom, type PartyInfo } from './party.js';
import type { ClientMessage, ServerMessage } from './protocol.js';

type Room<W> = ScreenRoom & {
  playersByToken: Map<string, { ws: W | null; connected: boolean; playerId: string }>;
};
type Display<W> = {
  ws: W | null;
  room: Room<W>;
  owner: string;
  invite: boolean;
  visible: boolean;
  saveUntil?: number;
  expires: number;
  detachedUntil?: number;
};

// Ephemeral connections only. A TV is never a seated player or a voice peer.
export class PartyHub<W extends object> {
  private receivers = new WeakSet<W>();
  private clients = new WeakSet<W>();
  private lastSweep = 0;
  private pending = new Map<string, { ws: W; expires: number; link?: string; visible?: boolean }>();
  private displays = new Map<string, Display<W>>();
  private byRoom = new WeakMap<Room<W>, Set<Display<W>>>();
  private votes = new WeakMap<Room<W>, Map<string, string>>();
  private lastVote = new WeakMap<W, number>();
  private attempts = new WeakMap<W, number[]>();
  constructor(private send: (ws: W, event: ServerMessage) => void) {}

  info(room: Room<W>): PartyInfo | undefined {
    if (!features.party) return;
    const votes = this.votes.get(room);
    return {
      displaying: Array.from(this.byRoom.get(room) ?? []).some((d) => d.ws && d.visible),
      screens: this.byRoom.get(room)?.size ?? 0,
      votes: room.seats.map((s) => (s.playerId && s.connected ? (votes?.get(s.playerId) ?? null) : null)),
    };
  }
  private notify(room: Room<W>) {
    const party = this.info(room)!;
    for (const { ws, connected } of room.playersByToken.values())
      if (ws && connected) this.send(ws, { type: 'party_update', roomCode: room.roomCode, party });
  }
  private remove(display: Display<W>) {
    for (const [key, d] of this.displays) if (d === display) this.displays.delete(key);
    this.byRoom.get(display.room)?.delete(display);
    if (display.ws) this.send(display.ws, { type: 'screen_end' });
  }
  stop(room: Room<W>) {
    for (const d of this.byRoom.get(room) ?? []) this.remove(d);
  }
  private sweep(now: number) {
    this.lastSweep = now;
    for (const [key, p] of this.pending) if (p.expires <= now) this.pending.delete(key);
    for (const d of this.displays.values()) {
      if (d.expires <= now || (d.detachedUntil ?? Infinity) <= now) {
        this.remove(d);
        this.notify(d.room);
      }
    }
  }
  disconnect(ws: W) {
    if (!this.receivers.has(ws)) return;
    for (const [key, p] of this.pending) if (p.ws === ws) this.pending.delete(key);
    for (const d of this.displays.values())
      if (d.ws === ws) {
        d.ws = null;
        d.visible = false;
        this.notify(d.room);
        d.detachedUntil = Date.now() + 120000;
      }
  }
  // Called on normal room changes and authoritative moves. No extra storage writes.
  publish(room: Room<W>) {
    if (!features.party) return;
    const votes = this.votes.get(room);
    if (votes) {
      const humans = room.seats.filter((s) => s.occupantType === 'human');
      for (const [id, game] of votes) {
        if (
          room.status !== 'lobby' ||
          !humans.some((p) => p.playerId === id && p.connected) ||
          (getMeta(game)?.maxPlayers ?? 0) < humans.length
        )
          votes.delete(id);
      }
    }
    const group = this.byRoom.get(room);
    if (!group?.size) return;
    const now = Date.now();
    for (const d of group) {
      if (room.status !== 'lobby') d.saveUntil = undefined;
      if (
        d.owner !== room.hostPlayerId ||
        d.expires <= now ||
        (d.detachedUntil ?? Infinity) <= now ||
        !room.seats.some((s) => s.connected && s.occupantType === 'human')
      ) {
        this.remove(d);
        this.notify(room);
      } else if (d.ws) {
        this.send(d.ws, { type: 'screen_view', view: screenView(room, this.info(room)!, d.invite) });
      }
    }
  }
  handle(
    ws: W,
    msg: ClientMessage,
    context?: { roomCode: string; clientToken: string },
    room?: Room<W>,
  ): boolean {
    const error = (message: string) => {
      this.send(ws, { type: 'error', message });
      return true;
    };
    const tv = this.receivers.has(ws);
    if (msg.type === 'ping') {
      if (features.party && Date.now() - this.lastSweep > 20000) this.sweep(Date.now());
      return false;
    }
    if (msg.type === 'remember_phone') {
      if (!features.rememberTv || !tv) return error('Pair a TV first.');
      const now = Date.now();
      for (const display of this.displays.values()) {
        if (
          display.ws !== ws ||
          !display.saveUntil ||
          display.saveUntil <= now ||
          display.expires <= now ||
          display.room.status !== 'lobby' ||
          display.room.hostPlayerId !== display.owner
        )
          continue;
        display.saveUntil = undefined;
        for (const owner of display.room.playersByToken.values()) {
          if (owner.playerId === display.owner && owner.connected && owner.ws) {
            const link = crypto.randomUUID();
            this.send(ws, { type: 'screen_saved', link });
            this.send(owner.ws, { type: 'screen_saved', link });
            return true;
          }
        }
      }
      // A stale confirmation must not disconnect a working display.
      return true;
    }
    // Pairing persists on reload. Phone controls depend on a live, foreground display.
    if (msg.type === 'screen_visibility') {
      if (!tv || typeof msg.visible !== 'boolean') return error('Only a paired TV can report visibility.');
      for (const pending of this.pending.values()) if (pending.ws === ws) pending.visible = msg.visible;
      for (const display of this.displays.values()) {
        if (display.ws === ws && display.visible !== msg.visible) {
          display.visible = msg.visible;
          this.notify(display.room);
          break;
        }
      }
      return true;
    }
    // Reserve the socket role before any asynchronous saved-table work starts.
    if (!tv && msg.type !== 'open_screen') this.clients.add(ws);
    if (tv && msg.type !== 'close_screen') return error('This screen is view only.');
    if (
      msg.type !== 'open_screen' &&
      msg.type !== 'close_screen' &&
      msg.type !== 'pair_screen' &&
      msg.type !== 'pair_remembered' &&
      msg.type !== 'stop_screens' &&
      msg.type !== 'vote_game'
    )
      return false;
    if (!features.party) return error('TV and voting are unavailable.');
    const now = Date.now();
    this.sweep(now);
    if (msg.type === 'close_screen') {
      for (const d of this.displays.values())
        if (d.ws === ws) {
          this.remove(d);
          this.notify(d.room);
        }
      this.disconnect(ws);
      return true;
    }
    if (msg.type === 'open_screen') {
      if (context || this.clients.has(ws)) return error('Open the TV page in a separate tab.');
      this.receivers.add(ws);
      const old = msg.resume && this.displays.get(msg.resume);
      if (old && old.owner === old.room.hostPlayerId) {
        // A refresh may reach us before the previous socket's close event.
        if (old.ws) this.send(old.ws, { type: 'screen_end' });
        this.displays.delete(msg.resume!);
        old.ws = ws;
        old.visible = false;
        old.saveUntil = undefined;
        old.detachedUntil = undefined;
        const resume = crypto.randomUUID();
        this.displays.set(resume, old);
        this.send(ws, { type: 'screen_paired', resume });
        this.publish(old.room);
        this.notify(old.room);
        return true;
      }
      if (this.pending.size >= 500) return error('All screens are busy. Try again later.');
      let code: string;
      do {
        const bytes = crypto.getRandomValues(new Uint8Array(8));
        code = Array.from(bytes, (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
      } while (this.pending.has(code));
      const link = features.rememberTv && validTvLink(msg.link) ? msg.link : undefined;
      this.pending.set(code, { ws, expires: now + 600000, link });
      this.send(ws, { type: 'screen_code', code });
      return true;
    }
    const actor = context && room?.playersByToken.get(context.clientToken);
    if (!room || !actor?.connected || actor.ws !== ws) return error('Join the table first.');
    const id = actor.playerId;
    if (msg.type === 'vote_game') {
      if (room.status !== 'lobby' || room.savedTable) return error('Voting is available in a regular lobby.');
      if (msg.gameId !== null) {
        const meta = getMeta(msg.gameId);
        if (!meta?.playable || meta.maxPlayers < room.seats.filter((p) => p.occupantType === 'human').length)
          return error('Pick a game that fits your group.');
      }
      if (now - (this.lastVote.get(ws) ?? 0) < 350) return error('Give your vote a moment.');
      this.lastVote.set(ws, now);
      const votes = this.votes.get(room) ?? new Map<string, string>();
      if (msg.gameId === null) votes.delete(id);
      else votes.set(id, msg.gameId);
      this.votes.set(room, votes);
    } else {
      if (id !== room.hostPlayerId) return error('Only the host can manage screens.');
      if (msg.type === 'stop_screens') this.stop(room);
      else {
        const recent = (this.attempts.get(ws) ?? []).filter((t) => t > now - 60000);
        if (recent.length >= 6) return error('Wait one minute before trying another TV code.');
        this.attempts.set(ws, [...recent, now]);
        const group = this.byRoom.get(room) ?? new Set<Display<W>>();
        if (group.size >= 4) return error('Four screens already paired. Disconnect them first.');
        const code = msg.type === 'pair_screen' ? msg.code : undefined;
        let key = code;
        if (msg.type === 'pair_remembered') {
          if (!features.rememberTv || !validTvLink(msg.link)) return error('Pair the TV again.');
          key = Array.from(this.pending).find(([, p]) => p.link === msg.link && p.visible)?.[0];
          if (!key)
            return error(
              'Open Turup TV on your saved screen. If it is already open, pair again with the QR code.',
            );
        }
        if (!key) return error('Enter the TV code.');
        const display = this.pending.get(key);
        if (!display || room.status !== 'lobby')
          return error('Check the code on the TV. Reload the TV page for a fresh code.');
        this.pending.delete(key);
        const offerSave = features.rememberTv && msg.type === 'pair_screen' && msg.remember === true;
        const entry = {
          ws: display.ws,
          room,
          owner: id,
          visible: false,
          invite: msg.type === 'pair_screen' && msg.invite === true && !room.savedTable,
          saveUntil: offerSave ? now + 60000 : undefined,
          expires: now + 14400000,
        };
        const resume = crypto.randomUUID();
        group.add(entry);
        this.byRoom.set(room, group);
        this.displays.set(resume, entry);
        this.send(display.ws, { type: 'screen_paired', resume, offerSave });
      }
    }
    this.publish(room);
    this.notify(room);
    return true;
  }
}
