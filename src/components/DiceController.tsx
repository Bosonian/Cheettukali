import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { destination, HOME, side, type LudoView } from '../../shared/games/ludo.js';
import type { SnakesView } from '../../shared/games/snakes.js';
import type { AnyGameAction } from '../../shared/games/index.js';
import { soundEngine } from '../utils/sound.js';
import { colors, symbols } from './SocialTable.js';

// Opposite faces add to seven. The final rotation puts the server result toward the player.
const faces = [
  { turn: 'rotateY(0deg)', pips: [5] },
  { turn: 'rotateY(90deg)', pips: [1, 9] },
  { turn: 'rotateX(90deg)', pips: [1, 5, 9] },
  { turn: 'rotateX(-90deg)', pips: [1, 3, 7, 9] },
  { turn: 'rotateY(-90deg)', pips: [1, 3, 5, 7, 9] },
  { turn: 'rotateY(180deg)', pips: [1, 3, 4, 6, 7, 9] },
];
const rotations = [
  'rotateY(0deg)',
  'rotateY(-90deg)',
  'rotateX(-90deg)',
  'rotateX(90deg)',
  'rotateY(90deg)',
  'rotateY(-180deg)',
];

function Cube({ value }: { value: number | null }) {
  return (
    <span aria-hidden="true" className="ivory-cube" style={{ transform: rotations[(value ?? 5) - 1] }}>
      {faces.map((face, i) => (
        <span className="ivory-face" key={i} style={{ transform: face.turn + ' translateZ(var(--radius))' }}>
          {face.pips.map((p) => (
            <i key={p} style={{ gridColumn: ((p - 1) % 3) + 1, gridRow: Math.ceil(p / 3) }} />
          ))}
        </span>
      ))}
    </span>
  );
}

type Gesture = { x: number; y: number; id: number; rolls: number };
type Props = { view: LudoView | SnakesView; send: (a: AnyGameAction) => void };
export function DiceController({ view: v, send }: Props) {
  const gesture = useRef<Gesture>();
  const last = useRef(v.rolls);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [direction, setDirection] = useState(1);
  const ready = v.phase === 'rolling' && v.viewerSeat === v.currentSeat;
  const pick = v.phase === 'moving' && v.viewerSeat === v.currentSeat;
  const value = v.gameId === 'snakes' ? (v.last?.die ?? null) : v.lastRoll;
  const id = v.gameId === 'snakes' ? v.viewerSeat : side(v.viewerSeat, v.seats.length);
  const [initialRoll] = useState(v.rolls);
  const landing = useRef<number>();
  const watchdog = useRef<number>();

  useEffect(() => {
    if (v.rolls === last.current) return;
    last.current = v.rolls;
    clearTimeout(watchdog.current);
    const own = pending.current;
    pending.current = false;
    setBusy(true);
    landing.current = window.setTimeout(
      () => {
        if (own && !document.hidden) soundEngine.vibrate([16, 35, 9]);
        setBusy(false);
      },
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 120 : 575,
    );
    return () => clearTimeout(landing.current);
  }, [v.rolls]);
  useEffect(() => () => clearTimeout(watchdog.current), []);
  function roll(sign: number) {
    if (!ready || busy || pending.current) return;
    pending.current = true;
    setBusy(true);
    setDirection(sign);
    soundEngine.vibrate(10);
    // Never submit a value or reroll automatically. The server validates the revision.
    send({ type: 'roll' });
    watchdog.current = window.setTimeout(() => {
      pending.current = false;
      setBusy(false);
    }, 4500);
  }
  function drag(e: PointerEvent<HTMLButtonElement>) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const clamp = (n: number) => Math.max(-32, Math.min(32, n * 0.34));
    e.currentTarget.style.setProperty('--dx', clamp(e.clientX - g.x) + 'px');
    e.currentTarget.style.setProperty('--dy', clamp(e.clientY - g.y) + 'px');
  }
  function release(e: PointerEvent<HTMLButtonElement>) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    gesture.current = undefined;
    e.currentTarget.style.removeProperty('--dx');
    e.currentTarget.style.removeProperty('--dy');
    if (e.type === 'pointerup' && g.rolls === v.rolls && Math.hypot(e.clientX - g.x, e.clientY - g.y) >= 18)
      roll(e.clientX < g.x ? -1 : 1);
  }
  return (
    <div
      className={'pocket-roller' + (pick ? ' picking' : '')}
      style={{ '--player': colors[id], '--spin': direction * 360 + 'deg' } as CSSProperties}
    >
      <button
        className="flick-die"
        aria-label="Roll dice"
        disabled={!ready || busy}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          gesture.current = { x: e.clientX, y: e.clientY, id: e.pointerId, rolls: v.rolls };
        }}
        onPointerMove={drag}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onClick={() => roll(1)}
      >
        <span className="die-travel">
          <span className={'die-toss' + (v.rolls !== initialRoll ? ' tossed' : '')} key={v.rolls}>
            <Cube value={value} />
          </span>
        </span>
      </button>
      <div className="pocket-roll-text" role="status">
        <strong>
          {busy
            ? 'Rolling…'
            : ready
              ? 'Flick or tap to roll'
              : pick
                ? 'You rolled ' + value
                : value
                  ? 'Last roll · ' + value
                  : 'Watch the TV'}
        </strong>
        {ready && !busy && value && <span>Last roll · {value}</span>}
      </div>
      {pick && (
        <div className="piece-picker">
          {v.legal.map((token) => {
            const to = destination(v, v.positions[v.viewerSeat][token]);
            return (
              <button
                key={token}
                disabled={busy}
                aria-label={'Move piece ' + (token + 1)}
                onClick={() => {
                  soundEngine.vibrate(12);
                  send({ type: 'move', token });
                }}
              >
                <b>{token + 1}</b>
                <span>{to === HOME ? 'Home' : to === 0 ? 'Enter' : 'Step ' + (to + 1)}</span>
              </button>
            );
          })}
        </div>
      )}
      <span className="pocket-player">
        <b>{symbols[id]}</b>
        {v.seats[v.viewerSeat].name}
      </span>
    </div>
  );
}
