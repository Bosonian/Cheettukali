const ACCESS_STORAGE_KEY = 'turup_saved_tables';
const INVITE_STORAGE_KEY = 'turup_pending_table_invite';

declare global {
  interface Window {
    __TURUP_TABLE_INVITE__?: string;
  }
}

export interface SavedTableAccess {
  id: string;
  name: string;
  gameId: string;
  recoveryKey: string;
}

export function readSavedTables(): SavedTableAccess[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(ACCESS_STORAGE_KEY) ?? '[]');
    return Array.isArray(stored) ? stored.filter((entry) => entry
      && typeof entry.id === 'string'
      && typeof entry.name === 'string'
      && typeof entry.gameId === 'string'
      && typeof entry.recoveryKey === 'string') : [];
  } catch {
    return [];
  }
}

export function storeSavedTables(tables: SavedTableAccess[]): void {
  try {
    localStorage.setItem(ACCESS_STORAGE_KEY, JSON.stringify(tables));
  } catch {
    // The host can still copy their recovery key from the current browser session.
  }
}

export function readPendingTableInvite(): string | null {
  const incoming = window.__TURUP_TABLE_INVITE__;
  if (incoming !== undefined) return incoming || 'invalid';
  try {
    return sessionStorage.getItem(INVITE_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearPendingTableInvite(): void {
  delete window.__TURUP_TABLE_INVITE__;
  try {
    sessionStorage.removeItem(INVITE_STORAGE_KEY);
  } catch {
    // Storage can be disabled.
  }
}
