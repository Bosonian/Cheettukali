// Change this only when publishing an intentional, user-facing release note.
export const release = 'game-night-welcome-2';
export const releaseKey = 'turup_last_update';

export function needsReleaseNote(storage: Pick<Storage, 'getItem' | 'setItem'>) {
  try {
    const seen = storage.getItem(releaseKey);
    if (seen === release) return false;
    if (seen || storage.getItem('cardtable_client_token')) return true;
    // A brand new player should start at the lobby, even on their next visit.
    storage.setItem(releaseKey, release);
  } catch {
    /* Storage can be disabled. Never block the lobby. */
  }
  return false;
}
