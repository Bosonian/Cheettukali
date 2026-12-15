import { expect, it } from 'vitest';
import { needsReleaseNote, release, releaseKey } from '../src/utils/updates.js';

it('seeds new installs quietly and announces an update to legacy and previous-release players', () => {
  const values = new Map<string, string>();
  const store = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, val: string) => {
      values.set(key, val);
    },
  };
  expect(needsReleaseNote(store)).toBe(false);
  expect(values.get(releaseKey)).toBe(release);
  values.set('cardtable_client_token', 'existing');
  expect(needsReleaseNote(store)).toBe(false);
  values.delete(releaseKey);
  expect(needsReleaseNote(store)).toBe(true);
  values.set(releaseKey, 'earlier');
  expect(needsReleaseNote(store)).toBe(true);
  expect(
    needsReleaseNote({
      getItem() {
        throw Error();
      },
      setItem() {
        throw Error();
      },
    }),
  ).toBe(false);
});
