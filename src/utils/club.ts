import type { AnyPlayerView } from '../../shared/games/index.js';
import { isFinished } from '../../shared/match.js';
import { features } from '../../shared/features.js';
import type { SavedTableLobby } from '../../shared/protocol.js';

export interface RecordRow {
  at: number;
  labels: string[];
  teams: number[];
  winners: number[];
}
const key = (id: string) => 'turup_history_' + id;
export function getHistory(id: string): RecordRow[] | null {
  try {
    const rows = JSON.parse(localStorage.getItem(key(id)) || 'null');
    return Array.isArray(rows)
      ? rows.filter(
          (row) =>
            row &&
            Number.isFinite(row.at) &&
            Array.isArray(row.labels) &&
            row.labels.every((s: unknown) => typeof s === 'string') &&
            Array.isArray(row.teams) &&
            Array.isArray(row.winners),
        )
      : null;
  } catch {
    return null;
  }
}
export function saveHistory(id: string, rows: RecordRow[] | null) {
  try {
    if (rows === null) localStorage.removeItem(key(id));
    else localStorage.setItem(key(id), JSON.stringify(rows.slice(-50)));
  } catch {
    return false;
  }
  return true;
}
export function recordFinish(table: SavedTableLobby, v: AnyPlayerView, at: number) {
  if (!features.privateClubs || !at || !isFinished(v.gameId, v.phase)) return;
  const rows = getHistory(table.id);
  if (!rows || rows.some((r) => r.at === at)) return;
  const labels = v.seats.map(
    (s) => (table.seatLabels[s.seat] || 'Seat ' + (s.seat + 1)) + (s.isBot ? ' (AI)' : ''),
  );
  const teams = v.seats.map((s) => ('winnerTeam' in v ? s.seat % 2 : s.seat));
  const winners = v.seats
    .filter((s) => {
      if ('winnerTeam' in v) return teams[s.seat] === v.winnerTeam;
      if (v.gameId === 'donkey') return !!v.lastRoundSummary && s.seat !== v.lastRoundSummary.donkeySeat;
      return s.seat === v.winnerSeat;
    })
    .map((s) => s.seat);
  if (winners.length || v.gameId === 'four-in-a-row') saveHistory(table.id, [...rows, { at, labels, teams, winners }]);
}

export function standings(rows: RecordRow[]) {
  const board = new Map<
    string,
    { name: string; games: number; wins: number; draws: number; streak: number; against: Map<string, number[]> }
  >();
  for (const row of rows) {
    const names = row.labels.map((name, i) =>
      row.labels.indexOf(name) === row.labels.lastIndexOf(name) ? name : name + ' #' + (i + 1),
    );
    names.forEach((name, i) => {
      const item = board.get(name) ?? {
        name,
        games: 0,
        wins: 0,
        draws: 0,
        streak: 0,
        against: new Map<string, number[]>(),
      };
      const win = row.winners.includes(i);
      item.games++;
      if (!row.winners.length) item.draws++;
      item.wins += Number(win);
      item.streak = win ? item.streak + 1 : 0;
      names.forEach((other, j) => {
        if (row.teams[i] === row.teams[j] || win === row.winners.includes(j)) return;
        const pair = item.against.get(other) ?? [0, 0];
        pair[win ? 0 : 1]++;
        item.against.set(other, pair);
      });
      board.set(name, item);
    });
  }
  return Array.from(board.values()).sort((a, b) => b.wins - a.wins || a.games - b.games);
}
