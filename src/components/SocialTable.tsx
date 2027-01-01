import { ScreenStatus } from './PartyControls.js';
import { VoiceButton } from './VoiceControls.js';
import type { SnakesView } from '../../shared/games/snakes.js';
import type { FourView } from '../../shared/games/fourInRow.js';
import { getMeta } from '../../shared/games/catalog.js';
import { lazy, useEffect, useState } from 'react';
import { STANDARD_RANKS, type Rank } from '../../shared/cards.js';
import type { AnyGameAction } from '../../shared/games/index.js';
import type { BluffView } from '../../shared/games/bluff.js';
import { cell, destination, HOME, SAFE, side, type LudoView } from '../../shared/games/ludo.js';
import type { RegionLocale } from '../../shared/regions.js';
import { PlayingCard } from './PlayingCard.js';
import { ReactionTray } from './ReactionTray.js';
import { ResultShare } from './ResultShare.js';
import { Support } from './Support.js';
import '../styles/social.css';

const FamilyBoards = lazy(() => import('./FamilyBoards.js'));

interface Actions {
  onAction: (a: AnyGameAction) => void;
}
interface Props extends Actions {
  view: BluffView | LudoView | SnakesView | FourView;
  sharedPhone?: boolean;
  locale: RegionLocale;
  rules: () => void;
  onSendEmote?: (id: string) => void;
  emotesBySeat?: Record<number, { emote: string }>;
  onLeave: () => void;
  isHost?: boolean;
  onReturnToLobby?: () => void;
}
export const colors = ['#b93846', '#11755f', '#ae5b08', '#365bb2'];
export const symbols = ['◆', '●', '▲', '■'];
export function SocialTable({
  view: v,
  sharedPhone = false,
  onAction,
  onLeave,
  onSendEmote,
  emotesBySeat,
  locale,
  rules,
  isHost,
  onReturnToLobby,
}: Props) {
  const title = getMeta(v.gameId)?.shortName;
  const family = v.gameId === 'snakes' || v.gameId === 'four-in-a-row';
  return (
    <section className={family ? 'social-table family-table' : 'social-table'}>
      <header>
        <strong>{title}</strong>
        <VoiceButton />
        <ScreenStatus compact />
        {onSendEmote && <ReactionTray send={onSendEmote} lang={locale} />}
        <button onClick={rules}>Rules</button>
        {isHost && <button onClick={onReturnToLobby}>Lobby</button>}
        <button
          onClick={() => {
            if (v.phase === 'match_over' || confirm('Leave this game?')) onLeave();
          }}
        >
          Leave
        </button>
      </header>
      <div className="social-seats">
        {v.seats.map((s, i) => {
          const hero = family ? i : side(i, v.seats.length);
          return (
            <span key={i} className={v.phase !== 'match_over' && v.currentSeat === i ? 'turn' : ''}>
              {(family || 'positions' in v) && <b style={{ color: colors[hero] }}>{symbols[hero]}</b>}{' '}
              {s.name}
              {!s.connected && !s.isBot ? ' (away)' : ''}
              {family && !sharedPhone && i === v.viewerSeat && ' (you)'}
              {v.gameId !== 'four-in-a-row' && ' · '}
              {v.gameId === 'snakes'
                ? v.squares[i] || 'Start'
                : 'cardCount' in s
                  ? s.cardCount + ' cards'
                  : 'positions' in v
                    ? v.positions[i].filter((p) => p === HOME).length + ' home'
                    : ''}
              {emotesBySeat?.[i] && <em>{emotesBySeat[i].emote}</em>}
            </span>
          );
        })}
      </div>
      {family ? (
        <FamilyBoards
          view={v}
          onAction={onAction}
          onLeave={onLeave}
          sharedPhone={sharedPhone}
          colors={colors}
          symbols={symbols}
        />
      ) : v.phase === 'match_over' ? (
        <section className="social-end panel stack">
          <h2>{v.seats[v.winnerSeat!].name} wins!</h2>
          <p>
            {v.gameId === 'bluff'
              ? v.plays + ' plays'
              : v.rolls + ' rolls · ' + v.captures[v.winnerSeat!] + ' captures'}
          </p>
          <button className="btn btn-primary" onClick={() => onAction({ type: 'new_match' })}>
            Rematch
          </button>
          <ResultShare view={v} leave={onLeave} />
          <Support />
        </section>
      ) : v.gameId === 'bluff' ? (
        <Bluff view={v} onAction={onAction} />
      ) : (
        <Board view={v} onAction={onAction} />
      )}
    </section>
  );
}

export function Bluff({ view: v, onAction, handOnly }: Actions & { view: BluffView; handOnly?: boolean }) {
  const [ids, set] = useState<string[]>([]);
  const [rank, select] = useState<Rank>('A');
  const [now, tick] = useState(Date.now);
  const mine = v.phase === 'declare' && v.currentSeat === v.viewerSeat;
  useEffect(() => {
    set([]);
  }, [v.plays, v.viewerSeat]);
  useEffect(() => {
    if (v.phase !== 'challenge' || v.handoff) return;
    tick(Date.now());
    const t = setInterval(() => tick(Date.now()), 200);
    return () => clearInterval(t);
  }, [v.phase, v.handoff, v.deadline]);
  return (
    <div className="bluff">
      {!handOnly && <div className="pile" key={v.plays}>
        {v.exposed.length ? (
          v.exposed.map((card) => <PlayingCard key={card.id} card={card} showPoints={false} flipReveal />)
        ) : v.pileSize > 0 ? (
          <>
            <PlayingCard faceDown />
            <b>{v.pileSize} in pile</b>
          </>
        ) : (
          <span>New pile</span>
        )}
      </div>}
      <p role="status">{v.statusMessage}</p>
      {v.phase === 'challenge' && (
        <div className="claims">
          {!v.handoff && <strong>{Math.max(0, Math.ceil((v.deadline - now) / 1000))}s</strong>}
          {v.lastSeat !== v.viewerSeat && (
            <button className="btn btn-primary" onClick={() => onAction({ type: 'challenge' })}>
              Call Bluff!
            </button>
          )}
          {v.handoff && (
            <button className="btn btn-secondary" onClick={() => onAction({ type: 'accept' })}>
              Accept
            </button>
          )}
        </div>
      )}
      {mine ? (
        <div className="claims">
          {v.rank ? (
            <b>Rank · {v.rank}</b>
          ) : (
            <label>
              Claim{' '}
              <select value={rank} onChange={(e) => select(e.target.value as Rank)}>
                {STANDARD_RANKS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
          )}
          <button
            className="btn btn-primary"
            disabled={!ids.length}
            onClick={() => onAction({ type: 'declare', ids, rank: v.rank ?? rank })}
          >
            Play {ids.length || '1–4'} × {v.rank ?? rank}
          </button>
          {v.rank && (
            <button className="btn btn-secondary" onClick={() => onAction({ type: 'skip' })}>
              Pass
            </button>
          )}
        </div>
      ) : (
        v.phase === 'declare' && <p>{v.seats[v.currentSeat].name} to play</p>
      )}
      <div className="bluff-hand">
        {v.myHand.map((c) => (
          <PlayingCard
            card={c}
            size="sm"
            key={c.id}
            playable={mine}
            selected={ids.includes(c.id)}
            showPoints={false}
            onClick={() =>
              set(ids.includes(c.id) ? ids.filter((i) => i !== c.id) : ids.length < 4 ? [...ids, c.id] : ids)
            }
          />
        ))}
      </div>
    </div>
  );
}
type XY = [number, number];
function rotate([x, y]: XY, n: number): XY {
  for (let i = 0; i < n; i++) [x, y] = [14 - y, x];
  return [x, y];
}
const arm: XY[] = [
  [1, 6],
  [2, 6],
  [3, 6],
  [4, 6],
  [5, 6],
  [6, 5],
  [6, 4],
  [6, 3],
  [6, 2],
  [6, 1],
  [6, 0],
  [7, 0],
  [8, 0],
];
export const track = [0, 1, 2, 3].flatMap((n) => arm.map((c) => rotate(c, n)));
// Lay out pieces in screen space so their numbers stay upright after the board rotates.
function stackStyle(index: number, count: number, home: boolean) {
  if (count === 1) return {};
  const columns = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / columns);
  const row = Math.floor(index / columns);
  const inRow = Math.min(columns, count - row * columns);
  const size = Math.min(5.8, (home ? 17 : 7.2) / columns);
  return {
    width: size + '%',
    height: size + '%',
    fontSize: size * 0.74 + 'cqw',
    marginLeft: ((index % columns) - (inRow - 1) / 2) * size + '%',
    marginTop: (row - (rows - 1) / 2) * size + '%',
  };
}

export function Board({ view: v, onAction }: Actions & { view: LudoView }) {
  const mine = v.viewerSeat === v.currentSeat;
  const [hover, setHover] = useState(-1);
  const n = v.seats.length;
  const referenceSeat = Math.max(0, v.viewerSeat); // Shared displays follow seat zero.
  const viewerSide = side(referenceSeat, n);
  const shift = (3 - viewerSide + 4) % 4;
  const place = ([x, y]: XY) => {
    return { left: ((x + 0.5) * 100) / 15 + '%', top: ((y + 0.5) * 100) / 15 + '%' };
  };
  function position(s: number, p: number, t: number): XY {
    const area = side(s, n);
    if (p === -1) {
      // Rotate the yard, but lay out its numbered pieces in reading order.
      const [x, y] = rotate([2.5, 2.5], (area + shift) % 4);
      return [x + (t % 2 ? 1.5 : -1.5), y + (v.gameId === 'quick-ludo' ? 0 : t >= 2 ? 1.5 : -1.5)];
    }
    if (p === HOME) return [7, 7];
    return p >= 51 ? rotate([p - 50, 7], (area + shift) % 4) : rotate(track[cell(v, s, p)], shift);
  }
  // Move buttons use one-based progress along the viewer's route, including the home lane.
  const markers = new Map<number, number>();
  for (let step = 5; step <= 50; step += 5) markers.set(cell(v, referenceSeat, step - 1), step);
  const tokens = v.positions.flatMap((tokens, s) =>
    tokens.map((p, t) => ({ s, p, t, xy: position(s, p, t) })),
  );
  const preview = mine && v.legal.includes(hover) ? hover : mine ? v.legal[0] : undefined;
  return (
    <div className="race">
      <div className="board" aria-label="Ludo board">
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <div
              className="yard"
              style={{ ...place(rotate([2.5, 2.5], (i + shift) % 4)), background: colors[i] }}
            >
              {symbols[i]}
            </div>
            {Array.from({ length: 6 }, (_, j) => (
              <i
                key={j}
                className="square"
                style={{
                  ...place(rotate([j + 1, 7], (i + shift) % 4)),
                  background: colors[i],
                  color: 'white',
                }}
              >
                {i === viewerSide && j === 3 ? <b className="ludo-step">55</b> : '·'}
              </i>
            ))}
          </div>
        ))}
        {track.map((xy, i) => {
          const marker = markers.get(i);
          const symbol = i % 13 === 0 ? symbols[i / 13] : SAFE.includes(i) ? '★' : '';
          return (
            <i
              key={i}
              className={'square' + (marker ? ' milestone' : '')}
              style={{ ...place(rotate(xy, shift)), color: colors[Math.floor(i / 13)] }}
            >
              {symbol && <span>{symbol}</span>}
              {marker && <b className="ludo-step">{marker}</b>}
            </i>
          );
        })}
        <span className="board-heart">✦</span>
        {preview !== undefined && (
          <i
            className="destination"
            style={place(
              position(v.currentSeat, destination(v, v.positions[v.currentSeat][preview]), preview),
            )}
          />
        )}
        {tokens.map((token) => {
          const { s, t, xy, p } = token;
          const area = side(s, n);
          const legal = mine && v.viewerSeat === s && v.legal.includes(t);
          const stack = tokens.filter((other) => other.xy[0] === xy[0] && other.xy[1] === xy[1]);
          const label = v.seats[s].name + ' piece ' + (t + 1);
          return (
            <button
              key={s + '-' + t}
              aria-label={label}
              title={label}
              onFocus={() => setHover(t)}
              onPointerEnter={() => setHover(t)}
              disabled={!legal}
              className={
                'piece' +
                (legal ? ' movable' : '') +
                (p === -1 ? ' in-yard' : '') +
                (stack.length > 1 ? ' stacked' : '')
              }
              style={{
                ...place(xy),
                backgroundColor: colors[area],
                ...stackStyle(stack.indexOf(token), stack.length, p === HOME),
              }}
              onClick={() => onAction({ type: 'move', token: t })}
            >
              {t + 1}
              {p >= 0 && p < HOME && stack.length === 1 && (
                <span className="piece-mark" aria-hidden="true" style={{ color: colors[area] }}>
                  {symbols[area]}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="dice-panel">
        <strong>{mine ? 'Your turn' : v.seats[v.currentSeat].name + '’s turn'}</strong>
        <p key={v.rolls + v.phase} className={v.lastMove?.capture ? 'capture' : ''} role="status">
          {v.statusMessage}
        </p>
        <div className={mine && v.legal.length >= 3 ? 'claims ludo-moves' : 'claims'}>
          <span className="die" key={v.rolls} aria-label={'Die ' + (v.lastRoll ?? 'ready')}>
            {v.lastRoll ? '⚀⚁⚂⚃⚄⚅'[v.lastRoll - 1] : '·'}
          </span>
          {v.phase === 'rolling' ? (
            <button className="btn btn-primary" disabled={!mine} onClick={() => onAction({ type: 'roll' })}>
              Roll dice
            </button>
          ) : (
            mine &&
            v.legal.map((t) => (
              <button
                key={t}
                className="btn btn-primary"
                onFocus={() => setHover(t)}
                onPointerEnter={() => setHover(t)}
                onClick={() => onAction({ type: 'move', token: t })}
              >
                #{t + 1} →{' '}
                {destination(v, v.positions[v.currentSeat][t]) === HOME
                  ? 'Home'
                  : destination(v, v.positions[v.currentSeat][t]) + 1}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
