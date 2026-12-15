import { recordFinish } from '../utils/club.js';
import { useEffect, useRef } from 'react';
import type { AnyPlayerView } from '../../shared/games/index.js';
import type { RoomSnapshot } from '../../shared/protocol.js';
import { isFinished } from '../../shared/match.js';
import { trackEvent } from '../utils/analytics.js';

export function useMatchEvents(
  view: AnyPlayerView | null,
  mode: string | undefined,
  room: RoomSnapshot | null,
  player: string | null,
  start: number,
  finishedAt?: number,
) {
  const current = useRef({ start: 0, last: 0, finished: false });
  const ready = useRef('');
  const host = room && room.hostPlayerId === player;
  const props = {
    game_type: view?.gameId,
    game_mode: mode,
    role: mode === 'multiplayer' ? (host ? 'host' : 'guest') : 'local',
    ai_player_count: view?.seats.filter((s) => s.isBot).length,
    human_player_count: view?.seats.filter((s) => !s.isBot).length,
  };
  useEffect(() => {
    if (!room) ready.current = '';
    if (
      room &&
      host &&
      ready.current !== room.roomCode &&
      room.seats.every((s) => s.connected && s.occupantType === 'human')
    ) {
      ready.current = room.roomCode;
      trackEvent('multiplayer_room_ready', {
        game_type: room.gameId,
        human_player_count: room.seats.length,
        role: 'host',
      });
    }
  }, [room, host]);
  useEffect(() => {
    if (!view || !start) return;
    const active = current.current;
    const multi = mode === 'multiplayer';
    if (active.start !== start) {
      const rematch = active.finished;
      const previous = readMatch();
      const restoring = multi && previous?.start === start;
      current.current = restoring ? previous : { start, last: 0, finished: false };
      if (!restoring) {
        remember(view.gameId);
        trackEvent('game_started', props);
        if (rematch) trackEvent('rematch_started', props);
        if (mode === 'solo') trackEvent('solo_game_started', props);
        if (!multi && !navigator.onLine) trackEvent('offline_game_started', props);
      }
    }
    const match = current.current;
    const finished = isFinished(view.gameId, view.phase);
    if ((view.phase === 'round_over' || finished) && view.roundNumber > match.last) {
      match.last = view.roundNumber;
      const completed_rounds = ['donkey', 'rummy'].includes(view.gameId) ? 1 : match.last;
      trackEvent('round_completed', { ...props, completed_rounds });
      if (finished) {
        match.finished = true;
        if (multi && host && room?.savedTable) recordFinish(room.savedTable, view, start);
        trackEvent('game_completed', {
          ...props,
          completed_rounds,
          match_duration_seconds: Math.max(0, Math.floor(((finishedAt ?? Date.now()) - start) / 1000)),
        });
      }
    }
    if (multi)
      try {
        sessionStorage.setItem('turup_match', JSON.stringify(match));
      } catch {}
  }, [view, mode, start]);
  useEffect(() => {
    if (!view) current.current = { start: 0, last: 0, finished: false };
  }, [!!view]);
  return {
    leave: () => {
      if (view && !isFinished(view.gameId, view.phase))
        trackEvent('game_abandoned', { ...props, completed_rounds: current.current.last });
    },
  };
}
function readMatch() {
  try {
    return JSON.parse(sessionStorage.getItem('turup_match') || 'null');
  } catch {
    return null;
  }
}
function remember(id: string) {
  try {
    localStorage.setItem('turup_recent', id);
  } catch {}
}
