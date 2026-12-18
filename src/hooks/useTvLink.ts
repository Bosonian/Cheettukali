import { useEffect, useState } from 'react';
import { features } from '../../shared/features.js';
import { TV_LINK_MS, validTvLink } from '../../shared/tvLink.js';

type Side = 'host' | 'display';
const key = (side: Side) => 'turup_tv_link_' + side;

function readEntry(side: Side): { link: string; until: number } | undefined {
  if (!features.rememberTv) return;
  try {
    const data = JSON.parse(localStorage.getItem(key(side)) ?? 'null');
    if (validTvLink(data?.link) && Number.isFinite(data?.until) && data.until > Date.now()) return data;
    if (data) localStorage.removeItem(key(side));
  } catch {
    /* Storage is optional. */
  }
}

export function readTvLink(side: Side) {
  return readEntry(side)?.link;
}

export function storeTvLink(side: Side, link?: string) {
  try {
    if (link && validTvLink(link))
      localStorage.setItem(key(side), JSON.stringify({ link, until: Date.now() + TV_LINK_MS }));
    else localStorage.removeItem(key(side));
    window.dispatchEvent(new Event('turup-tv-link'));
    return true;
  } catch {
    return false;
  }
}

export function useTvLink(side: Side) {
  const [link, set] = useState(() => readTvLink(side));
  useEffect(() => {
    let timer: number | undefined;
    const sync = () => {
      window.clearTimeout(timer);
      const entry = readEntry(side);
      set(entry?.link);
      // A 30-day shortcut lasts longer than the browser's maximum timer delay.
      if (entry) timer = window.setTimeout(sync, Math.min(entry.until - Date.now(), 2_000_000_000));
    };
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener('turup-tv-link', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('storage', sync);
      window.removeEventListener('turup-tv-link', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [side]);
  return link;
}
