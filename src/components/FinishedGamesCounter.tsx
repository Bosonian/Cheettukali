import { useEffect, useState } from 'react';
import { GAME_CATALOG } from '../../shared/games/index.js';
import { FinishedGameStats } from '../../shared/protocol.js';
import { RegionProfile } from '../../shared/regions.js';

export function FinishedGamesCounter({ regionProfile }: { regionProfile: RegionProfile }) {
  const [stats, setStats] = useState<FinishedGameStats | null>(null);

  useEffect(() => {
    const request = new AbortController();
    void fetch('/api/finished-games', { signal: request.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const result = await response.json() as FinishedGameStats;
        if (!request.signal.aborted) setStats(result);
      })
      .catch(() => {
        // The game picker remains usable when the counter is unavailable.
      });
    return () => request.abort();
  }, []);

  if (!stats) return null;

  const number = new Intl.NumberFormat(navigator.language);
  return (
    <details className="panel finished-games">
      <summary><strong>{number.format(stats.total)}</strong> online games finished</summary>
      <dl>
        {GAME_CATALOG.filter((game) => game.playable).map((game) => (
          <div key={game.id}>
            <dt>{regionProfile.gameLabels[game.id]?.shortName ?? game.shortName}</dt>
            <dd>{number.format(stats.byGame[game.id] ?? 0)}</dd>
          </div>
        ))}
      </dl>
      <p className="muted">Counts since tracking began. Each finished Rummy or Donkey round counts as one game.</p>
    </details>
  );
}
