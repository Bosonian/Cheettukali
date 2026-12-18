import { useEffect, useRef, useState } from 'react';
import { useWakeLock } from '../hooks/useWakeLock.js';
import { side } from '../../shared/games/ludo.js';
import { getMeta } from '../../shared/games/catalog.js';
import type { ScreenView } from '../../shared/party.js';
import type { ServerMessage } from '../../shared/protocol.js';
import { QrCodeBox } from './QrCodeBox.js';
import { Board, colors, symbols } from './SocialTable.js';
import { Four, Snakes } from './FamilyBoards.js';
import '../styles/tv.css';

const storageKey = 'turup_screen_resume';
function remember(token?: string) {
  try {
    if (token) sessionStorage.setItem(storageKey, token);
    else sessionStorage.removeItem(storageKey);
  } catch {
    /* Pair again after a reload if tab storage is unavailable. */
  }
}

function useScreen() {
  const [view, setView] = useState<ScreenView>();
  const [code, setCode] = useState('');
  const [status, setStatus] = useState('Connecting…');
  const socket = useRef<WebSocket>();
  const [cycle, restart] = useState(0);
  const showing = Boolean(view);
  useWakeLock(showing);
  useEffect(() => {
    if (!showing) return;
    const ws = socket.current;
    const report = () => {
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'screen_visibility', visible: !document.hidden }));
      }
    };
    report();
    document.addEventListener('visibilitychange', report);
    return () => document.removeEventListener('visibilitychange', report);
  }, [showing, cycle]);
  useEffect(() => {
    let ended = false,
      retry = 0,
      reconnect = 0,
      expiry = 0,
      last = Date.now();
    let resume = '';
    try {
      resume = sessionStorage.getItem(storageKey) ?? '';
    } catch {}
    function connect() {
      if (ended || document.hidden) return;
      clearTimeout(reconnect);
      const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
      socket.current = ws;
      ws.onopen = () => {
        if (ended) return;
        last = Date.now();
        ws.send(JSON.stringify({ type: 'open_screen', resume }));
      };
      ws.onmessage = (e) => {
        if (ended || ws !== socket.current) return;
        last = Date.now();
        const msg: ServerMessage = JSON.parse(e.data);
        switch (msg.type) {
          case 'screen_code':
            retry = 0;
            resume = '';
            remember();
            setView(undefined);
            setStatus('');
            setCode(msg.code);
            expiry = window.setTimeout(() => restart((n) => n + 1), 600000);
            break;
          case 'screen_paired':
            clearTimeout(expiry);
            resume = msg.resume;
            remember(resume);
            setCode('');
            break;
          case 'screen_view':
            retry = 0;
            setStatus('');
            setView(msg.view);
            break;
          case 'screen_end':
          case 'error':
            ended = true;
            clearTimeout(expiry);
            remember();
            setStatus(msg.type === 'error' ? msg.message : 'Screen disconnected');
            setView(undefined);
            setCode('');
            ws.close();
            break;
        }
      };
      ws.onclose = () => {
        if (ended || ws !== socket.current) return;
        clearTimeout(expiry);
        setView(undefined);
        setCode('');
        setStatus('Connection lost. Reconnecting…');
        reconnect = window.setTimeout(connect, Math.min(15000, 1000 * 2 ** retry++) + Math.random() * 350);
      };
      ws.onerror = () => ws.close();
    }
    const check = () => {
      if (ended || document.hidden) return;
      const ws = socket.current;
      if (ws?.readyState === WebSocket.OPEN) {
        if (Date.now() - last > 65000) ws.close();
        else ws.send(JSON.stringify({ type: 'ping' }));
      } else if (!ws || ws.readyState === WebSocket.CLOSED) connect();
    };
    reconnect = window.setTimeout(connect, 0);
    const heartbeat = window.setInterval(check, 25000);
    document.addEventListener('visibilitychange', check);
    return () => {
      ended = true;
      clearTimeout(reconnect);
      clearTimeout(expiry);
      clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', check);
      socket.current?.close();
    };
  }, [cycle]);

  return {
    view,
    code,
    status,
    reset: () => {
      const ws = socket.current;
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'close_screen' }));
      remember();
      setView(undefined);
      setCode('');
      setStatus('Connecting…');
      restart((n) => n + 1);
    },
  };
}

function Pair({ code }: { code: string }) {
  return (
    <section className="tv-pair">
      <div>
        <div className="tv-art" aria-hidden="true">
          <i>♣</i>
          <i>♥</i>
          <i>⚄</i>
        </div>
        <small>GAME NIGHT</small>
        <h1>
          One table.
          <br />
          <em>Every phone.</em>
        </h1>
        <p>
          Scan to host on your phone. Pick a game, tap <b>Play with friends</b>, then <b>Pair TV</b>.
        </p>
        <p>
          Already hosting? Enter this code under <b>Play on TV</b> in your lobby.
        </p>
      </div>
      <div className="tv-ticket">
        <small>HOST PAIRING CODE</small>
        <QrCodeBox value={location.origin + '/#screen=' + code} label="Scan to pair a host phone" />
        <strong data-testid="tv-code">
          {code.slice(0, 4)} {code.slice(4)}
        </strong>
        <span>Refreshes every 10 minutes</span>
      </div>
    </section>
  );
}
const readOnly = { onAction: () => {}, sharedPhone: true, colors, symbols };
function Playfield({ v }: { v: ScreenView }) {
  const b = v.board;
  if (b)
    return (
      <div className="tv-board">
        {b.gameId === 'four-in-a-row' ? (
          <Four v={b} {...readOnly} />
        ) : b.gameId === 'snakes' ? (
          <Snakes v={b} {...readOnly} />
        ) : (
          <Board view={b} onAction={() => {}} />
        )}
      </div>
    );
  if (v.phase === 'lobby')
    return v.joinCode ? (
      <div className="tv-ticket">
        <small>JOIN AS A PLAYER</small>
        <QrCodeBox value={location.origin + '/?room=' + v.joinCode + '&via=qr'} label="Join this table" />
        <strong>{v.joinCode}</strong>
        <span>Scan or enter the room code on {location.host}</span>
      </div>
    ) : (
      <div className="tv-wait">
        <div className="tv-art" aria-hidden="true">
          <i>♣</i>
          <i>♥</i>
          <i>⚄</i>
        </div>
        <p>Join from your host’s invitation</p>
      </div>
    );
  return (
    <div className="tv-felt">
      {!v.cards.length ? (
        <div className="tv-wait">
          <div className="tv-art" aria-hidden="true">
            <i>♣</i>
            <i>♥</i>
            <i>♠</i>
          </div>
          <p>{v.result ?? v.phase.replaceAll('_', ' ')}</p>
        </div>
      ) : (
        v.cards.map(({ label, rank, suit }, i) => (
          <div className="tv-play" key={i}>
            <div className={'tv-card' + ('♥♦'.includes(suit) ? ' red' : '')}>
              <small>{rank}</small>
              {suit}
            </div>
            <span>{label}</span>
          </div>
        ))
      )}
    </div>
  );
}
function Table({ v }: { v: ScreenView }) {
  const lobby = v.phase === 'lobby';
  return (
    <section className="tv-table">
      <div className="tv-scores">
        <small>{lobby ? 'IN THE LOBBY' : v.phase.replaceAll('_', ' ').toUpperCase()}</small>
        <h1>{getMeta(v.gameId)?.shortName}</h1>
        <p role="status">
          {v.result ??
            (lobby
              ? 'The host starts the game'
              : v.turn === undefined
                ? 'Check your phones'
                : v.seats[v.turn].name + '’s turn')}
        </p>
        <div className="tv-roster">
          {v.seats.map((s, i) => {
            const id = v.board && 'positions' in v.board ? side(i, v.seats.length) : i;
            const vote = v.votes[i];
            return (
              <div key={i} className={v.turn === i ? 'active' : ''}>
                <b style={{ backgroundColor: colors[id] ?? '#695172' }}>{v.board ? symbols[id] : i + 1}</b>
                <span>
                  {s.name || 'Open seat'}
                  {s.name && !s.connected && !s.isBot ? ' · away' : ''}
                </span>
                <em>{lobby && vote ? getMeta(vote)?.shortName : v.labels[i]}</em>
              </div>
            );
          })}
        </div>
        <div className="tv-details">
          {v.details.map((text) => (
            <span key={text}>{text}</span>
          ))}
        </div>
      </div>
      <Playfield v={v} />
    </section>
  );
}
export default function PartyScreen() {
  const { view, code, status, reset } = useScreen();
  return (
    <main className="turup-tv">
      <header>
        <span>
          <img src="/icons/icon-192.png" width="46" height="46" alt="" />
          Turup <small>TV</small>
        </span>
        <nav>
          {document.fullscreenEnabled && (
            <button
              onClick={() =>
                void (
                  document.fullscreenElement
                    ? document.exitFullscreen()
                    : document.documentElement.requestFullscreen()
                ).catch(() => {})
              }
            >
              Full screen
            </button>
          )}
          <button onClick={reset}>{view ? 'Disconnect' : 'New code'}</button>
        </nav>
      </header>
      {view ? <Table v={view} /> : code ? <Pair code={code} /> : <h2 role="status">{status}</h2>}
      <footer>
        <span>♣ &nbsp; {location.host}/tv</span>
        <span>Play on your phone · Hands stay private</span>
      </footer>
    </main>
  );
}
