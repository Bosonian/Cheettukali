import { memo, useLayoutEffect, useRef } from 'react';
import { jumps, type SnakesView } from '../../shared/games/snakes.js';
import { COLS, ROWS, landingCell, type FourView } from '../../shared/games/fourInRow.js';
import type { AnyGameAction } from '../../shared/games/index.js';
import { ResultShare } from './ResultShare.js';
import { Support } from './Support.js';
import '../styles/family.css';

type FamilyView = SnakesView | FourView;
interface Controls {
  onAction: (action: AnyGameAction) => void;
  colors: string[];
  symbols: string[];
  sharedPhone: boolean;
}

function turn(v: FamilyView, sharedPhone: boolean) {
  const seat = v.currentSeat;
  return !sharedPhone && seat === v.viewerSeat ? 'Your turn' : v.seats[seat].name + '’s turn';
}

export default function FamilyBoards({
  view,
  onLeave,
  ...controls
}: Controls & { view: FamilyView; onLeave: () => void }) {
  const over = view.phase === 'match_over';
  return (
    <div className={over ? 'family-over' : 'family-play'}>
      {over && (
        <div className="family-finish" role="status">
          <strong>
            {view.winnerSeat === null ? 'It’s a draw!' : view.seats[view.winnerSeat].name + ' wins!'}
          </strong>
          {view.gameId === 'snakes' ? 'Square 100 · ' + view.rolls + ' rolls' : view.moves + ' moves'}
        </div>
      )}
      {view.gameId === 'snakes' ? <Snakes v={view} {...controls} /> : <Four v={view} {...controls} />}
      {over && (
        <div className="claims family-replay">
          <button className="btn btn-primary" onClick={() => controls.onAction({ type: 'new_match' })}>
            Rematch
          </button>
          <ResultShare view={view} leave={onLeave} />
          <Support />
        </div>
      )}
    </div>
  );
}

function point(square: number) {
  const row = Math.floor((square - 1) / 10);
  const x = (square - 1) % 10;
  return { x: (row % 2 ? 9 - x : x) * 50 + 27, y: (9 - row) * 50 + 29 };
}
function Jump({ start, end }: { start: number; end: number }) {
  const p = point(start),
    q = point(end);
  const len = Math.hypot(q.x - p.x, q.y - p.y);
  const angle = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
  const transform = 'translate(' + p.x + ' ' + p.y + ') rotate(' + angle + ')';
  if (end > start) {
    const n = Math.max(2, Math.round(len / 14));
    return (
      <g transform={transform} strokeLinecap="round">
        <path d={'M0 -7H' + len + 'M0 7H' + len} stroke="#743e21" strokeWidth="5" />
        {Array.from({ length: n }, (_, i) => (
          <path key={i} d={'M' + ((i + 0.5) * len) / n + ' -7v14'} stroke="#ae641d" strokeWidth="4" />
        ))}
        <path d={'M0 -7H' + len + 'M0 7H' + len} stroke="#f8bf56" strokeWidth="1.8" />
      </g>
    );
  }
  const bend = Math.min(len / 4, 24);
  const wave = 'M0 0 C' + len / 3 + ' ' + bend * 2 + ' ' + len * 0.65 + ' ' + -bend * 2 + ' ' + len + ' 0';
  const ink = start % 2 ? '#923751' : '#235465',
    body = start % 2 ? '#e46555' : '#27968c';
  return (
    <g transform={transform}>
      <path d={wave} stroke={ink} strokeWidth="12" fill="none" strokeLinecap="round" />
      <path d={wave} stroke={body} strokeWidth="8" fill="none" />
      <path d={wave} stroke="#fff1b1" strokeWidth="4" strokeDasharray="3 10" fill="none" />
      <path d="M-9 0h-7l-4 -4m4 4l-4 4" stroke="#ad3541" strokeWidth="2" fill="none" />
      <ellipse rx="11" ry="10" fill={body} stroke={ink} strokeWidth="2" />
      {[-4, 4].map((y) => (
        <g key={y}>
          <circle cx="-4" cy={y} r="3" fill="white" />
          <circle cx="-5" cy={y} r="1.6" fill="#192724" />
        </g>
      ))}
    </g>
  );
}
const RaceArt = memo(function RaceArt() {
  return (
    <>
      {Array.from({ length: 100 }, (_, i) => {
        const { x, y } = point(i + 1);
        return (
          <rect
            key={i}
            x={x - 27}
            y={y - 29}
            width="50"
            height="50"
            fill={i === 99 ? '#ffc14d' : i % 2 ? '#ffefd0' : '#b9e2cd'}
            stroke="#fffbee"
            strokeWidth="1.4"
          />
        );
      })}
      {Object.entries(jumps).map(([a, b]) => (
        <Jump key={a} start={Number(a)} end={b} />
      ))}
      {Array.from({ length: 100 }, (_, i) => {
        const { x, y } = point(i + 1);
        return (
          <text
            key={i}
            x={x - 23}
            y={y - 12}
            fill="#143d37"
            stroke="#fff6dd"
            strokeWidth="3"
            paintOrder="stroke"
            fontWeight="800"
            fontSize="16"
          >
            {i + 1}
          </text>
        );
      })}
      <path d="M13 25l9 6 6-10 6 10 9-6-4 15H17Z" fill="#9b4c15" />
    </>
  );
});
function Die({ value }: { value: number | null }) {
  return (
    <span className="die" role="img" aria-label={value ? 'Rolled ' + value : 'Ready to roll'}>
      {value ? '⚀⚁⚂⚃⚄⚅'[value - 1] : '·'}
    </span>
  );
}
export function Snakes({ v, sharedPhone, onAction, symbols, colors }: Controls & { v: SnakesView }) {
  const move = v.last;
  const lastRoll = useRef(v.rolls);
  const piece = useRef<SVGGElement>(null);
  // Walk the numbered path first, then take the jump. Do not replay old rolls on reconnect.
  useLayoutEffect(() => {
    if (v.rolls === lastRoll.current) return;
    lastRoll.current = v.rolls;
    const token = piece.current;
    if (
      !token?.animate ||
      !move ||
      move.landed > 100 ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const start = Math.max(1, move.from);
    const jump = move.landed !== move.to;
    const duration = move.die * 55 + (jump ? 250 : 0);
    const path = Array.from({ length: move.landed - start + 1 }, (_, step) => {
      const { x, y } = point(start + step);
      return { transform: 'translate(' + x + 'px,' + y + 'px)', offset: (step * 55) / duration };
    });
    path.push({ transform: token.style.transform, offset: 1 });
    const animation = token.animate(path, duration);
    return () => animation.cancel();
  }, [v.rolls]);
  const report = !move
    ? 'Start before 1 · Finish exactly on 100'
    : v.seats[move.seat].name +
      ' rolled ' +
      move.die +
      ' · ' +
      (move.landed > 100
        ? 'Too far. Stay on ' + move.from
        : move.landed === move.to
          ? 'Now on ' + move.to
          : (move.to > move.landed ? 'Ladder! ' : 'Snake! ') + move.landed + ' → ' + move.to);
  return (
    <div className="race snake-race">
      <svg
        className="snake-map"
        viewBox="0 0 500 500"
        role="img"
        aria-label="Snakes and Ladders board, from 1 at bottom left to 100 at top left"
      >
        <RaceArt />
        {v.squares.map((square, seat) => {
          if (!square) return null;
          const { x, y } = point(square);
          const sharing = v.squares.filter((n) => n === square).length > 1;
          const px = x + (sharing ? (seat % 2 ? 10 : -10) : 0),
            py = y + (sharing ? (seat > 1 ? 10 : -8) : 0);
          const r = sharing ? 10 : 16;
          return (
            <g
              key={seat}
              className="race-token"
              ref={move?.seat === seat ? piece : undefined}
              style={{ transform: 'translate(' + px + 'px,' + py + 'px)' }}
            >
              <circle r={r + 2} fill="#132926" />
              <circle r={r} fill={colors[seat]} stroke="white" strokeWidth="2" />
              <text y={r * 0.37} fontSize={r * 1.1} textAnchor="middle" fill="white">
                {symbols[seat]}
              </text>
            </g>
          );
        })}
      </svg>
      {v.phase !== 'match_over' && (
        <div className="dice-panel">
          <strong>
            {turn(v, sharedPhone)}
            {move?.seat === v.currentSeat ? ' · Roll again' : ''}
          </strong>
          <p role="status">{report}</p>
          <div className="claims">
            <Die key={v.rolls} value={move?.die ?? null} />
            <button
              className="btn btn-primary"
              disabled={v.viewerSeat !== v.currentSeat}
              onClick={() => onAction({ type: 'roll' })}
            >
              Roll dice
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Four({ v, onAction, sharedPhone, colors, symbols }: Controls & { v: FourView }) {
  const over = v.phase === 'match_over';
  return (
    <div className="four-game">
      {!over && (
        <p role="status">
          <strong>{turn(v, sharedPhone)}</strong> ·{' '}
          {v.currentSeat === v.viewerSeat ? 'Pick a column' : 'Waiting for a move'}
        </p>
      )}
      <div className="four-grid" role="group" aria-label="Four in a Row">
        {Array.from({ length: COLS }, (_, column) => {
          const landing = landingCell(v.grid, column);
          const cells = Array.from({ length: ROWS }, (_, i) => i * COLS + column);
          const contents = cells
            .map((i) => (v.grid[i] === null ? 'empty' : v.seats[v.grid[i]!].name))
            .join(', ');
          return (
            <button
              key={column}
              disabled={over || v.currentSeat !== v.viewerSeat || landing === -1}
              aria-label={
                'Column ' + (column + 1) + (landing < 0 ? ', full' : '') + ', from top: ' + contents
              }
              onClick={() => onAction({ type: 'drop_piece', column })}
            >
              <span aria-hidden="true">{landing < 0 ? '–' : column + 1}</span>
              {cells.map((i) => {
                const owner = v.grid[i];
                return (
                  <span
                    key={i}
                    className={
                      'four-hole' +
                      (v.winningLine.includes(i) ? ' line' : '') +
                      (i === v.lastCell ? ' latest' : '')
                    }
                  >
                    {owner !== null && <b style={{ backgroundColor: colors[owner] }}>{symbols[owner]}</b>}
                  </span>
                );
              })}
            </button>
          );
        })}
      </div>
      {!over && <small>Make four across, down or diagonally.</small>}
    </div>
  );
}
