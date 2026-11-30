import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnyGameAction, AnyPlayerView } from '../shared/games/index.js';
import { RegionLocale } from '../shared/regions.js';
import { CallbreakTable } from './components/CallbreakTable.js';
import { ConsentBanner } from './components/ConsentBanner.js';
import { DonkeyTable } from './components/DonkeyTable.js';
import { FiftySixTable } from './components/FiftySixTable.js';
import { HomeScreen } from './components/HomeScreen.js';
import { InstallAppModal } from './components/InstallAppModal.js';
import { LobbyScreen } from './components/LobbyScreen.js';
import { RummyTable } from './components/RummyTable.js';
import { RulesModal } from './components/RulesModal.js';
import { SavedTableControls } from './components/SavedTableControls.js';
import { SavedTablesScreen } from './components/SavedTablesScreen.js';
import { TwentyEightTable } from './components/TwentyEightTable.js';
import { useFullscreen } from './hooks/useFullscreen.js';
import { useOfflineMatch } from './hooks/useOfflineMatch.js';
import { usePwaInstall } from './hooks/usePwaInstall.js';
import { useRegionLocale } from './hooks/useRegionLocale.js';
import { useTableOrientation } from './hooks/useTableOrientation.js';
import { EmoteEvent, useWifiClient } from './hooks/useWifiClient.js';
import {
  initAnalytics,
  setAnalyticsUserContext,
  trackEvent,
  trackScreenView,
} from './utils/analytics.js';
import {
  CookieConsent,
  applyGoogleConsentUpdate,
  getSavedConsent,
  isEuConsentCountry,
  saveConsent,
} from './utils/consent.js';

const NAME_STORAGE_KEY = 'cardtable_player_name';

function getInitialParamsFromUrl(): { roomCode: string; gameId: string | null } {
  try {
    const params = new URLSearchParams(window.location.search);
    const roomCode = (params.get('room') ?? '').trim().toUpperCase().slice(0, 6);
    const rawGame = (params.get('game') ?? '').trim().toLowerCase();
    const gameMap: Record<string, string> = {
      '28': 'twenty-eight',
      'twenty-eight': 'twenty-eight',
      rummy: 'rummy',
      'indian-rummy': 'rummy',
      '13-card-rummy': 'rummy',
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
  const [initialParams] = useState(getInitialParamsFromUrl);
  const [consent, setConsent] = useState<CookieConsent | null>(() => getSavedConsent());
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [showSavedTables, setShowSavedTables] = useState(false);

  const region = useRegionLocale();
  const fullscreen = useFullscreen();
  const pwa = usePwaInstall();

  const isEuVisitor = isEuConsentCountry(region.detectedCountry);
  const shouldShowConsentBanner = showConsentModal || (isEuVisitor && consent === null);

  const showToast = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
  }, []);

  useEffect(() => {
    // Default safely to denied until region/consent resolves (Consent Mode v2)
    initAnalytics(true);
    const saved = getSavedConsent();
    if (saved) {
      applyGoogleConsentUpdate(saved);
    }
  }, []);

  // Once Cloudflare geo returns non-EU country and no explicit refusal saved, grant analytics/ads defaults
  useEffect(() => {
    if (region.detectedCountry && !isEuConsentCountry(region.detectedCountry) && !consent) {
      applyGoogleConsentUpdate({
        essential: true,
        analytics: true,
        ads: true,
        updatedAt: Date.now(),
        version: 1,
      });
    }
  }, [region.detectedCountry, consent]);

  const handleSaveConsent = useCallback(
    (analytics: boolean, ads: boolean) => {
      const saved = saveConsent(analytics, ads);
      setConsent(saved);
      setShowConsentModal(false);
      showToast(analytics || ads ? 'Privacy preferences saved.' : 'Essential cookies only.');
    },
    [showToast]
  );

  const trackedGeoRef = useRef<string | null>(null);
  useEffect(() => {
    setAnalyticsUserContext({
      locale: region.profile.locale,
      region: region.detectedRegion,
    });
    if (region.detectedRegion && trackedGeoRef.current !== region.detectedRegion) {
      trackedGeoRef.current = region.detectedRegion;
      trackEvent('turup_geo_detected', {
        region: region.detectedRegion,
        locale: region.profile.locale,
      });
    }
  }, [region.profile.locale, region.detectedRegion]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const handleToggleFullscreen = useCallback(() => {
    void fullscreen.toggleFullscreen(() => {
      pwa.openInstallGuide(pwa.platform === 'ios' ? 'ios' : 'android');
      showToast('Add Turup to your Home Screen for edge-to-edge Full Screen!');
    });
  }, [fullscreen, pwa, showToast]);

  const handleLocaleChange = useCallback(
    (next: RegionLocale) => {
      region.setLocale(next);
      trackEvent('turup_locale_changed', { locale: next });
    },
    [region]
  );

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

  const activeScreen: 'home' | 'lobby' | 'table' =
    offline.active && offline.view
      ? 'table'
      : wifi.room && wifi.room.status === 'playing' && wifi.gameView
        ? 'table'
        : wifi.room
          ? 'lobby'
          : 'home';

  const activeGameId =
    offline.active && offline.view
      ? offline.view.gameId
      : wifi.gameView
        ? wifi.gameView.gameId
        : wifi.room?.gameId;

  const compactGameId = activeScreen === 'table' && activeGameId !== 'twenty-eight'
    ? activeGameId
    : undefined;
  const tableOrientation = useTableOrientation(
    compactGameId,
    fullscreen.canNativeFullscreen,
    fullscreen.isStandalone,
  );

  const activeMode =
    offline.active && offline.mode
      ? offline.mode
      : wifi.room
        ? 'multiplayer'
        : undefined;

  useEffect(() => {
    trackScreenView(activeScreen, {
      gameId: activeGameId,
      mode: activeMode,
      locale: region.profile.locale,
    });
  }, [activeScreen, activeGameId, activeMode, region.profile.locale]);

  const activeView: AnyPlayerView | null =
    offline.active && offline.view
      ? offline.view
      : wifi.room && wifi.room.status === 'playing' && wifi.gameView
        ? wifi.gameView
        : null;

  const prevPhaseRef = useRef<string | null>(null);
  useEffect(() => {
    if (!activeView) {
      prevPhaseRef.current = null;
      return;
    }
    const phase = activeView.phase;
    if (phase !== prevPhaseRef.current) {
      if (phase === 'round_over') {
        trackEvent('turup_round_completed', {
          game_id: activeView.gameId,
          round_number: activeView.roundNumber,
          play_mode: activeMode ?? 'multiplayer',
        });
      } else if (phase === 'match_over') {
        trackEvent('turup_match_completed', {
          game_id: activeView.gameId,
          rounds_played: activeView.roundNumber,
          play_mode: activeMode ?? 'multiplayer',
        });
      }
      prevPhaseRef.current = phase;
    }
  }, [activeView, activeMode]);

  const handleCopyLink = async (url: string) => {
    trackEvent('turup_invite_shared', {
      game_id: wifi.room?.gameId ?? 'unknown',
      method: 'copy',
    });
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
  const savedTableAccess = wifi.savedTables.find((table) => table.id === wifi.room?.savedTable?.id);
  const savedTableOwner = wifi.savedTableOwner;

  const openRules = useCallback((gameId?: string) => {
    const id = gameId ?? 'twenty-eight';
    setRulesGameId(id);
    trackEvent('turup_rules_opened', { game_id: id });
  }, []);

  const renderActiveGameTable = (
    view: AnyPlayerView,
    props: {
      roomCode?: string;
      joinUrl?: string;
      savedTableName?: string;
      isHost?: boolean;
      emotesBySeat?: Record<number, EmoteEvent>;
      onAction: (action: AnyGameAction) => void;
      onSendEmote?: (emote: string) => void;
      onReturnToLobby?: () => void;
      onLeave: () => void;
    }
  ) => {
    if (view.gameId === 'rummy') {
      return (
        <RummyTable
          view={view}
          regionProfile={region.profile}
          roomCode={props.roomCode}
          joinUrl={props.joinUrl}
          savedTableName={props.savedTableName}
          isHost={props.isHost}
          isFullscreen={fullscreen.isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          emotesBySeat={props.emotesBySeat}
          onAction={props.onAction}
          onSendEmote={props.onSendEmote}
          onReturnToLobby={props.onReturnToLobby}
          onLeave={props.onLeave}
          onShowRules={() => openRules('rummy')}
        />
      );
    }
    if (view.gameId === 'donkey') {
      return (
        <DonkeyTable
          view={view}
          regionProfile={region.profile}
          roomCode={props.roomCode}
          joinUrl={props.joinUrl}
          isHost={props.isHost}
          isFullscreen={fullscreen.isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          emotesBySeat={props.emotesBySeat}
          onAction={props.onAction}
          onSendEmote={props.onSendEmote}
          onReturnToLobby={props.onReturnToLobby}
          onLeave={props.onLeave}
          onShowRules={() => openRules('donkey')}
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
          isFullscreen={fullscreen.isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          emotesBySeat={props.emotesBySeat}
          onAction={props.onAction}
          onSendEmote={props.onSendEmote}
          onReturnToLobby={props.onReturnToLobby}
          onLeave={props.onLeave}
          onShowRules={() => openRules('fifty-six')}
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
          isFullscreen={fullscreen.isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          emotesBySeat={props.emotesBySeat}
          onAction={props.onAction}
          onSendEmote={props.onSendEmote}
          onReturnToLobby={props.onReturnToLobby}
          onLeave={props.onLeave}
          onShowRules={() => openRules('callbreak')}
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
        isFullscreen={fullscreen.isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        emotesBySeat={props.emotesBySeat}
        onAction={props.onAction}
        onSendEmote={props.onSendEmote}
        onReturnToLobby={props.onReturnToLobby}
        onLeave={props.onLeave}
        onShowRules={() => openRules(view.gameId)}
      />
    );
  };

  const isInTable = activeScreen === 'table';

  return (
    <div
      ref={tableOrientation.shellRef}
      data-table-game={compactGameId}
      className={`app-shell ${isInTable ? 'app-shell-table' : ''} ${compactGameId ? 'responsive-game-table' : ''} ${fullscreen.isFullscreen ? 'is-fullscreen' : ''}`}
    >
      <div className="kasavu-ribbon" aria-hidden="true" />
      {wifi.room && !wifi.wsConnected && (
        <div className="reconnect-strip" role="status">
          Reconnecting to Room <strong>{wifi.room.roomCode}</strong>…
        </div>
      )}
      {tableOrientation.needsLandscape && (
        <div ref={tableOrientation.hintRef} className="table-rotation-hint">
          <span role="status">Rotate your phone for more room.</span>
          {tableOrientation.canEnterLandscape && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={tableOrientation.enterLandscape}>
              Play in landscape
            </button>
          )}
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
          savedTableName: wifi.room.savedTable?.name,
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
          isFullscreen={fullscreen.isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onClaimSeat={wifi.claimSeat}
          onSwapSeats={wifi.swapSeats}
          onShuffleTeams={wifi.shuffleTeams}
          onToggleBot={wifi.toggleBot}
          onUpdateSettings={wifi.updateSettings}
          onStartGame={() => {
            trackEvent('turup_match_started', {
              game_id: wifi.room?.gameId ?? 'unknown',
              play_mode: 'multiplayer',
              seat_count: wifi.room?.seats.length ?? 4,
              human_count: wifi.room?.seats.filter((s) => s.occupantType === 'human').length ?? 1,
            });
            wifi.startGame();
          }}
          onLeaveRoom={wifi.leaveRoom}
          onShowRules={() => openRules(wifi.room?.gameId ?? 'twenty-eight')}
          onCopyLink={handleCopyLink}
          savedControls={savedTableOwner && wifi.room.savedTable?.id === savedTableOwner.id
            && wifi.playerId === wifi.room.hostPlayerId && (
              <SavedTableControls
                key={savedTableOwner.id}
                lineups={savedTableOwner.lineups}
                activeLineupId={savedTableOwner.activeLineupId}
                seats={wifi.room.seats}
                recoveryKey={savedTableAccess?.recoveryKey}
                busy={!wifi.wsConnected || wifi.savedTableBusy}
                error={wifi.savedTableError}
                onManage={wifi.manageSavedTable}
              />
            )}
        />
      ) : showSavedTables || wifi.pendingTableInvite ? (
        <SavedTablesScreen
          tables={wifi.savedTables}
          isInvite={Boolean(wifi.pendingTableInvite)}
          supported={wifi.networkInfo ? wifi.networkInfo.savedTables === true : null}
          preview={wifi.savedTablePreview}
          connected={wifi.wsConnected}
          busy={wifi.savedTableBusy}
          error={wifi.savedTableError}
          playerName={playerName}
          regionProfile={region.profile}
          onChangeName={handleNameChange}
          onCreate={(settings) => wifi.createSavedTable(settings, effectiveName)}
          onOpen={(key) => wifi.openSavedTable(key, effectiveName)}
          onJoin={(seat) => wifi.joinSavedTable(effectiveName, seat)}
          onRefresh={wifi.refreshSavedTable}
          onBack={() => {
            setShowSavedTables(false);
            wifi.clearSavedTableInvite();
          }}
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
          isFullscreen={fullscreen.isFullscreen}
          isStandalone={pwa.isStandalone}
          onToggleFullscreen={handleToggleFullscreen}
          onChangeLocale={handleLocaleChange}
          onInstallApp={() => void pwa.triggerInstall()}
          onOpenCookieSettings={() => setShowConsentModal(true)}
          onChangePlayerName={handleNameChange}
          onCreateWifiRoom={(gameId) => {
            trackEvent('turup_room_created', { game_id: gameId, locale: region.profile.locale });
            wifi.createRoom(effectiveName, gameId);
          }}
          onJoinWifiRoom={(code) => {
            trackEvent('turup_room_joined', { locale: region.profile.locale });
            wifi.joinRoom(code, effectiveName);
          }}
          onDismissRejoin={wifi.dismissRejoinRoom}
          onStartSolo={(gameId) => {
            trackEvent('turup_solo_started', { game_id: gameId, locale: region.profile.locale });
            offline.startOfflineGame(gameId, 'solo', [effectiveName]);
          }}
          onStartPassAndPlay={(gameId, names) => {
            trackEvent('turup_pass_play_started', {
              game_id: gameId,
              seat_count: names.length,
              locale: region.profile.locale,
            });
            offline.startOfflineGame(gameId, 'pass_and_play', names);
          }}
          onShowRules={(gameId) => openRules(gameId)}
          onRefreshRooms={wifi.refreshDiscovery}
          onSavedTables={wifi.networkInfo?.savedTables ? () => setShowSavedTables(true) : undefined}
        />
      )}

      {rulesGameId && (
        <RulesModal initialGameId={rulesGameId} onClose={() => setRulesGameId(null)} />
      )}

      {pwa.showGuideModal && (
        <InstallAppModal
          initialTab={pwa.guideInitialTab}
          detectedPlatform={pwa.platform}
          detectedBrowser={pwa.browser}
          hasNativePrompt={pwa.hasNativePrompt}
          onTriggerNativeInstall={() => void pwa.triggerInstall()}
          onClose={pwa.closeInstallGuide}
        />
      )}

      {shouldShowConsentBanner && !isInTable && (
        <ConsentBanner
          isEuVisitor={isEuVisitor}
          initialConsent={consent}
          onAcceptAll={() => handleSaveConsent(true, true)}
          onEssentialOnly={() => handleSaveConsent(false, false)}
          onSaveCustom={(a, ad) => handleSaveConsent(a, ad)}
          onClose={() => setShowConsentModal(false)}
        />
      )}

      {toast && (
        <div className={`toast ${toast.isError ? 'error' : ''}`} role="status">
          {toast.msg}
        </div>
      )}
    </div>
  );
};
