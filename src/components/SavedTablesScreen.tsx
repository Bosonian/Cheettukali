import { useState } from 'react';
import { GAME_CATALOG, getGameDefinition } from '../../shared/games/index.js';
import { SavedTablePreview, SavedTableSettings } from '../../shared/protocol.js';
import { RegionProfile } from '../../shared/regions.js';
import { SavedTableAccess } from '../utils/savedTables.js';

interface Props {
  tables: SavedTableAccess[];
  isInvite: boolean;
  supported: boolean | null;
  preview: SavedTablePreview | null;
  connected: boolean;
  busy: boolean;
  error: string;
  playerName: string;
  regionProfile: RegionProfile;
  onChangeName: (name: string) => void;
  onCreate: (settings: SavedTableSettings) => void;
  onOpen: (key: string) => void;
  onJoin: (seat?: number) => void;
  onRefresh: () => void;
  onBack: () => void;
}

const playableGames = GAME_CATALOG.filter((game) => game.playable);

function defaultSeatCount(gameId: string): number {
  const game = getGameDefinition(gameId)?.meta;
  return game?.exactPlayers ?? Math.min(4, game?.maxPlayers ?? 4);
}

export function SavedTablesScreen({
  tables, isInvite, supported, preview, connected, busy, error, playerName, regionProfile,
  onChangeName, onCreate, onOpen, onJoin, onRefresh, onBack,
}: Props) {
  const [name, setName] = useState('');
  const [gameId, setGameId] = useState(playableGames[0].id);
  const [seatCount, setSeatCount] = useState(() => defaultSeatCount(gameId));
  const [targetScore, setTargetScore] = useState(6);
  const [selectedSeat, setSelectedSeat] = useState<number | null>(null);
  const [recoveryKey, setRecoveryKey] = useState('');
  const game = getGameDefinition(gameId)?.meta;
  const min = game?.exactPlayers ?? game?.minPlayers ?? 4;
  const max = game?.exactPlayers ?? game?.maxPlayers ?? 4;
  const labels = regionProfile.gameLabels;
  const previewGame = preview && getGameDefinition(preview.gameId)?.meta;
  const availableSeats = preview?.seats.filter((seat) => seat.available) ?? [];
  const seat = availableSeats.some((slot) => slot.seat === selectedSeat)
    ? selectedSeat
    : availableSeats[0]?.seat ?? null;
  const disabled = !connected || !supported || busy;

  return (
    <main className="saved-tables-screen panel stack">
      <header className="saved-tables-header">
        <h1 className="brand-title">{isInvite ? preview?.name ?? 'Saved table invite' : 'Saved Tables'}</h1>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onBack} disabled={busy && connected}>Back to games</button>
      </header>
      {error && <p className="saved-table-error" role="alert">{error}</p>}
      {!connected && <p className="muted" role="status">Connecting to the table server…</p>}
      {connected && supported === false && !preview && !error && !busy && isInvite && (
        <p className="muted">Saved table invites open on hosted Turup. Use the original link from the host.</p>
      )}
      {(!isInvite || preview) && (
        <label className="saved-table-field">
          <span className="field-label">Your player name</span>
          <input className="text-input" value={playerName} maxLength={18} onChange={(event) => onChangeName(event.target.value)} />
        </label>
      )}

      {isInvite ? (
        <>
          {preview && (
            <form className="stack" onSubmit={(event) => {
              event.preventDefault();
              if (!disabled && (preview.returningSeat !== null || seat !== null)) onJoin(seat ?? undefined);
            }}>
              <p className="muted saved-table-summary">
                {labels[preview.gameId]?.name ?? previewGame?.name} · {preview.seatCount} seats
              </p>
              {preview.returningSeat === null && availableSeats.length > 0 && (
                <label className="saved-table-field">
                  <span className="field-label">Choose an open seat</span>
                  <select className="text-input" value={seat ?? ''} onChange={(event) => setSelectedSeat(Number(event.target.value))}>
                    {availableSeats.map((slot) => (
                      <option key={slot.seat} value={slot.seat}>
                        Seat {slot.seat + 1}{previewGame?.teamBased ? ` · Team ${slot.team === 0 ? 'A' : 'B'}` : ''}{slot.label ? ` · ${slot.label}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {preview.returningSeat === null && availableSeats.length === 0 && (
                <p className="muted">
                  {preview.status === 'playing' ? 'A match is in progress. Try again when the host returns to the lobby.' : 'All guest seats are taken.'}
                </p>
              )}
              <div className="saved-table-actions">
                <button className="btn btn-primary" type="submit" disabled={disabled || (preview.returningSeat === null && seat === null)}>
                  {preview.returningSeat !== null ? 'Rejoin table' : 'Join table'}
                </button>
                <button className="btn btn-secondary" type="button" disabled={disabled} onClick={onRefresh}>Refresh seats</button>
              </div>
            </form>
          )}
          {connected && (busy || supported === null) && !preview && <p role="status" className="muted">Loading the saved table…</p>}
          {error && !preview && (
            <button type="button" className="btn btn-secondary" disabled={disabled} onClick={onRefresh}>Try again</button>
          )}
        </>
      ) : (
        <>
          {tables.length > 0 && (
            <ul className="saved-table-list" aria-label="Your saved tables">
              {tables.map((table) => (
                <li key={table.id}>
                  <div>
                    <strong>{table.name}</strong>
                    <div className="muted">{labels[table.gameId]?.name ?? getGameDefinition(table.gameId)?.meta.name}</div>
                  </div>
                  <button type="button" className="btn btn-secondary" disabled={disabled} aria-label={`Open as host for ${table.name}`} onClick={() => onOpen(table.recoveryKey)}>
                    Open as host
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form className="stack saved-table-form" onSubmit={(event) => {
            event.preventDefault();
            if (!disabled && name.trim()) onCreate({ name, gameId, seatCount, targetScore });
          }}>
            <h2 className="panel-title">Create a saved table</h2>
            <label className="saved-table-field">
              <span className="field-label">Table name</span>
              <input className="text-input" value={name} onChange={(event) => setName(event.target.value)} maxLength={40} required />
            </label>
            <div className="saved-table-fields">
              <label className="saved-table-field">
                <span className="field-label">Game</span>
                <select className="text-input" value={gameId} onChange={(event) => {
                  setGameId(event.target.value);
                  setSeatCount(defaultSeatCount(event.target.value));
                }}>
                  {playableGames.map((item) => <option value={item.id} key={item.id}>{labels[item.id]?.name ?? item.name}</option>)}
                </select>
              </label>
              <label className="saved-table-field">
                <span className="field-label">Seats</span>
                <select className="text-input" value={seatCount} onChange={(event) => setSeatCount(Number(event.target.value))}>
                  {Array.from({ length: max - min + 1 }, (_, index) => min + index).map((count) => (
                    <option key={count} value={count}>{count}</option>
                  ))}
                </select>
              </label>
              {game?.teamBased && (
                <label className="saved-table-field">
                  <span className="field-label">Target score</span>
                  <select className="text-input" value={targetScore} onChange={(event) => setTargetScore(Number(event.target.value))}>
                    {[4, 6, 8].map((score) => <option key={score} value={score}>{score} pts</option>)}
                  </select>
                </label>
              )}
            </div>
            <button className="btn btn-primary" type="submit" disabled={disabled || !name.trim()}>
              Create saved table
            </button>
          </form>
          <details className="saved-table-form">
            <summary>Restore a table</summary>
            <form className="stack" onSubmit={(event) => {
              event.preventDefault();
              if (!disabled && recoveryKey.trim()) onOpen(recoveryKey);
            }}>
              <label className="saved-table-field">
                <span className="field-label">Host recovery key</span>
                <input className="text-input" type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} value={recoveryKey} onChange={(event) => setRecoveryKey(event.target.value)} required />
              </label>
              <button type="submit" className="btn btn-secondary" disabled={disabled || !recoveryKey.trim()}>Restore host access</button>
            </form>
          </details>
        </>
      )}
    </main>
  );
}
