import {features} from '../../shared/features.js';
import {ClubHistory} from './ClubHistory.js';
import { useState } from 'react';
import { RoomSeatSlot, SavedLineup, SavedTableChange } from '../../shared/protocol.js';

interface Props {
  tableId:string;
  lineups: SavedLineup[];
  activeLineupId: string | null;
  seats: RoomSeatSlot[];
  recoveryKey?: string;
  busy: boolean;
  error: string;
  onManage: (change: SavedTableChange) => void;
}

export function SavedTableControls({ tableId, lineups, activeLineupId, seats, recoveryKey, busy, error, onManage }: Props) {
  const [editor, setEditor] = useState<{ lineupId?: string; name: string; seatLabels: string[] } | null>(null);
  const [confirmation, setConfirmation] = useState<'rotate_link' | 'delete_table' | null>(null);
  const [keyCopied, setKeyCopied] = useState(false);
  const active = lineups.find((lineup) => lineup.id === activeLineupId);

  return (
    <section className="panel stack saved-table-controls">
      {features.privateClubs&&<>
        <ClubHistory key={tableId} id={tableId}/>
        {seats.filter(s=>s.occupantType==='human'&&!s.isHost).map(s=><button type="button" className="btn btn-secondary" key={s.playerId} disabled={busy} onClick={()=>{
          if(s.playerId && confirm('Remove this guest and replace the link for everyone? Saved labels stay until you edit them.'))onManage({kind:'remove_guest',playerId:s.playerId})
        }}>Remove {s.name} and rotate link</button>)}
      </>}
      <h2 className="panel-title">Saved lineups</h2>
      {error && <p className="saved-table-error" role="alert">{error}</p>}
      <div className="saved-table-actions">
        <label className="saved-table-field">
          <span className="field-label">Active lineup</span>
          <select className="text-input" value={activeLineupId ?? ''} disabled={busy} onChange={(event) => {
            setEditor(null);
            onManage({ kind: 'apply_lineup', lineupId: event.target.value || null });
          }}>
            <option value="">No lineup</option>
            {lineups.map((lineup) => <option value={lineup.id} key={lineup.id}>{lineup.name}</option>)}
          </select>
        </label>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setEditor({
          name: '',
          seatLabels: seats.map((seat) => seat.occupantType === 'human' ? seat.name : ''),
        })}>Save current lineup</button>
        {active && (
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setEditor({
            lineupId: active.id,
            name: active.name,
            seatLabels: seats.map((slot) => active.seatLabels[slot.seat] ?? ''),
          })}>Edit lineup</button>
        )}
      </div>
      {editor && (
        <form className="stack saved-table-form" onSubmit={(event) => {
          event.preventDefault();
          if (!busy && editor.name.trim()) {
            onManage({
              kind: 'save_lineup',
              ...editor,
              seatLabels: seats.map((slot) => editor.seatLabels[slot.seat] ?? ''),
            });
            setEditor(null);
          }
        }}>
          <label className="saved-table-field">
            <span className="field-label">Lineup name</span>
            <input className="text-input" value={editor.name} maxLength={32} required
              onChange={(event) => setEditor({ ...editor, name: event.target.value })} />
          </label>
          <div className="saved-table-fields">
            {seats.map((slot) => (
              <label className="saved-table-field" key={slot.seat}>
                <span className="field-label">Seat {slot.seat + 1}</span>
                <input className="text-input" maxLength={18} value={editor.seatLabels[slot.seat] ?? ''}
                  onChange={(event) => {
                    const seatLabels = [...editor.seatLabels];
                    seatLabels[slot.seat] = event.target.value;
                    setEditor({ ...editor, seatLabels });
                  }} />
              </label>
            ))}
          </div>
          <div className="saved-table-actions">
            <button type="submit" className="btn btn-primary" disabled={busy || !editor.name.trim()}>Save lineup</button>
            <button type="button" className="btn btn-secondary" onClick={() => setEditor(null)}>Cancel</button>
            {editor.lineupId && (
              <button type="button" className="btn btn-danger" disabled={busy} onClick={() => {
                if (!editor.lineupId) return;
                onManage({ kind: 'delete_lineup', lineupId: editor.lineupId });
                setEditor(null);
              }}>Delete lineup</button>
            )}
          </div>
        </form>
      )}
      <details className="saved-table-form">
        <summary>Manage saved table</summary>
        {recoveryKey && (
          <details className="saved-table-form">
            <summary>Host recovery key</summary>
            <p className="muted">Keep this key private. Use it under Restore a table on a new device.</p>
            <code className="saved-table-key">{recoveryKey}</code>
            <button className="btn btn-secondary btn-sm" type="button" onClick={async () => {
              try {
                await navigator.clipboard.writeText(recoveryKey);
                setKeyCopied(true);
              } catch {
                setKeyCopied(false);
              }
            }}>Copy recovery key</button>
            {keyCopied && <span role="status">Recovery key copied.</span>}
          </details>
        )}
        {confirmation ? (
          <div className="stack saved-table-form">
            <p>
              {confirmation === 'rotate_link'
                ? 'Replace the invite link? Share the new link with anyone who hasn’t joined yet.'
                : 'Delete this table and its saved lineups? The invite link will stop working.'}
            </p>
            <div className="saved-table-actions">
              <button type="button" className="btn btn-danger" disabled={busy} onClick={() => {
                onManage({ kind: confirmation });
                setConfirmation(null);
              }}>{confirmation === 'rotate_link' ? 'Replace invite link' : 'Confirm delete table'}</button>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmation(null)}>Cancel</button>
            </div>
          </div>
        ) : (
          <div className="saved-table-actions saved-table-form">
            <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => setConfirmation('rotate_link')}>Rotate invite link</button>
            <button className="btn btn-danger" type="button" disabled={busy} onClick={() => setConfirmation('delete_table')}>Delete saved table</button>
          </div>
        )}
      </details>
    </section>
  );
}
