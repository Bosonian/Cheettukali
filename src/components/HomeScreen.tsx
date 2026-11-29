import React, { useEffect, useMemo, useState } from 'react';
import { GAME_CATALOG } from '../../shared/games/index.js';
import { NetworkInfoResponse } from '../../shared/protocol.js';
import { REGION_PROFILES, RegionLocale, RegionProfile } from '../../shared/regions.js';
import { COMMUNITY_LINKS } from '../config/community.js';
import { MobilePlatform } from '../hooks/usePwaInstall.js';
import { OpenRoomItem } from '../hooks/useWifiClient.js';
import { trackEvent } from '../utils/analytics.js';
import { openWhatsAppShare } from '../utils/share.js';
import { AdSlot } from './AdSlot.js';
import { InstallAppBanner } from './InstallAppBanner.js';
import { QrCodeBox } from './QrCodeBox.js';
import { RoyalCardStage } from './RoyalCardStage.js';

interface HomeScreenProps {
  wsConnected: boolean;
  networkInfo: NetworkInfoResponse | null;
  openRooms: OpenRoomItem[];
  playerName: string;
  initialRoomCode: string;
  initialGameId: string | null;
  rejoinRoomCode: string | null;
  regionProfile: RegionProfile;
  detectedRegion: string | null;
  isFullscreen: boolean;
  mobilePlatform: MobilePlatform;
  isStandalone: boolean;
  hasNativeInstallPrompt: boolean;
  shouldShowInstallBanner: boolean;
  onToggleFullscreen: () => void;
  onChangeLocale: (locale: RegionLocale) => void;
  onInstallPwa: () => void;
  onOpenInstallGuide: (tab?: 'android' | 'ios') => void;
  onDismissInstallBanner: () => void;
  onChangePlayerName: (name: string) => void;
  onCreateWifiRoom: (gameId: string) => void;
  onJoinWifiRoom: (roomCode: string) => void;
  onDismissRejoin: () => void;
  onStartSolo: (gameId: string) => void;
  onStartPassAndPlay: (gameId: string, names: string[]) => void;
  onShowRules: (gameId?: string) => void;
  onRefreshRooms: () => void;
}

const LOCALE_LIST: RegionLocale[] = ['en', 'ml', 'hi', 'bn', 'ta', 'te', 'kn'];

export const HomeScreen: React.FC<HomeScreenProps> = ({
  wsConnected,
  networkInfo,
  openRooms,
  playerName,
  initialRoomCode,
  initialGameId,
  rejoinRoomCode,
  regionProfile,
  detectedRegion,
  isFullscreen,
  mobilePlatform,
  isStandalone,
  hasNativeInstallPrompt,
  shouldShowInstallBanner,
  onToggleFullscreen,
  onChangeLocale,
  onInstallPwa,
  onOpenInstallGuide,
  onDismissInstallBanner,
  onChangePlayerName,
  onCreateWifiRoom,
  onJoinWifiRoom,
  onDismissRejoin,
  onStartSolo,
  onStartPassAndPlay,
  onShowRules,
  onRefreshRooms,
}) => {
  const [selectedGameId, setSelectedGameId] = useState<string>(
    initialGameId ?? regionProfile.featuredOrder[0] ?? 'twenty-eight'
  );
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [showPassSetup, setShowPassSetup] = useState(false);
  const [passNames, setPassNames] = useState<string[]>([
    playerName || 'Player 1',
    'Player 2',
    'Player 3',
    'Player 4',
    'Player 5',
    'Player 6',
  ]);

  // Update default selected game when region changes (unless user came via explicit ?game= link)
  useEffect(() => {
    if (!initialGameId && regionProfile.featuredOrder[0]) {
      setSelectedGameId(regionProfile.featuredOrder[0]);
    }
  }, [regionProfile.locale, initialGameId, regionProfile.featuredOrder]);

  // Sort catalog games by regional popularity!
  const orderedGames = useMemo(() => {
    const order = regionProfile.featuredOrder;
    return [...GAME_CATALOG].sort((a, b) => {
      const ia = order.indexOf(a.id);
      const ib = order.indexOf(b.id);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [regionProfile.featuredOrder]);

  const selectedMeta = orderedGames.find((g) => g.id === selectedGameId) ?? orderedGames[0];
  const selectedLabel = regionProfile.gameLabels[selectedMeta.id] ?? {
    name: selectedMeta.name,
    shortName: selectedMeta.shortName,
    tagline: selectedMeta.tagline,
  };
  const passSeatCount = selectedMeta.exactPlayers ?? 4;

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    onJoinWifiRoom(joinCode.trim().toUpperCase());
  };

  const handleSelectGame = (gameId: string) => {
    setSelectedGameId(gameId);
    trackEvent('turup_game_selected', { game_id: gameId, locale: regionProfile.locale });
  };

  return (
    <div className="home-container">
      <header className="brand-header">
        <div className="brand-title-wrap">
          <div className="brand-logo brand-logo-img-wrap">
            <img
              src="/icons/icon-192.png"
              alt="Turup Royal Crowned Spade Emblem"
              className="brand-logo-img"
              width={52}
              height={52}
            />
          </div>
          <div>
            <h1 className="brand-title">
              Turup <span className="malayalam-tag">{regionProfile.brandNative}</span>
            </h1>
            <p className="brand-subtitle">
              India&apos;s Card Room • 28, 29, Bhabhi/Donkey, Callbreak &amp; 56
            </p>
          </div>
        </div>

        <div className="header-actions">
          <label className="locale-select-wrap" title="Choose your language & regional game style">
            <span aria-hidden="true">🌐</span>
            <select
              className="locale-select"
              value={regionProfile.locale}
              onChange={(e) => onChangeLocale(e.target.value as RegionLocale)}
              aria-label="Select regional language"
            >
              {LOCALE_LIST.map((code) => (
                <option key={code} value={code}>
                  {REGION_PROFILES[code].nativeLabel} ({REGION_PROFILES[code].regionHint})
                </option>
              ))}
            </select>
          </label>

          <span className="status-pill" title="Connection to multiplayer room server">
            <span className={`status-dot ${wsConnected ? 'online' : 'offline'}`} />
            {wsConnected ? 'Live' : 'Offline'}
          </span>

          <button
            type="button"
            className="btn btn-secondary btn-sm icon-btn"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Exit Full Screen' : 'Enter Full Screen'}
            aria-label={isFullscreen ? 'Exit Full Screen' : 'Enter Full Screen'}
          >
            {isFullscreen ? '⤡' : '⛶'}
          </button>

          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onShowRules(selectedGameId)}>
            ? Rules
          </button>

          {!isStandalone && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={mobilePlatform === 'ios' ? () => onOpenInstallGuide('ios') : onInstallPwa}
            >
              {mobilePlatform === 'ios'
                ? '🍎 iPhone App'
                : hasNativeInstallPrompt
                  ? '📲 Install App'
                  : '📲 Get App'}
            </button>
          )}
        </div>
      </header>

      {shouldShowInstallBanner && (
        <InstallAppBanner
          platform={mobilePlatform}
          hasNativePrompt={hasNativeInstallPrompt}
          onInstall={onInstallPwa}
          onOpenPlatformGuide={(tab) => onOpenInstallGuide(tab)}
          onDismiss={onDismissInstallBanner}
        />
      )}

      {/* Top Interactive Game Selector Rail + Live 3D Royal Card Stage */}
      <div className="royal-switcher-bar" role="tablist" aria-label="Switch featured Indian card game">
        {orderedGames.map((g) => {
          const loc = regionProfile.gameLabels[g.id];
          const suitIcon =
            g.id === 'twenty-eight'
              ? '♠'
              : g.id === 'twenty-nine'
                ? '♥'
                : g.id === 'donkey'
                  ? '♣'
                  : g.id === 'callbreak'
                    ? '♠'
                    : '♦';
          return (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={selectedGameId === g.id}
              className={`royal-switch-pill ${selectedGameId === g.id ? 'active' : ''}`}
              onClick={() => handleSelectGame(g.id)}
            >
              <span className="royal-switch-suit" aria-hidden="true">{suitIcon}</span>
              <span>{loc?.shortName ?? g.shortName}</span>
            </button>
          );
        })}
      </div>

      <RoyalCardStage
        selectedGameId={selectedGameId}
        selectedGameName={selectedLabel.name}
        selectedGameShort={selectedLabel.shortName}
        selectedTagline={selectedLabel.tagline}
        regionProfile={regionProfile}
        detectedRegion={detectedRegion}
        wsConnected={wsConnected}
        onHostGame={() => onCreateWifiRoom(selectedGameId)}
        onStartSolo={() => onStartSolo(selectedGameId)}
      />

      {/* Kinetic Pan-India Royal Ticker Marquee */}
      <div className="royal-marquee" aria-hidden="true">
        <div className="royal-marquee-track">
          <span>♠ TURUP</span>
          <span className="marquee-dot">❖</span>
          <span>തുറുപ്പ് 28</span>
          <span className="marquee-dot">❖</span>
          <span>तुरुप भाभी</span>
          <span className="marquee-dot">❖</span>
          <span>তুরুপ ২৯</span>
          <span className="marquee-dot">❖</span>
          <span>துருப்பு</span>
          <span className="marquee-dot">❖</span>
          <span>తురుపు</span>
          <span className="marquee-dot">❖</span>
          <span>ತುರುಪು</span>
          <span className="marquee-dot">❖</span>
          <span>👑 CALLBREAK • 56 • ZERO DOWNLOAD • PRIVATE HANDS</span>
          <span className="marquee-dot">❖</span>
          <span>♠ TURUP</span>
          <span className="marquee-dot">❖</span>
          <span>തുറുപ്പ് 28</span>
          <span className="marquee-dot">❖</span>
          <span>तुरुप भाभी</span>
          <span className="marquee-dot">❖</span>
          <span>তুরুপ ২৯</span>
          <span className="marquee-dot">❖</span>
          <span>துருப்பு</span>
          <span className="marquee-dot">❖</span>
          <span>తురుపు</span>
          <span className="marquee-dot">❖</span>
          <span>ತುರುಪು</span>
          <span className="marquee-dot">❖</span>
          <span>👑 CALLBREAK • 56 • ZERO DOWNLOAD • PRIVATE HANDS</span>
          <span className="marquee-dot">❖</span>
        </div>
      </div>

      <div className="veranda-banner">
        <div className="veranda-banner-text">
          <span style={{ fontSize: '1.25rem' }}>☕</span>
          <span>{regionProfile.welcomeLine}</span>
        </div>
        {detectedRegion && (
          <span className="badge live" style={{ whiteSpace: 'nowrap' }}>
            📍 {detectedRegion}
          </span>
        )}
      </div>

      {rejoinRoomCode && rejoinRoomCode !== initialRoomCode && (
        <section className="qr-invite-hero stack">
          <div className="row-inline" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--kasavu-gold-bright)', letterSpacing: '0.08em' }}>
                SEAT RESERVED • REJOIN GAME
              </div>
              <h2 style={{ margin: '3px 0 0', fontFamily: 'Georgia, serif', fontSize: '1.2rem' }}>
                Return to Table <span className="room-code-badge" style={{ marginLeft: 6 }}>{rejoinRoomCode}</span>
              </h2>
              <div className="muted" style={{ fontSize: '0.8rem', marginTop: 4 }}>
                Left mid-hand? Your cards are still waiting in your seat.
              </div>
            </div>
            <div className="row-inline">
              <button
                type="button"
                className="btn btn-primary"
                disabled={!wsConnected}
                onClick={() => onJoinWifiRoom(rejoinRoomCode)}
              >
                Rejoin {rejoinRoomCode}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onDismissRejoin} title="Dismiss">
                ✕
              </button>
            </div>
          </div>
        </section>
      )}

      {initialRoomCode && (
        <section className="qr-invite-hero stack">
          <div className="row-inline" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--kasavu-gold-bright)', letterSpacing: '0.08em' }}>
                TABLE INVITE
              </div>
              <h2 style={{ margin: '3px 0 0', fontFamily: 'Georgia, serif', fontSize: '1.25rem' }}>
                Join Table <span className="room-code-badge" style={{ marginLeft: 6 }}>{initialRoomCode}</span>
              </h2>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onJoinWifiRoom(initialRoomCode);
            }}
            className="row-inline"
            style={{ flexWrap: 'wrap' }}
          >
            <input
              className="text-input"
              style={{ flex: 1, minWidth: 180 }}
              maxLength={18}
              placeholder="Enter your name..."
              value={playerName}
              onChange={(e) => onChangePlayerName(e.target.value)}
              autoFocus
            />
            <button type="submit" className="btn btn-primary" disabled={!wsConnected}>
              Join Table {initialRoomCode}
            </button>
          </form>
        </section>
      )}

      <div className="home-grid">
        {/* Left: Instant Solo + Host Friends + Join */}
        <section className="panel stack">
          <h2 className="panel-title">
            <span>{regionProfile.ui.gatherTitle}</span>
            <span className="badge live">Private Hands per Phone</span>
          </h2>

          {/* Regional-ordered 1-tap game selector chips */}
          <div className="game-chip-rail" role="tablist" aria-label="Select card game">
            {orderedGames.map((g) => {
              const loc = regionProfile.gameLabels[g.id];
              return (
                <button
                  key={g.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedGameId === g.id}
                  className={`btn btn-sm game-chip-btn ${selectedGameId === g.id ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => handleSelectGame(g.id)}
                >
                  {g.id === 'donkey' ? '🫏 ' : g.id === 'callbreak' ? '♠ ' : '🃏 '}
                  {loc?.shortName ?? g.shortName}
                </button>
              );
            })}
          </div>

          <div>
            <label className="field-label" htmlFor="player-name-input">
              {regionProfile.ui.yourNameLabel}
            </label>
            <input
              id="player-name-input"
              className="text-input"
              maxLength={18}
              placeholder="Enter your name..."
              value={playerName}
              onChange={(e) => onChangePlayerName(e.target.value)}
            />
          </div>

          <div className="row-inline" style={{ flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 1, minWidth: 155 }}
              disabled={!wsConnected}
              onClick={() => onCreateWifiRoom(selectedGameId)}
            >
              {regionProfile.ui.hostPrefix} {selectedLabel.shortName} Table
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ flex: 1, minWidth: 155 }}
              onClick={() => onStartSolo(selectedGameId)}
            >
              ⚡ {regionProfile.ui.instantSoloTitle}
            </button>
          </div>

          <form onSubmit={handleJoinSubmit} className="stack" style={{ gap: 8 }}>
            <label className="field-label" htmlFor="room-code-input">
              {regionProfile.ui.joinByCodeLabel}
            </label>
            <div className="row-inline">
              <input
                id="room-code-input"
                className="text-input code-input"
                maxLength={6}
                placeholder="ABCD"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              />
              <button
                type="submit"
                className="btn btn-secondary"
                disabled={!wsConnected || joinCode.trim().length < 4}
              >
                Join
              </button>
            </div>
          </form>

          <div className="stack" style={{ marginTop: 4 }}>
            <div className="row-inline" style={{ justifyContent: 'space-between' }}>
              <span className="field-label" style={{ margin: 0 }}>
                {regionProfile.ui.openTablesTitle}
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onRefreshRooms}>
                Refresh
              </button>
            </div>

            {openRooms.length === 0 ? (
              <div className="muted" style={{ fontSize: '0.82rem' }}>
                {wsConnected
                  ? 'No active tables right now — tap Host Table or Play Solo vs AI above!'
                  : 'Offline mode active — Solo vs AI and Pass & Play work with zero internet!'}
              </div>
            ) : (
              openRooms.map((rm) => {
                const canRejoinPlaying =
                  rm.status === 'playing' &&
                  ((rm.disconnectedCount ?? 0) > 0 || rm.roomCode === rejoinRoomCode);
                const rmLabel =
                  regionProfile.gameLabels[rm.gameId]?.shortName ??
                  GAME_CATALOG.find((g) => g.id === rm.gameId)?.shortName ??
                  rm.gameId;
                return (
                  <div key={rm.roomCode} className="open-room-card">
                    <div>
                      <div className="row-inline" style={{ gap: 8 }}>
                        <span className="room-code-badge">{rm.roomCode}</span>
                        <strong>
                          {rm.hostName}&apos;s {rmLabel} Table
                        </strong>
                      </div>
                      <div className="muted" style={{ fontSize: '0.78rem', marginTop: 4 }}>
                        {rm.humanCount} player{rm.humanCount !== 1 ? 's' : ''}
                        {rm.botCount > 0 ? ` + ${rm.botCount} bot${rm.botCount > 1 ? 's' : ''}` : ''} •{' '}
                        {rm.status === 'lobby'
                          ? 'Waiting in lobby'
                          : canRejoinPlaying
                            ? 'In progress • Open seat to rejoin'
                            : 'Match in progress'}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={rm.status !== 'lobby' && !canRejoinPlaying}
                      onClick={() => onJoinWifiRoom(rm.roomCode)}
                    >
                      {rm.status === 'lobby' ? 'Join' : canRejoinPlaying ? 'Rejoin' : 'Playing'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Invite QR + Offline Modes */}
        <div className="stack">
          {networkInfo && (
            <section className="panel stack" style={{ alignItems: 'center', textAlign: 'center' }}>
              <h2 className="panel-title" style={{ width: '100%' }}>
                <span>Invite Friends &amp; Family</span>
              </h2>
              <QrCodeBox
                value={networkInfo.primaryUrl}
                fallbackSvg={networkInfo.qrSvg}
                label="Turup App QR Code"
              />
              <div className="wifi-url-pill" style={{ width: '100%' }}>
                {networkInfo.primaryUrl}
              </div>
              <button
                type="button"
                className="btn btn-whatsapp btn-sm"
                style={{ width: '100%' }}
                onClick={() => {
                  trackEvent('turup_invite_shared', { game_id: selectedGameId, method: 'whatsapp' });
                  openWhatsAppShare(
                    `🃏 Come play ${selectedLabel.name} on Turup!\nWorks on Wi-Fi, 4G/5G or offline — zero download:\n${networkInfo.primaryUrl}`
                  );
                }}
              >
                Share Turup on WhatsApp
              </button>
            </section>
          )}

          <section className="panel stack">
            <h2 className="panel-title">
              <span>Offline &amp; 1-Phone Mode</span>
              <span className="badge">Zero Internet</span>
            </h2>
            <p className="muted" style={{ margin: 0 }}>
              Pass one phone around with privacy shields—perfect for trains, flights, and power cuts.
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                const next = [...passNames];
                next[0] = playerName || 'Player 1';
                setPassNames(next);
                setShowPassSetup((v) => !v);
              }}
            >
              {regionProfile.ui.passAndPlay} ({selectedLabel.shortName})
            </button>

            {showPassSetup && (
              <div className="stack" style={{ marginTop: 6, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                {Array.from({ length: passSeatCount }, (_, idx) => (
                  <input
                    key={idx}
                    className="text-input"
                    style={{ padding: '8px 12px', fontSize: '0.88rem' }}
                    placeholder={`Player ${idx + 1}`}
                    value={passNames[idx] ?? `Player ${idx + 1}`}
                    onChange={(e) => {
                      const copy = [...passNames];
                      copy[idx] = e.target.value;
                      setPassNames(copy);
                    }}
                  />
                ))}
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onStartPassAndPlay(selectedGameId, passNames.slice(0, passSeatCount))}
                >
                  Start Pass &amp; Play {selectedLabel.shortName}
                </button>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Regional-Sorted All-India Card Game Library */}
      <section className="panel">
        <h2 className="panel-title">
          <span>{regionProfile.ui.libraryTitle}</span>
          <span className="muted" style={{ fontSize: '0.78rem' }}>
            Ranked for {regionProfile.label}
          </span>
        </h2>

        <div className="game-catalog-grid">
          {orderedGames.map((game) => {
            const loc = regionProfile.gameLabels[game.id];
            const watermark =
              game.id === 'twenty-eight'
                ? '♠'
                : game.id === 'twenty-nine'
                  ? '♥'
                  : game.id === 'donkey'
                    ? '♣'
                    : game.id === 'callbreak'
                      ? '👑'
                      : '♦';
            return (
              <button
                key={game.id}
                type="button"
                className={`game-card royal-showcase-card ${selectedGameId === game.id ? 'selected' : ''}`}
                onClick={() => handleSelectGame(game.id)}
              >
                <span className="game-card-watermark" aria-hidden="true">{watermark}</span>
                <div className="game-card-top">
                  <strong style={{ fontSize: '1.02rem' }}>{loc?.name ?? game.name}</strong>
                  <span className="badge live game-card-play-pill">Play →</span>
                </div>
                <span className="muted" style={{ fontSize: '0.8rem', position: 'relative', zIndex: 1 }}>
                  {loc?.tagline ?? game.tagline}
                </span>
                <span className="muted" style={{ fontSize: '0.74rem', marginTop: 'auto', position: 'relative', zIndex: 1 }}>
                  {game.exactPlayers
                    ? `${game.exactPlayers} Players`
                    : `${game.minPlayers}–${game.maxPlayers} Players`}
                  {game.teamBased ? ' • Partnerships' : ' • Free-for-all'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {!isStandalone && (
        <section className="panel mobile-app-strip" aria-label="Install Turup on Android or iPhone">
          <div className="mobile-app-strip-head">
            <img
              src="/icons/icon-192.png"
              alt="Turup App Icon"
              className="install-banner-icon"
              width={44}
              height={44}
            />
            <div>
              <strong style={{ color: 'var(--kasavu-gold-bright)', fontSize: '0.96rem' }}>
                Play Full-Screen on Android &amp; iPhone
              </strong>
              <div className="muted" style={{ fontSize: '0.78rem', marginTop: 2 }}>
                Add Turup to your Home Screen in 5 seconds — edge-to-edge table, zero browser bar &amp; works offline.
              </div>
            </div>
          </div>
          <div className="mobile-app-strip-btns">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => (mobilePlatform === 'android' && hasNativeInstallPrompt ? onInstallPwa() : onOpenInstallGuide('android'))}
            >
              🤖 Android Install
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onOpenInstallGuide('ios')}
            >
              🍎 iPhone / iPad Guide
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onToggleFullscreen}
            >
              {isFullscreen ? '⤡ Exit Full Screen' : '⛶ Full Screen'}
            </button>
          </div>
        </section>
      )}

      <AdSlot placement="home" />

      {/* SEO-friendly Footer with Crawlable Game Guide Links */}
      <footer className="site-legal-footer">
        <span>Turup ({regionProfile.brandNative}) • Free Indian Card Games PWA</span>
        <div className="site-legal-links">
          <a href="/games/28-card-game.html">28 Guide</a>
          <span>•</span>
          <a href="/games/29-card-game.html">29 Guide</a>
          <span>•</span>
          <a href="/games/bhabhi-donkey.html">Bhabhi / Donkey</a>
          <span>•</span>
          <a href="/games/callbreak.html">Callbreak</a>
          <span>•</span>
          <a href="/games/56-card-game.html">56 Guide</a>
          <span>•</span>
          <a href="/about.html">About</a>
          <span>•</span>
          <a href="/privacy.html">Privacy</a>
          <span>•</span>
          <a href={COMMUNITY_LINKS.github} target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
        </div>
      </footer>
    </div>
  );
};
