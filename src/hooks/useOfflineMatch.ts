import { useCallback, useEffect, useState } from 'react';
import { SeatMeta } from '../../shared/engine.js';
import {
  TwentyEightAction,
  TwentyEightPlayerView,
  TwentyEightState,
  getTeamForSeat,
  twentyEightGame,
} from '../../shared/games/twentyEight.js';

export type OfflineModeType = 'solo' | 'pass_and_play';

export function useOfflineMatch(onToast: (msg: string, isError?: boolean) => void) {
  const [active, setActive] = useState(false);
  const [mode, setMode] = useState<OfflineModeType>('solo');
  const [state, setState] = useState<TwentyEightState | null>(null);
  const [viewerSeat, setViewerSeat] = useState<number>(0);
  const [privacyShieldForSeat, setPrivacyShieldForSeat] = useState<number | null>(null);

  const startOfflineGame = useCallback(
    (selectedMode: OfflineModeType, playerNames: string[], targetScore = 6) => {
      const players: SeatMeta[] =
        selectedMode === 'solo'
          ? [
              { seat: 0, name: playerNames[0] || 'You', isBot: false, connected: true, team: 0 },
              { seat: 1, name: 'Bot Arjun', isBot: true, connected: true, team: 1 },
              { seat: 2, name: 'Bot Maya (Partner)', isBot: true, connected: true, team: 0 },
              { seat: 3, name: 'Bot Kiran', isBot: true, connected: true, team: 1 },
            ]
          : [0, 1, 2, 3].map((seat) => ({
              seat,
              name: playerNames[seat]?.trim() || `Player ${seat + 1}`,
              isBot: false,
              connected: true,
              team: getTeamForSeat(seat),
            }));

      const initial = twentyEightGame.createMatch(players, { targetScore });
      setMode(selectedMode);
      setState(initial);
      setActive(true);

      if (selectedMode === 'pass_and_play') {
        setViewerSeat(initial.currentSeat);
        setPrivacyShieldForSeat(initial.currentSeat);
      } else {
        setViewerSeat(0);
        setPrivacyShieldForSeat(null);
      }
    },
    []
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
    (action: TwentyEightAction) => {
      if (!state) return;
      const actingSeat =
        action.type === 'next_round' || action.type === 'new_match' ? viewerSeat : state.currentSeat;
      const res = twentyEightGame.applyAction(state, actingSeat, action);
      if (!res.ok) {
        onToast(res.error ?? 'Illegal move', true);
        return;
      }

      setState(res.state);

      if (mode === 'pass_and_play' && !twentyEightGame.hasPendingTransition?.(res.state)) {
        const nextSeat = twentyEightGame.getActiveSeat(res.state);
        if (nextSeat !== null && nextSeat !== viewerSeat) {
          setViewerSeat(nextSeat);
          setPrivacyShieldForSeat(nextSeat);
        }
      }
    },
    [state, mode, viewerSeat, onToast]
  );

  // Handle trick sweep pause and AI bot moves automatically
  useEffect(() => {
    if (!active || !state) return;

    if (twentyEightGame.hasPendingTransition?.(state)) {
      const timer = window.setTimeout(() => {
        const next = twentyEightGame.advanceTransition!(state);
        setState(next);
        if (mode === 'pass_and_play') {
          const nextSeat = twentyEightGame.getActiveSeat(next);
          if (nextSeat !== null && nextSeat !== viewerSeat) {
            setViewerSeat(nextSeat);
            setPrivacyShieldForSeat(nextSeat);
          }
        }
      }, 1350);
      return () => window.clearTimeout(timer);
    }

    const activeSeat = twentyEightGame.getActiveSeat(state);
    if (activeSeat === null) return;

    const currentPlayer = state.players[activeSeat];
    if (currentPlayer?.isBot) {
      const delay = state.phase === 'bidding' ? 800 : 680;
      const timer = window.setTimeout(() => {
        const move = twentyEightGame.computeBotAction(state, activeSeat);
        if (!move) return;
        const res = twentyEightGame.applyAction(state, activeSeat, move);
        if (res.ok) setState(res.state);
      }, delay);
      return () => window.clearTimeout(timer);
    }
  }, [active, state, mode, viewerSeat]);

  const view: TwentyEightPlayerView | null =
    active && state ? twentyEightGame.getPlayerView(state, viewerSeat) : null;

  return {
    active,
    mode,
    view,
    privacyShieldForSeat,
    privacyShieldName:
      privacyShieldForSeat !== null && state
        ? state.players[privacyShieldForSeat]?.name ?? `Player ${privacyShieldForSeat + 1}`
        : null,
    startOfflineGame,
    exitOfflineGame,
    revealPassAndPlaySeat,
    dispatchAction,
  };
}
