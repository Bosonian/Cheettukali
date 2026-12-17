import { useState } from 'react';
import { getHistory, saveHistory, standings } from '../utils/club.js';

export function ClubHistory({ id }: { id: string }) {
  const [rows, set] = useState(() => getHistory(id));
  const [monthly, month] = useState(false);
  const [failed, fail] = useState(false);
  const current = new Date().toISOString().slice(0, 7);
  const matches = rows?.filter((r) => !monthly || new Date(r.at).toISOString().startsWith(current)) ?? [];
  return (
    <details>
      <summary>Private table history {rows && '· ' + rows.length}</summary>
      <p>
        Only on this host browser. Keep the last 50 finishes you see, by saved lineup label or seat. Labels
        are not verified identities. Wins follow the label even if another guest sits there. Check with your
        group before enabling.
      </p>
      {failed && <p role="alert">Browser storage unavailable.</p>}
      {rows === null ? (
        <button className="btn btn-secondary" onClick={() => (saveHistory(id, []) ? set([]) : fail(true))}>
          Remember future results
        </button>
      ) : (
        <>
          <label>
            <input type="checkbox" checked={monthly} onChange={() => month(!monthly)} /> Only {current} UTC
          </label>
          <h3>
            {matches.length} {matches.length === 1 ? 'game' : 'games'} · ranked by wins
          </h3>
          {standings(matches).map((p) => (
            <details key={p.name}>
              <summary>
                {p.name} · {p.wins}W {p.games - p.wins - p.draws}L{p.draws > 0 && ` ${p.draws}D`} ·{' '}
                {Math.round((p.wins * 100) / p.games)}% · streak {p.streak}
              </summary>
              {Array.from(p.against, ([name, [w, l]]) => (
                <div key={name}>
                  vs {name} · {w}–{l}
                </div>
              ))}
            </details>
          ))}
          <p className="muted">
            Head-to-head includes opposing players when exactly one won. For Donkey, everyone who escaped
            wins.
          </p>
          <ol>
            {matches
              .slice()
              .reverse()
              .map((r) => (
                <li key={r.at}>
                  {new Date(r.at).toISOString().slice(0, 10)} ·{' '}
                  {r.winners.map((i) => r.labels[i]).join(' & ') || 'Draw'}
                </li>
              ))}
          </ol>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              if (confirm('Delete this browser’s table history and stop recording?')) {
                if (saveHistory(id, null)) set(null);
                else fail(true);
              }
            }}
          >
            Clear history and stop
          </button>
        </>
      )}
    </details>
  );
}
