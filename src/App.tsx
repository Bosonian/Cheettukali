import React, { useCallback, useEffect, useState } from 'react';
import { AnyGameAction, AnyPlayerView } from '../shared/games/index.js';
import { CallbreakTable } from './components/CallbreakTable.js';
import { DonkeyTable } from './components/DonkeyTable.js';
import { FiftySixTable } from './components/FiftySixTable.js';
import { HomeScreen } from './components/HomeScreen.js';
import { LobbyScreen } from './components/LobbyScreen.js';
import { RulesModal } from './components/RulesModal.js';
import { TwentyEightTable } from './components/TwentyEightTable.js';
import { useOfflineMatch } from './hooks/useOfflineMatch.js';
import { useRegionLocale } from './hooks/useRegionLocale.js';
import { EmoteEvent, useWifiClient } from './hooks/useWifiClient.js';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const NAME_STORAGE_KEY = 'cardtable_player_name';

function getInitialParamsFromUrl(): { roomCode: string; gameId: string | null } {
  try {
    const params = new URLSearchParams(window.location.search);
    const roomCode = (params.get('room') ?? '').trim().toUpperCase().slice(0, 6);
    const rawGame = (params.get('game') ?? '').trim().toLowerCase();
    const gameMap: Record<string, string> = {
      '28': 'twenty-eight',
      'twenty-eight': 'twenty-eight',
      '29': 'twenty-nine',
      'twenty-nine': 'twenty-nine',
      donkey: 'donkey',
      bhabhi: 'donkey',
      kazhutha: 'donkey',
      callbreak: 'callbreak',
      lakdi: 'callbreak',
      '56': 'fifty-six',
      'fifty-six': 'fifty-six',
    };
    return { roomCode, gameId: gameMap[rawGame] ?? null };
  } catch {
    return { roomCode: '', gameId: null };
  }
}

export const App: React.FC = () => {
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem(NAME_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [rulesGameId, setRulesGameId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [initialParams] = useState(getInitialParamsFromUrl);

  const region = useRegionLocale();

  const showToast = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const handleNameChange = (next: string) => {
    setPlayerName(next);
    try {
      localStorage.setItem(NAME_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const wifi = useWifiClient(showToast);
  const offline = useOfflineMatch(showToast);

  const handleCopyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast('Join link copied!');
    } catch {
      showToast('Share the URL shown above with your friends.');
    }
  };

  useEffect(() => {
    if (wifi.room && window.location.search.includes('room=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [wifi.room]);

  const effectiveName = playerName.trim() || 'Player';

  const renderActiveGameTable = (
    view: AnyPlayerView,
    props: {
      roomCode?: string;
      joinUrl?: string;
      isHost?: boolean;
      emotesBySeat?: Record<number, EmoteEvent>;
      onAction: (action: AnyGameAction) => void;
      onSendEmote?: (emote: string) => void;
      onReturnToLobby?: () => void;
      onLeave: () => void;
    }
  ) => {
    if (view.gameId === 'donkey') {
      return (
        <DonkeyTable
          view={view}
          regionProfile={region.profile}
          roomCode={props.roomCode}
          joinUrl={props.joinUrl}
          isHost={props.isHost}
          emotesBySeat={props.emotesBySeat}
          onAction={props.onAction}
          onSendEmote={props.onSendEmote}
          onReturnToLobby={props.onReturnToLobby}
          onLeave={props.onLeave}
          onShowRules={() => setRulesGameId('donkey')}
        />
      );
    }
    if (view.gameId === 'fifty-six') {
      return (
        <FiftySixTable
          view={view}
          regionProfile={region.profile}
          roomCode={props.roomCode}
          joinUrl={props.joinUrl}
          isHost={props.isHost}
          emotesBySeat={props.emotesBySeat}
          onAction={props.onAction}
          onSendEmote={props.onSendEmote}
          onReturnToLobby={props.onReturnToLobby}
          onLeave={props.onLeave}
          onShowRules={() => setRulesGameId('fifty-six')}
        />
      );
    }
    if (view.gameId === 'callbreak') {
      return (
        <CallbreakTable
          view={view}
          regionProfile={region.profile}
          roomCode={props.roomCode}
          joinUrl={props.joinUrl}
          isHost={props.isHost}
          emotesBySeat={props.emotesBySeat}
          onAction={props.onAction}
          onSendEmote={props.onSendEmote}
          onReturnToLobby={props.onReturnToLobby}
          onLeave={props.onLeave}
          onShowRules={() => setRulesGameId('callbreak')}
        />
      );
    }
    return (
      <TwentyEightTable
        view={view}
        regionProfile={region.profile}
        roomCode={props.roomCode}
        joinUrl={props.joinUrl}
        isHost={props.isHost}
        emotesBySeat={props.emotesBySeat}
        onAction={props.onAction}
        onSendEmote={props.onSendEmote}
        onReturnToLobby={props.onReturnToLobby}
        onLeave={props.onLeave}
        onShowRules={() => setRulesGameId(view.gameId)}
      />
    );
  };

  return (
    <div className="app-shell">
      <div className="kasavu-ribbon" aria-hidden="true" />
      {wifi.room && !wifi.wsConnected && (
        <div className="reconnect-strip" role="status">
          Reconnecting to Room <strong>{wifi.room.roomCode}</strong>… (If your tab reloads, rejoin with code{' '}
          <strong>{wifi.room.roomCode}</strong>)
        </div>
      )}
      {offline.active && offline.view ? (
        <>
          {renderActiveGameTable(offline.view, {
            onAction: offline.dispatchAction,
            onLeave: offline.exitOfflineGame,
          })}
          {offline.mode === 'pass_and_play' && offline.privacyShieldName && (
            <div className="privacy-curtain">
              <div className="panel stack" style={{ maxWidth: 380, width: '100%', alignItems: 'center' }}>
                <div style={{ fontSize: '2.2rem' }}>🃏</div>
                <h2 style={{ margin: 0 }}>Pass Device to {offline.privacyShieldName}</h2>
                <p className="muted" style={{ margin: 0 }}>
                  Cards are hidden so other players can&apos;t peek.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  onClick={offline.revealPassAndPlaySeat}
                >
                  I&apos;m {offline.privacyShieldName} — Show My Hand
                </button>
              </div>
            </div>
          )}
        </>
      ) : wifi.room && wifi.room.status === 'playing' && wifi.gameView ? (
        renderActiveGameTable(wifi.gameView, {
          roomCode: wifi.room.roomCode,
          joinUrl: wifi.joinUrl,
          isHost: wifi.playerId !== null && wifi.room.hostPlayerId === wifi.playerId,
          emotesBySeat: wifi.emotesBySeat,
          onAction: wifi.sendAction,
          onSendEmote: wifi.sendEmote,
          onReturnToLobby: wifi.returnToLobby,
          onLeave: wifi.leaveRoom,
        })
      ) : wifi.room ? (
        <LobbyScreen
          room={wifi.room}
          regionProfile={region.profile}
          playerId={wifi.playerId}
          mySeat={wifi.mySeat}
          joinUrl={wifi.joinUrl}
          qrSvg={wifi.qrSvg}
          onClaimSeat={wifi.claimSeat}
          onSwapSeats={wifi.swapSeats}
          onShuffleTeams={wifi.shuffleTeams}
          onToggleBot={wifi.toggleBot}
          onUpdateSettings={wifi.updateSettings}
          onStartGame={wifi.startGame}
          onLeaveRoom={wifi.leaveRoom}
          onShowRules={() => setRulesGameId(wifi.room?.gameId ?? 'twenty-eight')}
          onCopyLink={handleCopyLink}
        />
      ) : (
        <HomeScreen
          wsConnected={wifi.wsConnected}
          networkInfo={wifi.networkInfo}
          openRooms={wifi.openRooms}
          playerName={playerName}
          initialRoomCode={initialParams.roomCode}
          initialGameId={initialParams.gameId}
          rejoinRoomCode={wifi.rejoinRoomCode}
          regionProfile={region.profile}
          detectedRegion={region.detectedRegion}
          canInstallPwa={installPrompt !== null}
          onChangeLocale={region.setLocale}
          onInstallPwa={handleInstallPwa}
          onChangePlayerName={handleNameChange}
          onCreateWifiRoom={(gameId) => wifi.createRoom(effectiveName, gameId)}
          onJoinWifiRoom={(code) => wifi.joinRoom(code, effectiveName)}
          onDismissRejoin={wifi.dismissRejoinRoom}
          onStartSolo={(gameId) => offline.startOfflineGame(gameId, 'solo', [effectiveName])}
          onStartPassAndPlay={(gameId, names) =>
            offline.startOfflineGame(gameId, 'pass_and_play', names)
          }
          onShowRules={(gameId) => setRulesGameId(gameId ?? 'twenty-eight')}
          onRefreshRooms={wifi.refreshDiscovery}
        />
      )}

      {rulesGameId && (
        <RulesModal initialGameId={rulesGameId} onClose={() => setRulesGameId(null)} />
      )}

      {toast && (
        <div className={`toast ${toast.isError ? 'error' : ''}`} role="status">
          {toast.msg}
        </div>
      )}
    </div>
  );
};
