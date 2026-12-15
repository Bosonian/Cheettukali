import {trackEvent} from '../utils/analytics.js';
import {isRematch} from '../../shared/match.js';
import { useCallback, useEffect, useState } from 'react';
import { SeatMeta } from '../../shared/engine.js';
import {
  AnyGameAction,
  AnyGameState,
  AnyPlayerView,
  getGameDefinition,
} from '../../shared/games/index.js';
import { getTeamForSeat } from '../../shared/games/twentyEight.js';

export type OfflineModeType = 'solo' | 'pass_and_play';

const OFFLINE_BOT_NAMES = [
  'Unni (Bot)',
  'Meenu (Bot)',
  'Devu (Bot)',
  'Appu (Bot)',
  'Ammu (Bot)',
  'Achu (Bot)',
];

export function useOfflineMatch(onToast: (msg: string, isError?: boolean) => void) {
  const [startedAt,setStartedAt]=useState(0);
  const [active, setActive] = useState(false);
  const [gameId, setGameId] = useState<string>('twenty-eight');
  const [mode, setMode] = useState<OfflineModeType>('solo');
  const [state, setState] = useState<AnyGameState | null>(null);
  const [viewerSeat, setViewerSeat] = useState<number>(0);
  const [privacyShieldForSeat, setPrivacyShieldForSeat] = useState<number | null>(null);

  const startOfflineGame = useCallback(
    (
      selectedGameId: string,
      selectedMode: OfflineModeType,
      playerNames: string[],
      targetScore = 6
    ) => {
      const game = getGameDefinition(selectedGameId);
      if (!game) {
        onToast(`Game "${selectedGameId}" is not available yet.`, true);
        return;
      }

      const seatCount = game.meta.exactPlayers ?? 4;
      const players: SeatMeta[] = Array.from({ length: seatCount }, (_, seat) => {
        const team = game.meta.teamBased ? getTeamForSeat(seat) : seat;
        if (selectedMode === 'solo') {
          if (seat === 0) {
            return { seat: 0, name: playerNames[0] || 'You', isBot: false, connected: true, team };
          }
          const isPartner = game.meta.teamBased && team === 0;
          const baseName = OFFLINE_BOT_NAMES[(seat - 1) % OFFLINE_BOT_NAMES.length];
          return {
            seat,
            name: isPartner ? baseName.replace('(Bot)', '(Partner)') : baseName,
            isBot: true,
            connected: true,
            team,
          };
        }

        return {
          seat,
          name: playerNames[seat]?.trim() || `Cousin ${seat + 1}`,
          isBot: false,
          connected: true,
          team,
        };
      });

      const initial = game.createMatch(players, { targetScore });
      setGameId(selectedGameId);
      setMode(selectedMode);
      setState(initial);
      setStartedAt(Date.now());
      setActive(true);

      const firstActive = game.getActiveSeat(initial) ?? 0;
      if (selectedMode === 'pass_and_play') {
        setViewerSeat(firstActive);
        setPrivacyShieldForSeat(firstActive);
      } else {
        setViewerSeat(0);
        setPrivacyShieldForSeat(null);
      }
    },
    [onToast]
  );

  const exitOfflineGame = useCallback(() => {
    setActive(false);
    setState(null);
    setPrivacyShieldForSeat(null);
  }, []);

  const revealPassAndPlaySeat = useCallback(() => {
    setPrivacyShieldForSeat(null);
  }, []);

  const dispatchAction = useCallback(
    (action: AnyGameAction) => {
      if (!state) return;
      const game = getGameDefinition(gameId);
      if (!game) return;

      const activeSeat = game.getActiveSeat(state);
      const actingSeat =
        action.type === 'next_round' || action.type === 'new_match'
          ? viewerSeat
          : (activeSeat ?? viewerSeat);

      const res = game.applyAction(state, actingSeat, action);
      if (!res.ok) {
        onToast(res.error ?? 'Illegal move', true);
        return;
      }

      if(isRematch(gameId,action.type)){
        trackEvent('rematch_requested',{game_type:gameId,game_mode:mode});
        setStartedAt(Date.now());
      }else if(action.type!=='next_round')trackEvent('game_action',{game_type:gameId,game_mode:mode});
      setState(res.state);

      if (mode === 'pass_and_play' && !game.hasPendingTransition?.(res.state)) {
        const nextSeat = game.getActiveSeat(res.state);
        if (nextSeat !== null && nextSeat !== viewerSeat) {
          setViewerSeat(nextSeat);
          setPrivacyShieldForSeat(nextSeat);
        }
      }
    },
    [state, gameId, mode, viewerSeat, onToast]
  );

  useEffect(() => {
    if (!active || !state) return;
    const game = getGameDefinition(gameId);
    if (!game) return;

    if (game.hasPendingTransition?.(state)) {
      const timer = window.setTimeout(() => {
        const next = game.advanceTransition!(state);
        setState(next);
        if (mode === 'pass_and_play') {
          const nextSeat = game.getActiveSeat(next);
          if (nextSeat !== null && nextSeat !== viewerSeat) {
            setViewerSeat(nextSeat);
            setPrivacyShieldForSeat(nextSeat);
          }
        }
      }, 1350);
      return () => window.clearTimeout(timer);
    }

    const activeSeat = game.getActiveSeat(state);
    if (activeSeat === null) return;

    const currentPlayer = state.players[activeSeat];
    if (currentPlayer?.isBot) {
      const delay = state.phase === 'bidding' ? 800 : 680;
      const timer = window.setTimeout(() => {
        const move = game.computeBotAction(state, activeSeat);
        if (!move) return;
        const res = game.applyAction(state, activeSeat, move);
        if (res.ok) setState(res.state);
      }, delay);
      return () => window.clearTimeout(timer);
    }
  }, [active, state, gameId, mode, viewerSeat]);

  const game = getGameDefinition(gameId);
  const view: AnyPlayerView | null =
    active && state && game ? game.getPlayerView(state, viewerSeat) : null;

  return {
    startedAt,active,
    gameId,
    mode,
    view,
    privacyShieldForSeat,
    privacyShieldName:
      privacyShieldForSeat !== null && state
        ? state.players[privacyShieldForSeat]?.name ?? `Cousin ${privacyShieldForSeat + 1}`
        : null,
    startOfflineGame,
    exitOfflineGame,
    revealPassAndPlaySeat,
    dispatchAction,
  };
}
