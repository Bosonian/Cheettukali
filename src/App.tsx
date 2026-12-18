import { features } from '../shared/features.js';
import { ScreenContext } from './components/PartyControls.js';
import { VoiceContext, useVoiceControls } from './components/VoiceControls.js';
import { ResultContext } from './components/ResultShare.js';
import React, { useCallback, useEffect, useState } from 'react';
import { AnyGameAction, AnyPlayerView } from '../shared/games/index.js';
import { RegionLocale } from '../shared/regions.js';
import { ConsentBanner } from './components/ConsentBanner.js';
import { HomeScreen } from './components/HomeScreen.js';
import { InstallAppModal } from './components/InstallAppModal.js';
import { SavedTableControls } from './components/SavedTableControls.js';
import { useFullscreen } from './hooks/useFullscreen.js';
import { useOfflineMatch } from './hooks/useOfflineMatch.js';
import { usePwaInstall } from './hooks/usePwaInstall.js';
import { useRegionLocale } from './hooks/useRegionLocale.js';
import { useTableOrientation } from './hooks/useTableOrientation.js';
import { EmoteEvent, useWifiClient } from './hooks/useWifiClient.js';
import { landing, setLanguage, syncAnalytics, trackEvent } from './utils/analytics.js';
import { CookieConsent, getSavedConsent, isEuConsentCountry, saveConsent } from './utils/consent.js';
import { useMatchEvents } from './hooks/useMatchEvents.js';

const PhoneController = React.lazy(() => import('./components/PhoneController.js'));
const SocialTable = React.lazy(async () => ({
  default: (await import('./components/SocialTable.js')).SocialTable,
}));
const TwentyEightTable = React.lazy(async () => ({
  default: (await import('./components/TwentyEightTable.js')).TwentyEightTable,
}));
const CallbreakTable = React.lazy(async () => ({
  default: (await import('./components/CallbreakTable.js')).CallbreakTable,
}));
const FiftySixTable = React.lazy(async () => ({
  default: (await import('./components/FiftySixTable.js')).FiftySixTable,
}));
const DonkeyTable = React.lazy(async () => ({
  default: (await import('./components/DonkeyTable.js')).DonkeyTable,
}));
const RummyTable = React.lazy(async () => ({
  default: (await import('./components/RummyTable.js')).RummyTable,
}));
const LobbyScreen = React.lazy(async () => ({
  default: (await import('./components/LobbyScreen.js')).LobbyScreen,
}));
const SavedTablesScreen = React.lazy(async () => ({
  default: (await import('./components/SavedTablesScreen.js')).SavedTablesScreen,
}));
const RulesModal = React.lazy(async () => ({
  default: (await import('./components/RulesModal.js')).RulesModal,
}));

const NAME_STORAGE_KEY = 'cardtable_player_name';

function getInitialParamsFromUrl(): { roomCode: string; gameId: string | null } {
  try {
    const params = new URLSearchParams(window.location.search);
    const roomCode = (params.get('room') ?? '').trim().toUpperCase().slice(0, 6);
    const rawGame = (params.get('game') ?? '').trim().toLowerCase();
    const gameMap: Record<string, string> = {
      snakes: 'snakes',
      'snakes-and-ladders': 'snakes',
      'four-in-a-row': 'four-in-a-row',
      bluff: 'bluff',
      ludo: 'ludo',
      'quick-ludo': 'quick-ludo',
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
    return { roomCode, gameId: Object.hasOwn(gameMap, rawGame) ? gameMap[rawGame] : null };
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
  const [screenCode,setScreenCode]=useState(()=>/^#screen=([A-HJ-NP-Z2-9]{8})$/.exec(location.hash)?.[1] ?? '');
  useEffect(()=>{
    if(screenCode) history.replaceState(history.state,'',location.pathname + location.search);
  },[screenCode]);
  const [consent, setConsent] = useState<CookieConsent | null>(() => getSavedConsent());
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [showSavedTables, setShowSavedTables] = useState(false);

  const region = useRegionLocale();
  const fullscreen = useFullscreen();
  const pwa = usePwaInstall();

  const isEuVisitor = isEuConsentCountry(region.detectedCountry);
  const shouldShowConsentBanner = showConsentModal || consent === null;

  const showToast = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
  }, []);

  useEffect(() => {
    setLanguage(region.profile.locale);
    document.documentElement.lang = region.profile.locale;
  }, [region.profile.locale]);

  useEffect(() => {
    syncAnalytics();
    landing(initialParams.roomCode, Boolean(window.__TURUP_TABLE_INVITE__));
    window.addEventListener('storage', syncAnalytics);
    return () => window.removeEventListener('storage', syncAnalytics);
  }, [initialParams]);

  const handleSaveConsent = useCallback(
    (analytics: boolean, ads: boolean) => {
      const saved = saveConsent(analytics, ads);
      setConsent(saved);
      syncAnalytics();
      if (analytics) landing(initialParams.roomCode, Boolean(window.__TURUP_TABLE_INVITE__));
      setShowConsentModal(false);
      showToast(analytics || ads ? 'Privacy preferences saved.' : 'Essential cookies only.');
    },
    [showToast],
  );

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
      trackEvent('language_changed', { selected_language: next });
    },
    [region],
  );

  const handleNameChange = (next: string) => {
    setPlayerName(next);
    try {
      localStorage.setItem(NAME_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const offline = useOfflineMatch(showToast);
  const wifi = useWifiClient(showToast, offline.active, region.locale);

  const voice = useVoiceControls(
    region.locale === 'ml',
    wifi.wsConnected && !offline.active ? wifi.room : null,
    wifi.playerId,
    wifi.sendVoice,
    wifi.voiceListener,
  );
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

  const [fullTable, setFullTable] = useState(false);
  useEffect(() => {
    setFullTable(false);
  }, [wifi.room?.roomCode, activeScreen]);
  const canControl = features.tvController && !offline.active && wifi.wsConnected &&
    wifi.room?.party?.displaying && activeScreen === 'table' &&
    wifi.gameView?.phase !== 'match_over' && wifi.gameView?.phase !== 'round_over';
  const controlling = canControl && !fullTable;
  const compactGameId =
    !controlling && activeScreen === 'table' && activeGameId !== 'twenty-eight' ? activeGameId : undefined;
  const tableOrientation = useTableOrientation(
    compactGameId,
    fullscreen.canNativeFullscreen,
    fullscreen.isStandalone,
  );

  const activeMode = offline.active && offline.mode ? offline.mode : wifi.room ? 'multiplayer' : undefined;

  const activeView: AnyPlayerView | null =
    offline.active && offline.view
      ? offline.view
      : wifi.room && wifi.room.status === 'playing' && wifi.gameView
        ? wifi.gameView
        : null;

  const match = useMatchEvents(
    activeView,
    activeMode,
    wifi.room,
    wifi.playerId,
    offline.active ? offline.startedAt : wifi.startedAt,
    offline.active ? undefined : wifi.finishedAt,
  );

  const handleCopyLink = async (url: string) => {
    trackEvent('invitation_share_clicked', {
      game_type: wifi.room?.gameId,
      invitation_source: 'copy',
    });
    try {
      await navigator.clipboard.writeText(url);
      trackEvent('invitation_share_completed', { game_type: wifi.room?.gameId, invitation_source: 'copy' });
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
    trackEvent('game_rules_opened', { game_type: id });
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
    },
  ) => {
    if (controlling) {
      return <PhoneController key={view.gameId} view={view} {...props} locale={region.locale}
        rules={() => openRules(view.gameId)} showTable={() => setFullTable(true)} />;
    }
    if (
      view.gameId === 'bluff' ||
      'positions' in view ||
      view.gameId === 'snakes' ||
      view.gameId === 'four-in-a-row'
    ) {
      return (
        <SocialTable
          sharedPhone={offline.active && offline.mode === 'pass_and_play'}
          view={view}
          {...props}
          locale={region.locale}
          rules={() => openRules(view.gameId)}
        />
      );
    }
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
            <button type="button" className="btn btn-primary" onClick={tableOrientation.enterLandscape}>
              ↻ Rotate to landscape
            </button>
          )}
        </div>
      )}
      <ScreenContext.Provider value={{
        controller: canControl && fullTable ? () => setFullTable(false) : undefined,
        count: offline.active ? 0 : wifi.room?.party?.screens ?? 0,
        stop: wifi.playerId && wifi.playerId === wifi.room?.hostPlayerId
          ? () => wifi.sendParty({type:'stop_screens'}) : undefined,
      }}>
      <VoiceContext.Provider value={voice}>
      <ResultContext.Provider
        value={{
          finishedAt: offline.active ? undefined : wifi.finishedAt,
          start: offline.active ? offline.startedAt : wifi.startedAt,
          link: offline.active ? undefined : wifi.joinUrl,
          locale: region.locale,
        }}
      >
        <React.Suspense fallback={<p role="status">Opening table…</p>}>
          {offline.active && offline.view ? (
            <>
              {renderActiveGameTable(offline.view, {
                onAction: offline.dispatchAction,
                onLeave: () => {
                  match.leave();
                  offline.exitOfflineGame();
                },
              })}
              {offline.mode === 'pass_and_play' && offline.privacyShieldName && (
                <div className="privacy-curtain">
                  <div className="panel stack" style={{ maxWidth: 380, width: '100%', alignItems: 'center' }}>
                    <div style={{ fontSize: '2.2rem' }}>{activeGameId?.endsWith('ludo') ? '🎲' : '🃏'}</div>
                    <h2 style={{ margin: 0 }}>Pass Device to {offline.privacyShieldName}</h2>
                    <p className="muted" style={{ margin: 0 }}>
                      {activeGameId?.endsWith('ludo')
                        ? 'Pass the device for the next turn.'
                        : 'Cards are hidden so other players can\u2019t peek.'}
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ width: '100%' }}
                      onClick={offline.revealPassAndPlaySeat}
                    >
                      I&apos;m {offline.privacyShieldName} — Show My Turn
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
              onReturnToLobby: () => {
                match.leave();
                wifi.returnToLobby();
              },
              onLeave: () => {
                match.leave();
                wifi.leaveRoom();
              },
            })
          ) : wifi.room ? (
            <LobbyScreen
              onParty={wifi.sendParty}
              scanned={screenCode}
              clearScan={()=>setScreenCode('')}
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
                wifi.startGame();
              }}
              onLeaveRoom={wifi.leaveRoom}
              onShowRules={() => openRules(wifi.room?.gameId ?? 'twenty-eight')}
              onCopyLink={handleCopyLink}
              savedControls={
                savedTableOwner &&
                wifi.room.savedTable?.id === savedTableOwner.id &&
                wifi.playerId === wifi.room.hostPlayerId && (
                  <SavedTableControls
                    tableId={savedTableOwner.id}
                    key={savedTableOwner.id}
                    lineups={savedTableOwner.lineups}
                    activeLineupId={savedTableOwner.activeLineupId}
                    seats={wifi.room.seats}
                    recoveryKey={savedTableAccess?.recoveryKey}
                    busy={!wifi.wsConnected || wifi.savedTableBusy}
                    error={wifi.savedTableError}
                    onManage={wifi.manageSavedTable}
                  />
                )
              }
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
              pairing={Boolean(screenCode)}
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
                wifi.createRoom(effectiveName, gameId);
              }}
              onJoinWifiRoom={(code) => {
                wifi.joinRoom(code, effectiveName);
              }}
              onDismissRejoin={wifi.dismissRejoinRoom}
              onStartSolo={(gameId, options) => {
                offline.startOfflineGame(gameId, 'solo', [effectiveName], options);
              }}
              onStartPassAndPlay={(gameId, names, options) => {
                offline.startOfflineGame(gameId, 'pass_and_play', names, options);
              }}
              onShowRules={(gameId) => openRules(gameId)}
              onRefreshRooms={wifi.refreshDiscovery}
              onSavedTables={wifi.networkInfo?.savedTables ? () => setShowSavedTables(true) : undefined}
            />
          )}

          {rulesGameId && <RulesModal initialGameId={rulesGameId} onClose={() => setRulesGameId(null)} />}
        </React.Suspense>
      </ResultContext.Provider>
      </VoiceContext.Provider>
      </ScreenContext.Provider>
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

      {shouldShowConsentBanner &&
        !isInTable &&
        (showConsentModal || (activeScreen === 'home' && !showSavedTables && !wifi.pendingTableInvite)) && (
          <ConsentBanner
            inline={!showConsentModal}
            isEuVisitor={isEuVisitor}
            initialConsent={consent}
            onAcceptAll={() => handleSaveConsent(true, false)}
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
