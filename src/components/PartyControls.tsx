import { createContext, useContext, useState } from 'react';
import { GAME_CATALOG, getMeta } from '../../shared/games/catalog.js';
import type { PartyAction } from '../../shared/party.js';
import type { RoomSnapshot } from '../../shared/protocol.js';
import '../styles/party.css';

export const ScreenContext = createContext<{ count: number; stop?: () => void; controller?: () => void }>({
  count: 0,
});

export function ScreenStatus({ compact = false }: { compact?: boolean }) {
  const { count, stop, controller } = useContext(ScreenContext);
  if (!count) return null;
  if (controller)
    return (
      <button type="button" className="btn btn-secondary btn-sm" onClick={controller}>
        Controller
      </button>
    );
  const label = count + (count === 1 ? ' shared screen' : ' shared screens');
  if (!stop) return <span aria-label={label}>{compact ? 'TV · ' + count : label}</span>;
  return (
    <button
      type="button"
      className="btn btn-secondary btn-sm"
      aria-label="Disconnect all screens"
      onClick={() => {
        if (confirm('Disconnect all shared screens? The game will continue.')) stop();
      }}
    >
      {compact ? 'TV · ' + count : 'Disconnect TV · ' + count}
    </button>
  );
}

export function PartyControls({
  room,
  host,
  mySeat,
  send,
  scanned,
  clear,
}: {
  room: RoomSnapshot;
  host: boolean;
  mySeat: number | null;
  send: (msg: PartyAction) => void;
  scanned: string;
  clear: () => void;
}) {
  const [code, setCode] = useState(scanned);
  const [invite, setInvite] = useState(false);
  const party = room.party;
  if (!party) return null;
  const humans = room.seats.filter((s) => s.occupantType === 'human').length;
  const votes = party.votes;
  const mine = mySeat === null ? null : votes[mySeat];
  const games = GAME_CATALOG.filter((g) => g.playable && g.maxPlayers >= humans);
  const leaders = games
    .map((g) => ({ name: g.shortName, total: votes.filter((id) => id === g.id).length }))
    .filter((g) => g.total)
    .sort((a, b) => b.total - a.total);
  return (
    <section className="party-controls" aria-label="Game night">
      {host ? (
        <details open={scanned ? true : undefined}>
          <summary>▣ &nbsp; {party.screens ? 'TV connected · ' + party.screens : 'Play on TV'}</summary>
          <p>
            Open{' '}
            <a href="/tv/" target="_blank" rel="noopener">
              {location.host}/tv
            </a>{' '}
            on a TV or laptop. Scan its QR with your phone or enter the TV code here.
          </p>
          <p>
            Pair only a screen you trust. Viewers see names, votes, scores and public moves. Your hand and
            voice stay on your phone.
          </p>
          {party.screens > 0 && (
            <button className="btn btn-secondary" onClick={() => send({ type: 'stop_screens' })}>
              Disconnect all screens
            </button>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send({ type: 'pair_screen', code, invite });
              setCode('');
              setInvite(false);
              clear();
            }}
          >
            <input
              aria-label="TV code"
              className="text-input"
              placeholder="TV code"
              autoComplete="off"
              autoCapitalize="characters"
              value={code}
              onChange={(e) =>
                setCode(
                  e.target.value
                    .toUpperCase()
                    .replace(/[^A-HJ-NP-Z2-9]/g, '')
                    .slice(0, 8),
                )
              }
            />
            <button className="btn btn-primary" disabled={code.length !== 8}>
              Pair TV
            </button>
            {!room.savedTable && (
              <label>
                <input type="checkbox" checked={invite} onChange={(e) => setInvite(e.target.checked)} /> Show
                the player join QR on this TV in the lobby
              </label>
            )}
          </form>
        </details>
      ) : (
        party.screens > 0 && (
          <p>
            ▣ &nbsp; {party.screens} shared {party.screens === 1 ? 'screen' : 'screens'} · Hands stay private
          </p>
        )
      )}
      {!room.savedTable && (
        <details>
          <summary>
            Vote for a game {leaders.length ? '· ' + votes.filter(Boolean).length + ' voted' : ''}
          </summary>
          <p>One visible vote each. Change it anytime in the lobby. The host chooses the game.</p>
          <div className="party-ballot">
            {games.map((g) => (
              <button
                type="button"
                key={g.id}
                aria-pressed={mine === g.id}
                onClick={() => send({ type: 'vote_game', gameId: mine === g.id ? null : g.id })}
              >
                {g.shortName} <b>{votes.filter((id) => id === g.id).length}</b>
              </button>
            ))}
          </div>
          {mine && <p>You picked {getMeta(mine)?.shortName}. Tap again to clear.</p>}
        </details>
      )}
      {!!leaders.length && (
        <small role="status">{leaders.map((g) => g.name + ' · ' + g.total).join('   /   ')}</small>
      )}
    </section>
  );
}
