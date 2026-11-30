import { getGameDefinition } from '../shared/games/index.js';
import { SavedLineup, SavedTableSettings } from '../shared/protocol.js';

export interface SavedTableRecord extends SavedTableSettings {
  id: string;
  inviteSecret: string;
  recoveryHash: string;
  lineups: SavedLineup[];
  activeLineupId: string | null;
}

const COUNT_KEY = 'saved-table-count';
const MAX_SAVED_TABLES = 1000;

export function savedTableStorageKey(id: string): string {
  return `saved-table:${id}`;
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function newSavedTableSecret(): string {
  return hex(crypto.getRandomValues(new Uint8Array(16)));
}

export async function hashRecoverySecret(secret: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))));
}

export function parseSavedTableKey(key: unknown): { id: string; secret: string } | null {
  if (typeof key !== 'string') return null;
  const match = /^([a-f0-9]{32})\.([a-f0-9]{32})$/.exec(key);
  return match ? { id: match[1], secret: match[2] } : null;
}

export function cleanSavedLabel(value: unknown, limit: number): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, limit) : '';
}

export function validateSavedSettings(settings: SavedTableSettings): SavedTableSettings {
  const name = cleanSavedLabel(settings?.name, 40);
  const game = typeof settings?.gameId === 'string' && getGameDefinition(settings.gameId);
  if (!name || !game || !game.meta?.playable) throw new Error('Enter a table name and select a game.');
  const { seatCount, targetScore } = settings;
  const min = game.meta.exactPlayers ?? game.meta.minPlayers;
  const max = game.meta.exactPlayers ?? game.meta.maxPlayers;
  if (!Number.isInteger(seatCount) || seatCount < min || seatCount > max) {
    throw new Error('Choose a valid number of seats for this game.');
  }
  if (!Number.isInteger(targetScore) || targetScore < 2 || targetScore > 12) {
    throw new Error('Choose a target score from 2 to 12.');
  }
  return { name, gameId: game.meta.id, seatCount, targetScore };
}

export function activeSeatLabels(table: SavedTableRecord): string[] {
  const lineup = table.lineups.find((item) => item.id === table.activeLineupId);
  return Array.from({ length: table.seatCount }, (_, seat) => lineup?.seatLabels[seat] ?? '');
}

export function savedHostSeat(table: SavedTableRecord): number {
  const seat = table.lineups.find((lineup) => lineup.id === table.activeLineupId)?.hostSeat ?? 0;
  return seat < table.seatCount ? seat : 0;
}

export async function insertSavedTable(storage: DurableObjectStorage, record: SavedTableRecord): Promise<void> {
  await storage.transaction(async (tx) => {
    const count = (await tx.get<number>(COUNT_KEY)) ?? 0;
    if (count >= MAX_SAVED_TABLES) throw new Error('Saved Tables is at capacity. You can still host a temporary room.');
    await tx.put({ [COUNT_KEY]: count + 1, [savedTableStorageKey(record.id)]: record });
  });
}

export async function removeSavedTable(storage: DurableObjectStorage, id: string): Promise<void> {
  await storage.transaction(async (tx) => {
    if (!(await tx.delete(savedTableStorageKey(id)))) return;
    const count = (await tx.get<number>(COUNT_KEY)) ?? 1;
    await tx.put(COUNT_KEY, Math.max(0, count - 1));
  });
}
