import { createContext, useContext, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { createPortal } from 'react-dom';
import type { EchoResult } from '../utils/echo.js';
import { features } from '../../shared/features.js';
import type { RoomSnapshot } from '../../shared/protocol.js';
import type { VoiceCommand, VoiceEvent } from '../../shared/voice.js';
import { initialVoice, VoiceSession, type VoiceView } from '../utils/voice.js';
import '../styles/voice.css';

type Controls = { session: VoiceSession; view: VoiceView; room: RoomSnapshot; host: boolean; ml: boolean };
export const VoiceContext = createContext<Controls | null>(null);

export function useVoiceControls(
  ml: boolean,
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
    const resume = () => {
      if (!document.hidden) voice.playAll();
    };
    document.addEventListener('visibilitychange', resume);
    const offline = () => voice.leave('Voice stopped when the connection dropped.');
    window.addEventListener('pagehide', exit);
    window.addEventListener('offline', offline);
    return () => {
      listener.current = null;
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('pagehide', exit);
      window.removeEventListener('offline', offline);
      voice.leave('', false);
      setSession(undefined);
    };
  }, [scope, player, send, listener]);
  return room && scope && session ? { session, view, room, ml, host: player === room.hostPlayerId } : null;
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

export function VoiceButton({ lobby = false }: { lobby?: boolean }) {
  const controls = useContext(VoiceContext);
  const [open, setOpen] = useState(false);
  if (!controls) return null;
  const { view, session, room, ml } = controls;
  const count = view.joined && !view.joining ? view.peers.length + 1 : (room.voiceCount ?? 0);
  const failed = view.peers.some((p) => !p.blocked && ['Couldn’t connect', 'Interrupted'].includes(p.state));
  let status = ml ? 'വോയ്‌സ്' : 'Voice';
  if (count) status = ml ? count + ' പേർ വോയ്‌സിൽ' : count + ' in voice';
  if (view.nearby) status = ml ? 'അടുത്തുള്ള ഫോൺ' : 'Nearby phone';
  if (view.deaf) status = ml ? 'ശബ്ദം ഓഫ്' : 'Sound off';
  if (failed) status = ml ? 'വീണ്ടും ശ്രമിക്കുക' : 'Retry voice';
  if (view.joining) status = ml ? 'ബന്ധിപ്പിക്കുന്നു…' : 'Connecting…';
  if (view.feedback) status = ml ? 'പ്രതിധ്വനി · മൈക്ക് ഓഫ്' : 'Feedback · Mic off';
  if (view.needsPlay) status = ml ? 'ശബ്ദം കേൾക്കാൻ തൊടൂ' : 'Tap for audio';
  const micLabel = view.feedback
    ? status
    : view.speaking
      ? ml
        ? 'മൈക്ക് ഓഫ് ചെയ്യുക'
        : 'Mute mic'
      : ml
        ? 'മൈക്ക് ഓൺ ചെയ്യുക'
        : 'Turn mic on';
  const alert = !!(failed || view.needsPlay || view.error || view.feedback);
  return (
    <>
      <div className={'voice-dock' + (lobby ? ' voice-lobby' : '')}>
        <button
          className={'voice-trigger ' + (view.joined ? 'listening' : count ? 'available' : '')}
          type="button"
          aria-label={(ml ? 'വോയ്‌സ് ചാറ്റ് · ' : 'Voice chat · ') + status}
          aria-haspopup="dialog"
          title={status}
          onClick={() => {
            if (view.needsPlay) session.playAll();
            setOpen(true);
          }}
        >
          <svg
            aria-hidden="true"
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="2.4"
          >
            <path d="M2 10v4m5-8v12m5-16v20m5-16v12m5-8v4" />
          </svg>
          <span>
            <strong>{status}</strong>
            {lobby && (
              <small>
                {view.nearby
                  ? ml
                    ? 'ഈ ഫോണിൽ ശബ്ദം ഓഫ്'
                    : 'Voice off on this phone'
                  : view.joined
                    ? ml
                      ? 'വോയ്‌സ് ക്രമീകരണങ്ങൾ'
                      : 'Voice controls'
                    : ml
                      ? 'കൂടെ സംസാരിക്കാം · മൈക്ക് ആദ്യം ഓഫ്'
                      : 'Talk while you play · Join muted'}
              </small>
            )}
          </span>
          {lobby ? (
            <b aria-hidden="true">›</b>
          ) : (
            (alert || count > 0) && <b aria-hidden="true">{alert ? '!' : count}</b>
          )}
        </button>
        {view.joined && (
          <button
            type="button"
            className={'voice-mic' + (view.speaking ? ' live' : view.feedback ? ' feedback' : '')}
            title={micLabel}
            aria-label={micLabel}
            disabled={
              view.requesting || (!view.speaking && (view.joining || !navigator.mediaDevices?.getUserMedia))
            }
            onClick={async () => {
              if (view.feedback) return setOpen(true);
              await session.toggleMic();
              if (session.viewError) setOpen(true);
            }}
          >
            <Mic on={view.speaking} />
            <span>
              {view.requesting
                ? '…'
                : view.speaking
                  ? ml
                    ? 'മൈക്ക് ഓൺ'
                    : 'Mic on'
                  : ml
                    ? 'മൈക്ക് ഓഫ്'
                    : 'Mic off'}
            </span>
          </button>
        )}
      </div>
      {open && createPortal(<VoicePanel {...controls} close={() => setOpen(false)} />, document.body)}
    </>
  );
}

function VoicePanel({ session, view, room, host, ml, close }: Controls & { close: () => void }) {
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
      if (document.hidden) return;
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
        <h2 id="call-title">{ml ? 'വോയ്‌സ് ചാറ്റ്' : 'Table voice'}</h2>
        <button onClick={close} className="sheet-close" aria-label={ml ? 'അടയ്ക്കുക' : 'Close voice controls'}>
          ✕
        </button>
      </header>
      {!view.joined ? (
        <div>
          {view.nearby && (
            <p role="status">
              {ml
                ? 'ഈ ഫോണിലെ മൈക്കും കോൾ ശബ്ദവും ഓഫ് ആണ്. അടുത്തുള്ള ഫോണിൽ സംസാരിക്കാം.'
                : 'Mic and call audio are off here. Talk through the nearby phone. You can rejoin muted at any time.'}
            </p>
          )}
          <p>
            <strong>
              {room.voiceCount
                ? ml
                  ? room.voiceCount + ' പേർ വോയ്‌സിലുണ്ട്.'
                  : room.voiceCount + ' in voice.'
                : ml
                  ? 'കൂട്ടുകാരോടൊപ്പം സംസാരിക്കാം.'
                  : 'Talk while you play.'}
            </strong>{' '}
            {ml
              ? 'ആദ്യം കേൾക്കാം. സംസാരിക്കാൻ മൈക്ക് ഓൺ ചെയ്യുക.'
              : 'Listen first. Turn on your mic when you’re ready to talk.'}
          </p>
          <p className="voice-note">
            {ml
              ? 'വിശ്വസിക്കുന്നവരോടൊപ്പം മാത്രം ചേരുക. പിന്നീട് ചേരുന്നവർ ഉൾപ്പെടെ കോളിലുള്ളവർക്ക് നിങ്ങളുടെ IP വിലാസം കാണാനായേക്കാം. Cloudflare കണക്ഷൻ ഒരുക്കുകയും എൻക്രിപ്റ്റ് ചെയ്ത ശബ്ദം കൈമാറുകയും ചെയ്യാം. Turup കോൾ റെക്കോർഡ് ചെയ്യില്ല.'
              : 'Join only people you trust. Others in voice, including later arrivals, may see your IP address. Cloudflare helps connect you and may relay encrypted audio. Turup doesn’t record calls.'}
          </p>
          {!view.nearby && (
            <p className="voice-note">
              {ml
                ? 'ഒരേ മുറിയിലാണോ? പ്രതിധ്വനി ഒഴിവാക്കാൻ ഒരു ഫോണിൽ മാത്രം വോയ്‌സ് ഉപയോഗിക്കുക.'
                : 'Sitting together? Join voice on just one phone to avoid echo.'}
            </p>
          )}
          {features.voiceFeedbackGuard && (
            <p className="voice-note">
              {ml
                ? 'ഉച്ചത്തിലുള്ള ശബ്ദം ആവർത്തിച്ചാൽ മൈക്ക് സ്വയം ഓഫ് ആകാം.'
                : 'On supported phones, a sustained squeal can automatically mute your mic.'}
            </p>
          )}
          {!supported ? (
            <p role="status">Open this table in a browser with WebRTC over HTTPS to use voice.</p>
          ) : (
            <button
              className="btn btn-primary"
              onClick={() => (view.joining ? session.leave() : session.join())}
            >
              {view.joining
                ? ml
                  ? 'റദ്ദാക്കുക'
                  : 'Cancel joining'
                : ml
                  ? 'മൈക്ക് ഓഫ് ചെയ്ത് ചേരുക'
                  : 'Join with mic off'}
            </button>
          )}
        </div>
      ) : (
        <>
          <p className="voice-state" role="status">
            {view.speaking
              ? ml
                ? 'മൈക്ക് ഓൺ ആണ്'
                : 'Your microphone is on'
              : ml
                ? 'മൈക്ക് ഓഫ് ആണ്'
                : 'Your microphone is off'}
            {view.joining && (ml ? ' · വീണ്ടും ബന്ധിപ്പിക്കുന്നു…' : ' · Reconnecting…')}
            {view.deaf ? ' · Sound off' : ''}
          </p>
          {view.feedback && (
            <p role="alert">
              {ml
                ? 'ഉച്ചത്തിലുള്ള ശബ്ദം ആവർത്തിച്ചതിനാൽ മൈക്ക് ഓഫ് ചെയ്തു. ഇയർഫോൺ ഉപയോഗിക്കൂ, അല്ലെങ്കിൽ ഒരേ മുറിയിൽ ഒരു ഫോണിൽ മാത്രം വോയ്‌സ് ഉപയോഗിക്കൂ.'
                : 'Mic muted to stop possible feedback. Use headphones or keep just one phone in voice per room before turning it back on.'}
            </p>
          )}
          <div className="voice-actions">
            <button
              className={view.speaking ? 'btn btn-danger' : 'btn btn-primary'}
              disabled={view.requesting || (!view.speaking && (!micAvailable || view.joining))}
              onClick={() => void session.toggleMic()}
            >
              <Mic on={view.speaking} />
              {view.requesting
                ? 'Waiting…'
                : view.speaking
                  ? ml
                    ? 'മൈക്ക് ഓഫ് ചെയ്യുക'
                    : 'Mute mic'
                  : ml
                    ? 'മൈക്ക് ഓൺ ചെയ്യുക'
                    : 'Turn mic on'}
            </button>
            <button
              className="btn btn-secondary"
              aria-pressed={view.deaf}
              onClick={() => session.toggleSound()}
            >
              {view.deaf ? (ml ? 'ശബ്ദം ഓൺ' : 'Hear others') : ml ? 'ശബ്ദം ഓഫ്' : 'Mute sound'}
            </button>
          </div>
          {!micAvailable && <p>Your browser supports listening only.</p>}
          {view.deaf && view.speaking && <p>Others can still hear you.</p>}
          {view.needsPlay && (
            <button className="btn btn-secondary" onClick={() => session.playAll()}>
              Enable incoming sound
            </button>
          )}
          {!view.joining && (
            <EchoControls
              ml={ml}
              session={session}
              canCheck={
                view.speaking &&
                !view.deaf &&
                view.peers.some((p) => !p.blocked && !p.silent && !p.muted && p.state === 'Connected')
              }
            />
          )}
          <h3>
            {ml ? 'വോയ്‌സിൽ' : 'In voice'} · {view.peers.length + 1}
          </h3>
          {!view.joining && !view.peers.length && (
            <p className="voice-note">
              {ml
                ? 'കൂട്ടുകാർക്ക് വോയ്‌സ് അമർത്തി ചേരാം.'
                : 'You’re the first here. Friends can join from the Voice button.'}
            </p>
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
          {view.peers.some(
            (p) => !p.blocked && (p.state === 'Couldn’t connect' || p.state === 'Interrupted'),
          ) && (
            <div>
              <p>Some connections are unavailable. Reconnect to try again, or keep playing without voice.</p>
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
          <p className="voice-note">
            {ml
              ? 'ഈ പാനൽ അടച്ചാലും കോൾ തുടരും. കളിക്കിടെ മൈക്ക് ചിഹ്നം തൊട്ട് ഓണാക്കാം, ഓഫാക്കാം.'
              : 'Close this panel to keep playing. Tap the mic at the table to mute or unmute.'}
          </p>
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
            {ml ? 'കോളിൽ നിന്ന് ഇറങ്ങുക' : 'Leave voice'}
          </button>
        </>
      )}
      {view.error && <p role="alert">{view.error}</p>}
    </dialog>
  );
}

function EchoControls({ session, ml, canCheck }: { session: VoiceSession; ml: boolean; canCheck: boolean }) {
  const [result, setResult] = useState<EchoResult | 'checking'>();
  const check = useRef<AbortController>();
  useEffect(() => {
    if (!canCheck) setResult(undefined);
    return () => check.current?.abort();
  }, [canCheck]);
  const messages = {
    checking: ml
      ? 'ആറ് സെക്കൻഡ് മിണ്ടാതിരിക്കൂ. സുഹൃത്തിനോട് സംസാരിക്കാൻ പറയൂ.'
      : 'Stay quiet for six seconds while a friend talks.',
    possible: ml
      ? 'പ്രതിധ്വനി ഉണ്ടാകാം. ഇയർഫോൺ ഉപയോഗിക്കൂ.'
      : 'Possible echo. Try headphones or use one phone together.',
    quiet: ml ? 'പരിശോധനയിൽ പ്രതിധ്വനി കേട്ടില്ല.' : 'No clear echo during this check.',
    unclear: ml
      ? 'ഉറപ്പില്ല. സുഹൃത്ത് സംസാരിക്കുമ്പോൾ വീണ്ടും ശ്രമിക്കൂ.'
      : 'Inconclusive. Try again while a friend speaks and you stay quiet.',
    unsupported: ml ? 'ഈ ബ്രൗസറിൽ പരിശോധന ലഭ്യമല്ല.' : 'This browser doesn’t report audio levels.',
  };
  return (
    <details
      className="voice-echo"
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          check.current?.abort();
          setResult(undefined);
        }
      }}
    >
      <summary>{ml ? 'ഒരേ മുറിയിലാണോ? പ്രതിധ്വനി ഉണ്ടോ?' : 'Same room or hearing echo?'}</summary>
      <p className="voice-note">
        {ml
          ? 'ഒരു ഫോണിൽ മാത്രം കോൾ തുടരൂ. ഈ ഫോണിലെ മൈക്കും കോൾ ശബ്ദവും ഓഫ് ആകും. കളി തുടരാം.'
          : 'Keep one phone in the call for everyone nearby. This turns off your mic and call sound here. Your game stays open.'}
      </p>
      <button className="btn btn-secondary" onClick={() => session.useNearbyPhone()}>
        {ml ? 'അടുത്തുള്ള ഫോൺ ഉപയോഗിക്കുക' : 'Use nearby phone'}
      </button>
      {canCheck ? (
        <>
          <p className="voice-note">
            {ml
              ? 'സുഹൃത്ത് സംസാരിക്കുമ്പോൾ മിണ്ടാതിരിക്കൂ. ശബ്ദത്തിന്റെ അളവ് മാത്രം ഈ ഫോണിൽ പരിശോധിക്കും.'
              : 'To check for echo, stay quiet while a friend speaks. Only volume levels are compared on this device.'}
          </p>
          <button
            className="btn btn-secondary"
            disabled={result === 'checking'}
            onClick={async () => {
              const run = new AbortController();
              check.current = run;
              setResult('checking');
              const outcome = await session.checkEcho(run.signal);
              if (!run.signal.aborted) setResult(outcome);
            }}
          >
            {ml ? 'പ്രതിധ്വനി പരിശോധിക്കുക' : 'Check for echo'}
          </button>
          {result && <p role="status">{messages[result]}</p>}
        </>
      ) : (
        <p className="voice-note">
          {ml
            ? 'പരിശോധിക്കാൻ രണ്ടു പേരുടെയും മൈക്കും ശബ്ദവും ഓൺ ആയിരിക്കണം.'
            : 'Echo check is available when you and a connected friend have mics on and you can hear them.'}
        </p>
      )}
    </details>
  );
}
