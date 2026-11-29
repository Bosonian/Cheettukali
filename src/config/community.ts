/**
 * Open-source community & Patreon support links.
 * Set VITE_PATREON_URL (e.g. "https://www.patreon.com/yourhandle") in Cloudflare
 * build variables or replace the default below once ready.
 */

export const COMMUNITY_LINKS = {
  github: 'https://github.com/Bosonian/Cheettukali',
  issues: 'https://github.com/Bosonian/Cheettukali/issues',
  patreon: (import.meta.env.VITE_PATREON_URL ?? '').trim(),
} as const;
