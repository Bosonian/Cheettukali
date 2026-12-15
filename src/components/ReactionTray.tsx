import { useState } from 'react';
import { features } from '../../shared/features.js';
import { packs, reactionText } from '../../shared/reactions.js';
import type { RegionLocale } from '../../shared/regions.js';
import { soundEngine } from '../utils/sound.js';

export function reactionPref(key: string) {
  try {
    return localStorage.getItem('turup_reaction_' + key) === '1';
  } catch {
    return false;
  }
}
export function receiveReaction(id: string, lang: RegionLocale) {
  if (!features.reactions || reactionPref('mute') || (id.startsWith('tease:') && !reactionPref('tease')))
    return '';
  const text = reactionText(id, lang);
  if (
    text &&
    features.audioReactions &&
    reactionPref('audio') &&
    !soundEngine.isMuted() &&
    id.startsWith('ml:')
  ) {
    try {
      void new Audio('/audio/reactions/ml-' + id.slice(3) + '.mp3').play().catch(() => {});
    } catch {}
  }
  return text;
}
export function ReactionTray({ send, lang }: { send: (id: string) => void; lang: RegionLocale }) {
  const [open, setOpen] = useState(false);
  const [pack, setPack] = useState('u');
  const [, render] = useState(0);
  if (!features.reactions) return null;
  const pref = (id: string, label: string) => (
    <label>
      <input
        type="checkbox"
        checked={reactionPref(id)}
        onChange={(e) => {
          try {
            localStorage.setItem('turup_reaction_' + id, e.target.checked ? '1' : '0');
          } catch {}
          if (id === 'tease') setPack('u');
          render((n) => n + 1);
        }}
      />
      {label}
    </label>
  );
  const buttons = (group: string) =>
    packs[group].map((_, i) => {
      const id = group + ':' + i;
      return (
        <button
          key={id}
          type="button"
          onClick={() => {
            send(id);
            setOpen(false);
          }}
        >
          {reactionText(id, lang)}
        </button>
      );
    });
  return (
    <div
      className="reaction-control"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <button
        type="button"
        className="reaction-toggle"
        aria-label="Reactions"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        ☺
      </button>
      {open && (
        <section aria-label="Reactions" className="reaction-tray">
          <div>
            <select aria-label="Reaction language" value={pack} onChange={(e) => setPack(e.target.value)}>
              <option value="u">Universal</option>
              <option value="ml">മലയാളം</option>
              <option value={'local-' + lang}>Regional</option>
              {reactionPref('tease') && <option value="tease">കളിയാക്കൽ</option>}
            </select>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close reactions">
              ✕
            </button>
          </div>
          <div>
            {pref('mute', 'Mute')}
            {pref('tease', 'Teasing')}
            {features.audioReactions && pref('audio', 'Audio')}
          </div>
          <div>{buttons('emoji')}</div>
          <div>{buttons(pack)}</div>
        </section>
      )}
    </div>
  );
}
