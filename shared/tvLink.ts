// A browser shortcut, separate from room, seat and resume credentials.
export const TV_LINK_MS = 30 * 24 * 60 * 60 * 1000;
export const validTvLink = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
