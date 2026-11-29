import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GAME_CATALOG } from '../../shared/games/index.js';
import { NetworkInfoResponse } from '../../shared/protocol.js';
import { REGION_PROFILES, RegionLocale, RegionProfile } from '../../shared/regions.js';
import { MobilePlatform } from '../hooks/usePwaInstall.js';
import { OpenRoomItem } from '../hooks/useWifiClient.js';
import { trackEvent } from '../utils/analytics.js';
import { openWhatsAppShare } from '../utils/share.js';
import { soundEngine } from '../utils/sound.js';
import { AdSlot } from './AdSlot.js';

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
  onToggleFullscreen: () => void;
  onChangeLocale: (locale: RegionLocale) => void;
  onInstallPwa: () => void;
  onOpenInstallGuide: (tab?: 'android' | 'ios') => void;
  onOpenCookieSettings: () => void;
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

interface MiniFanCard {
  rank: string;
  suit: '♠' | '♥' | '♦' | '♣';
  red: boolean;
}

const PREVIEW_CARDS: Record<string, [MiniFanCard, MiniFanCard, MiniFanCard]> = {
  'twenty-eight': [
    { rank: '9', suit: '♥', red: true },
    { rank: 'J', suit: '♠', red: false },
    { rank: 'A', suit: '♦', red: true },
  ],
  rummy: [
    { rank: 'Q', suit: '♥', red: true },
    { rank: 'K', suit: '♥', red: true },
    { rank: 'A', suit: '♥', red: true },
  ],
  'twenty-nine': [
    { rank: '9', suit: '♠', red: false },
    { rank: 'J', suit: '♥', red: true },
    { rank: '10', suit: '♣', red: false },
  ],
  donkey: [
    { rank: 'K', suit: '♥', red: true },
    { rank: 'A', suit: '♠', red: false },
    { rank: 'Q', suit: '♦', red: true },
  ],
  callbreak: [
    { rank: 'K', suit: '♠', red: false },
    { rank: 'A', suit: '♠', red: false },
    { rank: 'Q', suit: '♠', red: false },
  ],
  'fifty-six': [
    { rank: 'J', suit: '♠', red: false },
    { rank: '9', suit: '♥', red: true },
    { rank: 'J', suit: '♣', red: false },
  ],
};

const GAME_SUIT: Record<string, { sym: string; red?: boolean }> = {
  'twenty-eight': { sym: '♠' },
  rummy: { sym: '♥', red: true },
  'twenty-nine': { sym: '♦', red: true },
  donkey: { sym: '♣' },
  callbreak: { sym: '♠' },
  'fifty-six': { sym: '♦', red: true },
};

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
  onToggleFullscreen,
  onChangeLocale,
  onInstallPwa,
  onOpenInstallGuide,
  onOpenCookieSettings,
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
  const [centerFlipped, setCenterFlipped] = useState(false);
  const [passNames, setPassNames] = useState<string[]>([
    playerName || 'Player 1',
    'Player 2',
    'Player 3',
    'Player 4',
    'Player 5',
    'Player 6',
  ]);
  const launcherRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!initialGameId && regionProfile.featuredOrder[0]) {
      setSelectedGameId(regionProfile.featuredOrder[0]);
    }
  }, [regionProfile.locale, initialGameId, regionProfile.featuredOrder]);

  useEffect(() => {
    setCenterFlipped(false);
  }, [selectedGameId]);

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
  const fanCards = PREVIEW_CARDS[selectedMeta.id] ?? PREVIEW_CARDS['twenty-eight'];

  const handleSelectGame = (gameId: string) => {
    setSelectedGameId(gameId);
    setShowPassSetup(false);
    trackEvent('turup_game_selected', { game_id: gameId, locale: regionProfile.locale });
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (joinCode.trim().length < 4) return;
    onJoinWifiRoom(joinCode.trim().toUpperCase());
  };

  const shareUrl = networkInfo?.primaryUrl || 'https://turup.app';

  return (
    <div className="home-container clean-home">
      {/* Compact Single-Row Top Bar */}
      <header className="clean-topbar">
        <div className="clean-brand">
          <img
            src="/icons/icon-192.png"
            alt="Turup"
            className="clean-brand-icon"
            width={40}
            height={40}
          />
          <div className="clean-brand-text">
            <div className="clean-brand-row">
              <h1 className="clean-brand-name">Turup</h1>
              <span className="clean-brand-native">{regionProfile.brandNative}</span>
            </div>
            <div className="clean-brand-meta">
              <span className={`status-dot ${wsConnected ? 'online' : 'offline'}`} />
              <span>{wsConnected ? 'Live Multiplayer' : 'Offline Mode'}</span>
              {detectedRegion && <span className="clean-geo-sep">• {detectedRegion}</span>}
            </div>
          </div>
        </div>

        <div className="clean-topbar-actions">
          <label className="clean-locale-pill" title="Language">
            <span aria-hidden="true">🌐</span>
            <select
              className="locale-select"
              value={regionProfile.locale}
              onChange={(e) => onChangeLocale(e.target.value as RegionLocale)}
              aria-label="Select language"
            >
              {LOCALE_LIST.map((code) => (
                <option key={code} value={code}>
                  {REGION_PROFILES[code].nativeLabel}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="btn btn-secondary btn-sm icon-btn"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
            aria-label={isFullscreen ? 'Exit Full Screen' : 'Enter Full Screen'}
          >
            {isFullscreen ? '⤡' : '⛶'}
          </button>

          {!isStandalone && (
            <button
              type="button"
              className="clean-app-btn"
              onClick={mobilePlatform === 'ios' ? () => onOpenInstallGuide('ios') : onInstallPwa}
              title="Install Turup App for full-screen & offline play"
            >
              <svg
                className="install-arrow-svg"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3v12" />
                <path d="m7 11 5 5 5-5" />
                <path d="M5 20h14" />
              </svg>
              <span>{mobilePlatform === 'ios' ? 'Get App' : hasNativeInstallPrompt ? 'Install App' : 'Get App'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Contextual Invite or Mid-Game Rejoin Card (only shown when relevant) */}
      {initialRoomCode && (
        <section className="clean-invite-card">
          <div className="clean-step-kicker">ROOM INVITE</div>
          <div className="clean-invite-title">
            Join Table <span className="room-code-badge">{initialRoomCode}</span>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onJoinWifiRoom(initialRoomCode);
            }}
            className="clean-inline-form"
          >
            <input
              className="text-input"
              maxLength={18}
              placeholder="Your name..."
              value={playerName}
              onChange={(e) => onChangePlayerName(e.target.value)}
              autoFocus
            />
            <button type="submit" className="btn btn-primary" disabled={!wsConnected}>
              Join Now
            </button>
          </form>
        </section>
      )}

      {rejoinRoomCode && rejoinRoomCode !== initialRoomCode && (
        <section className="clean-invite-card">
          <div className="clean-rejoin-row">
            <div>
              <div className="clean-step-kicker">SEAT RESERVED</div>
              <div className="clean-invite-title">
                Table <span className="room-code-badge">{rejoinRoomCode}</span>
              </div>
            </div>
            <div className="row-inline">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!wsConnected}
                onClick={() => onJoinWifiRoom(rejoinRoomCode)}
              >
                Rejoin
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onDismissRejoin}
                aria-label="Dismiss rejoin"
              >
                ✕
              </button>
            </div>
          </div>
        </section>
      )}

      {/* STEP 1: Single Unmistakable Game Picker */}
      <section className="clean-section" aria-label="Choose a card game">
        <div className="clean-section-head">
          <span className="clean-step-kicker">1. CHOOSE GAME</span>
          <span className="muted" style={{ fontSize: '0.76rem' }}>
            6 Free Indian Card Games
          </span>
        </div>

        <div className="clean-game-grid" role="tablist" aria-label="Select card game">
          {orderedGames.map((game) => {
            const loc = regionProfile.gameLabels[game.id];
            const suit = GAME_SUIT[game.id] ?? { sym: '♠' };
            const isSelected = selectedGameId === game.id;
            const playersBadge = game.exactPlayers
              ? `${game.exactPlayers}P ${game.teamBased ? (game.exactPlayers === 6 ? '3v3' : '2v2') : 'FFA'}`
              : `${game.minPlayers}–${game.maxPlayers}P`;

            return (
              <button
                key={game.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`clean-game-tile ${isSelected ? 'is-selected' : ''}`}
                onClick={() => handleSelectGame(game.id)}
              >
                <div className="clean-tile-top">
                  <span className={`clean-tile-suit ${suit.red ? 'is-red' : ''}`} aria-hidden="true">
                    {suit.sym}
                  </span>
                  <span className="clean-tile-players">{playersBadge}</span>
                </div>
                <div className="clean-tile-name">{loc?.shortName ?? game.shortName}</div>
                <div className="clean-tile-sub">{game.id === 'rummy' ? '13-Card • Jokers' : game.id === 'twenty-eight' ? 'Hidden Turup' : game.id === 'twenty-nine' ? '29 pts • +1 Last' : game.id === 'donkey' ? 'Escape / Vettu' : game.id === 'callbreak' ? '♠ Always Trump' : 'Double Deck'}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* STEP 2: Single Clear Play Launcher Card */}
      <section ref={launcherRef} className="clean-launcher-card" aria-label={`Play ${selectedLabel.name}`}>
        <div className="clean-launcher-head">
          <div className="clean-launcher-info">
            <div className="clean-step-kicker">2. START PLAYING</div>
            <h2 className="clean-launcher-title">{selectedLabel.name}</h2>
            <p className="clean-launcher-desc">{selectedLabel.tagline}</p>
            <button
              type="button"
              className="clean-text-link"
              onClick={() => onShowRules(selectedMeta.id)}
            >
              How to play {selectedLabel.shortName} →
            </button>
          </div>

          {/* Tasteful Interactive 3-Card Fan Preview (tap center card to flip) */}
          <button
            type="button"
            className={`clean-mini-fan ${centerFlipped ? 'is-flipped' : ''}`}
            onClick={() => {
              setCenterFlipped((v) => !v);
              soundEngine.playCardSelect();
            }}
            title="Tap to flip trump card"
            aria-label="Interactive card fan preview"
          >
            <span className={`cmf-card cmf-left ${fanCards[0].red ? 'is-red' : ''}`}>
              <span className="cmf-rank">{fanCards[0].rank}</span>
              <span className="cmf-suit">{fanCards[0].suit}</span>
            </span>
            <span className="cmf-card cmf-center">
              <span className="cmf-inner">
                <span className="cmf-face cmf-back">♠</span>
                <span className={`cmf-face cmf-front ${fanCards[1].red ? 'is-red' : ''}`}>
                  <span className="cmf-rank">{fanCards[1].rank}</span>
                  <span className="cmf-suit">{fanCards[1].suit}</span>
                </span>
              </span>
            </span>
            <span className={`cmf-card cmf-right ${fanCards[2].red ? 'is-red' : ''}`}>
              <span className="cmf-rank">{fanCards[2].rank}</span>
              <span className="cmf-suit">{fanCards[2].suit}</span>
            </span>
          </button>
        </div>

        {/* Name Input */}
        <div className="clean-name-row">
          <label className="clean-field-label" htmlFor="player-name-input">
            {regionProfile.ui.yourNameLabel}
          </label>
          <input
            id="player-name-input"
            className="text-input clean-input"
            maxLength={18}
            placeholder="Enter your name (optional)..."
            value={playerName}
            onChange={(e) => onChangePlayerName(e.target.value)}
          />
        </div>

        {/* Two Unmistakable Primary Start Buttons */}
        <div className="clean-cta-grid">
          <button
            type="button"
            className="btn btn-primary clean-cta-btn"
            onClick={() => onStartSolo(selectedMeta.id)}
          >
            <span>Play Solo vs AI</span>
            <span className="clean-cta-sub">Instant • Works Offline</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary clean-cta-btn clean-cta-host"
            disabled={!wsConnected}
            onClick={() => onCreateWifiRoom(selectedMeta.id)}
          >
            <span>Host Friends Table</span>
            <span className="clean-cta-sub">Room Code • WhatsApp &amp; QR</span>
          </button>
        </div>

        {/* Join by Code + Pass & Play (1 Phone) */}
        <div className="clean-secondary-bar">
          <form onSubmit={handleJoinSubmit} className="clean-join-form">
            <input
              id="room-code-input"
              className="text-input clean-code-input"
              maxLength={6}
              placeholder="Room code (e.g. ABCD)"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              aria-label="Enter room code"
            />
            <button
              type="submit"
              className="btn btn-secondary"
              disabled={!wsConnected || joinCode.trim().length < 4}
            >
              Join Table
            </button>
          </form>

          <button
            type="button"
            className="clean-pass-toggle"
            onClick={() => {
              const next = [...passNames];
              next[0] = playerName || 'Player 1';
              setPassNames(next);
              setShowPassSetup((v) => !v);
            }}
          >
            {showPassSetup ? 'Hide Pass & Play ▲' : `Pass & Play on 1 Phone (${passSeatCount}P) ▾`}
          </button>
        </div>

        {showPassSetup && (
          <div className="clean-pass-drawer">
            <div className="clean-pass-inputs">
              {Array.from({ length: passSeatCount }, (_, idx) => (
                <input
                  key={idx}
                  className="text-input clean-input"
                  placeholder={`Player ${idx + 1}`}
                  value={passNames[idx] ?? `Player ${idx + 1}`}
                  onChange={(e) => {
                    const copy = [...passNames];
                    copy[idx] = e.target.value;
                    setPassNames(copy);
                  }}
                />
              ))}
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              onClick={() => onStartPassAndPlay(selectedMeta.id, passNames.slice(0, passSeatCount))}
            >
              Start {selectedLabel.shortName} (Pass &amp; Play)
            </button>
          </div>
        )}
      </section>

      {/* Sleek 1-Row App Install Strip (hidden once installed) */}
      {!isStandalone && (
        <button
          type="button"
          className="clean-install-strip"
          onClick={mobilePlatform === 'ios' ? () => onOpenInstallGuide('ios') : onInstallPwa}
        >
          <span className="clean-install-strip-left">
            <img
              src="/icons/icon-192.png"
              alt=""
              className="clean-install-mini-icon"
              width={36}
              height={36}
            />
            <span className="clean-install-strip-copy">
              <strong>
                {mobilePlatform === 'ios'
                  ? 'Add Turup Web App to iPhone'
                  : 'Install Turup Web App'}
              </strong>
              <span>No Play Store or App Store • Bridges iPhone &amp; Android friends</span>
            </span>
          </span>
          <span className="clean-install-strip-cta">
            <svg
              className="install-arrow-svg"
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3v12" />
              <path d="m7 11 5 5 5-5" />
              <path d="M5 20h14" />
            </svg>
            <span>{mobilePlatform === 'ios' ? 'Add' : 'Install'}</span>
          </span>
        </button>
      )}

      {/* Active Open Rooms (only shown if at least 1 live room exists) */}
      {openRooms.length > 0 && (
        <section className="panel stack">
          <div className="row-inline" style={{ justifyContent: 'space-between' }}>
            <span className="clean-step-kicker" style={{ margin: 0 }}>
              LIVE OPEN TABLES ({openRooms.length})
            </span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onRefreshRooms}>
              Refresh
            </button>
          </div>

          {openRooms.map((rm) => {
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
                      {rm.hostName}&apos;s {rmLabel}
                    </strong>
                  </div>
                  <div className="muted" style={{ fontSize: '0.76rem', marginTop: 3 }}>
                    {rm.humanCount}P{rm.botCount > 0 ? ` + ${rm.botCount} AI` : ''} •{' '}
                    {rm.status === 'lobby'
                      ? 'Waiting in lobby'
                      : canRejoinPlaying
                        ? 'Open seat to rejoin'
                        : 'In progress'}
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
          })}
        </section>
      )}

      <AdSlot placement="home" />

      {/* Clean Minimal Footer with App Install, Share, Privacy & Crawlable SEO Guides */}
      <footer className="clean-footer">
        <div className="clean-footer-actions">
          {!isStandalone && (
            <button
              type="button"
              className="clean-footer-pill"
              onClick={() => onOpenInstallGuide(mobilePlatform === 'ios' ? 'ios' : 'android')}
            >
              📲 Install on Android / iPhone
            </button>
          )}
          <button
            type="button"
            className="clean-footer-pill"
            onClick={() => {
              trackEvent('turup_invite_shared', { game_id: selectedMeta.id, method: 'whatsapp' });
              openWhatsAppShare(
                `Play ${selectedLabel.name} free on Turup — private hands on every phone, zero download:\n${shareUrl}`
              );
            }}
          >
            Share on WhatsApp
          </button>
          <button
            type="button"
            className="clean-footer-pill"
            onClick={onOpenCookieSettings}
          >
            🍪 Privacy &amp; Cookies
          </button>
        </div>

        <nav className="site-legal-links" aria-label="Game guides and legal">
          <a href="/games/28-card-game">28 Guide</a>
          <span>•</span>
          <a href="/games/indian-rummy">Rummy Guide</a>
          <span>•</span>
          <a href="/games/29-card-game">29 Guide</a>
          <span>•</span>
          <a href="/games/bhabhi-donkey">Bhabhi / Donkey</a>
          <span>•</span>
          <a href="/games/callbreak">Callbreak</a>
          <span>•</span>
          <a href="/games/56-card-game">56 Guide</a>
          <span>•</span>
          <a href="/about">About</a>
          <span>•</span>
          <a href="/privacy">Privacy</a>
        </nav>

        <div className="muted" style={{ fontSize: '0.72rem' }}>
          Turup (turup.app) • 100% Free Social Card Games • Zero Real Money
        </div>
      </footer>
    </div>
  );
};
