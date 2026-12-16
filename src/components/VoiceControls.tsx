import { createContext, useContext, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { createPortal } from 'react-dom';
import { features } from '../../shared/features.js';
import type { RoomSnapshot } from '../../shared/protocol.js';
import type { VoiceCommand, VoiceEvent } from '../../shared/voice.js';
import { initialVoice, VoiceSession, type VoiceView } from '../utils/voice.js';
import '../styles/voice.css';

type Controls = { session: VoiceSession; view: VoiceView; room: RoomSnapshot; host: boolean };
export const VoiceContext = createContext<Controls | null>(null);

export function useVoiceControls(
  room: RoomSnapshot | null,
  player: string | null,
  send: (cmd: VoiceCommand) => boolean,
  listener: MutableRefObject<((e: VoiceEvent) => void) | null>,
) {
  const [session, setSession] = useState<VoiceSession>();
  const [view, setView] = useState(initialVoice);
  const scope = features.voiceChat && room?.voiceAvailable ? room.roomCode : null;
  useEffect(() => {
    if (!scope || !player) return;
    const voice = new VoiceSession(player, send, setView);
    listener.current = voice.receive;
    setSession(voice);
    const exit = () => voice.leave();
    const offline = () => voice.leave('Voice stopped when the connection dropped.');
    window.addEventListener('pagehide', exit);
    window.addEventListener('offline', offline);
    return () => {
      listener.current = null;
      window.removeEventListener('pagehide', exit);
      window.removeEventListener('offline', offline);
      voice.leave('', false);
      setSession(undefined);
    };
  }, [scope, player, send, listener]);
  return room && scope && session ? { session, view, room, host: player === room.hostPlayerId } : null;
}

function Mic({ on = false }: { on?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="19"
      height="19"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <rect x="9" y="2" width="6" height="13" rx="3" />
      <path d="M5 10v2a7 7 0 0014 0v-2M12 19v3M9 22h6" />
      {!on && <path d="M3 3l18 18" />}
    </svg>
  );
}

export function VoiceButton() {
  const controls = useContext(VoiceContext);
  const [open, setOpen] = useState(false);
  if (!controls) return null;
  const { view } = controls;
  const failed = view.joined && view.peers.some((p) => !p.blocked && p.state === 'Couldn’t connect');
  const label = view.needsPlay
    ? 'Tap for audio'
    : failed
      ? 'Voice · retry'
      : view.speaking
        ? 'Mic on'
        : view.joined
          ? 'Mic off'
          : 'Voice';
  return (
    <>
      <button
        className={'voice-trigger ' + (view.speaking ? 'live' : view.joined ? 'listening' : '')}
        type="button"
        aria-label={'Voice chat · ' + label}
        aria-haspopup="dialog"
        onClick={() => {
          if (view.needsPlay) controls.session.playAll();
          setOpen(true);
        }}
      >
        <Mic on={!view.joined || view.speaking} />
        <span>{label}</span>
      </button>
      {open && createPortal(<VoicePanel {...controls} close={() => setOpen(false)} />, document.body)}
    </>
  );
}

function VoicePanel({ session, view, room, host, close }: Controls & { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [info, setInfo] = useState<string[]>([]);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => {
      dialog.close();
    };
  }, []);
  useEffect(() => {
    if (!showInfo || !view.joined) return;
    let active = true;
    const poll = () => {
      void session.inspect().then((lines) => {
        if (active) setInfo(lines);
      });
    };
    poll();
    const timer = window.setInterval(poll, 1500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [showInfo, view.joined, session]);
  const supported = window.isSecureContext && typeof RTCPeerConnection !== 'undefined';
  const micAvailable = !!navigator.mediaDevices?.getUserMedia;
  return (
    <dialog ref={ref} className="turup-sheet voice-panel" aria-labelledby="call-title" onCancel={close}>
      <header>
        <h2 id="call-title">Table voice</h2>
        <button onClick={close} className="sheet-close" aria-label="Close voice controls">
          ✕
        </button>
      </header>
      {!view.joined ? (
        <div>
          <p>Talk to friends while you play. You’ll join with your microphone off.</p>
          <p className="voice-note">
            Only join people you trust. Other voice participants, including friends who join later, may see
            your IP address. Cloudflare helps connect you and may relay encrypted audio when a direct call
            fails. Turup doesn’t record calls.
          </p>
          {!supported ? (
            <p role="status">Open this table in a browser with WebRTC over HTTPS to use voice.</p>
          ) : (
            <button
              className="btn btn-primary"
              onClick={() => (view.joining ? session.leave() : session.join())}
            >
              {view.joining ? 'Cancel joining' : 'Join with mic off'}
            </button>
          )}
        </div>
      ) : (
        <>
          <p className="voice-state" role="status">
            {view.speaking ? 'Your microphone is on' : 'Your microphone is off'}
            {view.deaf ? ' · Sound off' : ''}
          </p>
          <div className="voice-actions">
            <button
              className={view.speaking ? 'btn btn-danger' : 'btn btn-primary'}
              disabled={view.requesting || !micAvailable}
              onClick={() => void session.toggleMic()}
            >
              <Mic on={view.speaking} />
              {view.requesting ? 'Waiting…' : view.speaking ? 'Mute mic' : 'Turn mic on'}
            </button>
            <button
              className="btn btn-secondary"
              aria-pressed={view.deaf}
              onClick={() => session.toggleSound()}
            >
              {view.deaf ? 'Hear others' : 'Deafen'}
            </button>
          </div>
          {!micAvailable && <p>Your browser supports listening only.</p>}
          {view.deaf && view.speaking && <p>Others can still hear you.</p>}
          {view.needsPlay && (
            <button className="btn btn-secondary" onClick={() => session.playAll()}>
              Enable incoming sound
            </button>
          )}
          <h3>In voice · {view.peers.length + 1}</h3>
          {!view.peers.length && (
            <p className="voice-note">You’re the first here. Friends can join from the Voice button.</p>
          )}
          {view.peers.map((member) => {
            const slot = room.seats.find((s) => s.playerId === member.playerId);
            const name = slot?.name ?? 'Player';
            return (
              <div key={member.id} className="voice-row">
                <div>
                  <strong>{name}</strong>
                  <small>
                    {member.blocked
                      ? 'Blocked'
                      : member.state + ' · ' + (member.muted ? 'Mic off' : 'Mic on')}
                  </small>
                </div>
                {!member.blocked && (
                  <>
                    <button
                      aria-label={(member.silent ? 'Hear ' : 'Mute ') + name}
                      aria-pressed={member.silent}
                      onClick={() => session.toggleSound(member.playerId)}
                    >
                      {member.silent ? 'Hear' : 'Mute'}
                    </button>
                    <button
                      onClick={() => {
                        if (
                          confirm(
                            'Stop sending and receiving audio with this player until you leave the table?',
                          )
                        )
                          session.block(member);
                      }}
                    >
                      Block
                    </button>
                  </>
                )}
                {host && (
                  <button
                    onClick={() => {
                      if (
                        confirm('Remove this player from voice for this room session? They can still play.')
                      )
                        session.remove(member.id);
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
            );
          })}
          {view.peers.some((p) => !p.blocked && (p.state === 'Couldn’t connect' || p.state === 'Interrupted')) && (
            <div>
              <p>
                Some connections are unavailable. Reconnect to try again, or keep playing without voice.
              </p>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  session.playAll();
                  session.reconnect();
                }}
              >
                Reconnect
              </button>
            </div>
          )}
          <p className="voice-note">Closing this panel keeps the call open. Leave voice to disconnect.</p>
          <details
            onToggle={(e) => setShowInfo((e.currentTarget as HTMLDetailsElement).open)}
            style={{ marginBottom: 8 }}
          >
            <summary>Connection info</summary>
            <pre
              style={{
                fontSize: '0.75rem',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                margin: '6px 0',
              }}
            >
              {info.length ? info.join('\n') : 'Checking…'}
            </pre>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                session.playAll();
                session.reconnect();
              }}
            >
              Reconnect
            </button>
          </details>
          <button className="btn btn-danger" onClick={() => session.leave()}>
            Leave voice
          </button>
        </>
      )}
      {view.error && <p role="alert">{view.error}</p>}
    </dialog>
  );
}
