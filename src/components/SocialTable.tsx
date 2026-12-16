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
const colors = ['#b93846', '#11755f', '#ae5b08', '#365bb2'];
const symbols = ['◆', '●', '▲', '■'];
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
        </section>
      ) : v.gameId === 'bluff' ? (
        <Bluff view={v} onAction={onAction} />
      ) : (
        <Board view={v} onAction={onAction} />
      )}
    </section>
  );
}

function Bluff({ view: v, onAction }: Actions & { view: BluffView }) {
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
      <div className="pile" key={v.plays}>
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
      </div>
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
function Board({ view: v, onAction }: Actions & { view: LudoView }) {
  const mine = v.viewerSeat === v.currentSeat;
  const [hover, setHover] = useState(-1);
  const n = v.seats.length;
  const shift = (3 - side(v.viewerSeat, n) + 4) % 4;
  const place = (xy: XY) => {
    const [x, y] = rotate(xy, shift);
    return { left: ((x + 0.5) * 100) / 15 + '%', top: ((y + 0.5) * 100) / 15 + '%' };
  };
  function position(s: number, p: number, t: number): XY {
    const area = side(s, n);
    if (p === -1) return rotate([t % 2 ? 4 : 1, t >= 2 ? 4 : 1], area);
    if (p === HOME) return [7, 7];
    return p >= 51 ? rotate([p - 50, 7], area) : track[cell(v, s, p)];
  }
  const count = new Map<string, number>();
  const tokens = v.positions.flatMap((tokens, s) =>
    tokens.map((p, t) => ({ s, p, t, xy: position(s, p, t) })),
  );
  const preview = mine && v.legal.includes(hover) ? hover : mine ? v.legal[0] : undefined;
  return (
    <div className="race">
      <div className="board" aria-label="Ludo board">
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <div className="yard" style={{ ...place(rotate([2.5, 2.5], i)), background: colors[i] }}>
              {symbols[i]}
            </div>
            {Array.from({ length: 6 }, (_, j) => (
              <i
                key={j}
                className="square"
                style={{ ...place(rotate([j + 1, 7], i)), background: colors[i], color: 'white' }}
              >
                ·
              </i>
            ))}
          </div>
        ))}
        {track.map((xy, i) => (
          <i key={i} className="square" style={{ ...place(xy), color: colors[Math.floor(i / 13)] }}>
            {i % 13 === 0 ? symbols[i / 13] : SAFE.includes(i) ? '★' : ''}
          </i>
        ))}
        <span className="board-heart">✦</span>
        {preview !== undefined && (
          <i
            className="destination"
            style={place(
              position(v.currentSeat, destination(v, v.positions[v.currentSeat][preview]), preview),
            )}
          />
        )}
        {tokens.map(({ s, t, xy }) => {
          const key = xy.join(),
            order = count.get(key) ?? 0;
          count.set(key, order + 1);
          const area = side(s, n),
            legal = mine && v.viewerSeat === s && v.legal.includes(t);
          const offset = order ? ((order % 3) - 1) * 0.95 : 0;
          return (
            <button
              key={s + '-' + t}
              aria-label={v.seats[s].name + ' piece ' + (t + 1)}
              onFocus={() => setHover(t)}
              onPointerEnter={() => setHover(t)}
              disabled={!legal}
              className={'piece' + (legal ? ' movable' : '')}
              style={{
                ...place(xy),
                background: colors[area],
                marginLeft: offset + '%',
                marginTop: order ? (order % 2) * 2 - 1 + '%' : 0,
              }}
              onClick={() => onAction({ type: 'move', token: t })}
            >
              {symbols[area]}
            </button>
          );
        })}
      </div>
      <div className="dice-panel">
        <strong>{mine ? 'Your turn' : v.seats[v.currentSeat].name + '’s turn'}</strong>
        <p key={v.rolls + v.phase} className={v.lastMove?.capture ? 'capture' : ''} role="status">
          {v.statusMessage}
        </p>
        <div className="claims">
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
