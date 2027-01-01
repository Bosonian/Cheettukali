import { WhatsNew } from './WhatsNew.js';
import { Support } from './Support.js';
import { features } from '../../shared/features.js';
import { GameSettingsPanel } from './GameSettingsPanel.js';
import type { TableChange } from '../../shared/tableSettings.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GAME_CATALOG } from '../../shared/games/catalog.js';
import { NetworkInfoResponse } from '../../shared/protocol.js';
import { REGION_PROFILES, RegionLocale, RegionProfile } from '../../shared/regions.js';
import { OpenRoomItem } from '../hooks/useWifiClient.js';
import { trackEvent } from '../utils/analytics.js';
import { openWhatsAppShare } from '../utils/share.js';

interface HomeScreenProps {
  pairing:boolean;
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
  isStandalone: boolean;
  onToggleFullscreen: () => void;
  onChangeLocale: (locale: RegionLocale) => void;
  onInstallApp: () => void;
  onOpenCookieSettings: () => void;
  onChangePlayerName: (name: string) => void;
  onCreateWifiRoom: (gameId: string) => void;
  onJoinWifiRoom: (roomCode: string) => void;
  onDismissRejoin: () => void;
  onStartSolo: (gameId: string, options: TableChange) => void;
  onStartPassAndPlay: (gameId: string, names: string[], options: TableChange) => void;
  onShowRules: (gameId?: string) => void;
  onRefreshRooms: () => void;
  onSavedTables?: () => void;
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

const subtitles: Record<string, string> = {
  snakes: 'Race to 100',
  'four-in-a-row': 'Line up four',
  bluff: 'Catch a false claim',
  ludo: 'Race to the centre',
  'quick-ludo': 'Bring two home',
  'twenty-eight': 'Find the hidden trump',
  'twenty-nine': 'Take the last trick',
  donkey: 'Escape the pile',
  rummy: 'Make two sequences',
  callbreak: 'Meet your bid',
  'fifty-six': 'Bid with two decks',
};
function preference(key: string) {
  try {
    return localStorage.getItem('turup_' + key) ?? '';
  } catch {
    return '';
  }
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  pairing,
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
  isStandalone,
  onToggleFullscreen,
  onChangeLocale,
  onInstallApp,
  onOpenCookieSettings,
  onChangePlayerName,
  onCreateWifiRoom,
  onJoinWifiRoom,
  onDismissRejoin,
  onStartSolo,
  onStartPassAndPlay,
  onShowRules,
  onRefreshRooms,
  onSavedTables,
}) => {
  const plainVisit = !pairing && !initialRoomCode && !initialGameId && !rejoinRoomCode && !window.__TURUP_TABLE_INVITE__;
  const ml = regionProfile.locale === 'ml';
  // Snapshot the saved nickname before any edits. Remember only a boolean in this tab.
  const [greetingName] = useState(() => {
    try {
      if (
        !features.whatsNew ||
        !plainVisit ||
        sessionStorage.getItem('turup_greeted') ||
        sessionStorage.getItem('cardtable_last_room')
      )
        return '';
      return playerName.trim();
    } catch {
      return '';
    }
  });
  useEffect(() => {
    if (greetingName) {
      try {
        sessionStorage.setItem('turup_greeted', '1');
      } catch {
        /* Optional greeting only. */
      }
    }
  }, [greetingName]);
  const [recent] = useState(() => GAME_CATALOG.find((g) => g.id === preference('recent'))?.id);
  const [stars, setStars] = useState(() =>
    preference('stars')
      .split(',')
      .filter((id) => GAME_CATALOG.some((g) => g.id === id)),
  );
  const [filter, setFilter] = useState('all');
  const [options, setOptions] = useState<TableChange>({});
  const [download, setDownload] = useState('Save games offline');
  const [selectedGameId, setSelectedGameId] = useState<string>(
    initialGameId ?? recent ?? regionProfile.featuredOrder[0] ?? 'twenty-eight',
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
  const launcherRef = useRef<HTMLElement | null>(null);

  const orderedGames = useMemo(() => {
    const order = regionProfile.featuredOrder;
    return [...GAME_CATALOG].sort((a, b) => {
      const ia = order.indexOf(a.id);
      const ib = order.indexOf(b.id);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [regionProfile.featuredOrder]);

  const visible = (category: string) =>
    orderedGames.filter(
      (g) =>
        category === 'all' ||
        (category === 'stars'
          ? stars.includes(g.id)
          : category === 'board'
            ? g.board
            : category === 'cards'
              ? !g.board
              : category === 'quick'
                ? g.id === 'quick-ludo' || g.id === 'four-in-a-row'
                : g.minPlayers === 2),
    );
  const selectedMeta = orderedGames.find((g) => g.id === selectedGameId) ?? orderedGames[0];
  const selectedLabel = regionProfile.gameLabels[selectedMeta.id] ?? {
    name: selectedMeta.name,
    shortName: selectedMeta.shortName,
    tagline: selectedMeta.tagline,
  };
  const passSeatCount = selectedMeta.exactPlayers ?? options.seatCount ?? 4;

  const handleSelectGame = (gameId: string) => {
    setOptions({});
    setSelectedGameId(gameId);
    setShowPassSetup(false);
    const launcher = launcherRef.current;
    if (launcher && launcher.getBoundingClientRect().top + 80 > window.innerHeight)
      launcher.scrollIntoView({ block: 'center' });
    trackEvent('game_selected', { game_type: gameId });
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (joinCode.trim().length < 4) return;
    onJoinWifiRoom(joinCode.trim().toUpperCase());
  };

  const shareUrl = networkInfo?.primaryUrl || 'https://turup.app';

  return (
    <main className="home-container clean-home">
      {/* Compact Single-Row Top Bar */}
      <header className="clean-topbar">
        <div className="clean-brand">
          <img src="/icons/icon-192.png" alt="Turup" className="clean-brand-icon" width={40} height={40} />
          <div className="clean-brand-text">
            <div className="clean-brand-row">
              <h1 className="clean-brand-name">Turup</h1>
              <span className="clean-brand-native">{regionProfile.brandNative}</span>
            </div>
            <div className="clean-brand-meta">
              <span className={`status-dot ${wsConnected ? 'online' : 'offline'}`} />
              <span>{wsConnected ? 'Live' : 'Offline'}</span>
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
              onClick={onInstallApp}
              title="Install Turup Web App (no Play Store or App Store needed)"
            >
              <span className="install-live-dot" aria-hidden="true" />
              <svg
                className="install-arrow-svg"
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3v12" />
                <path d="m7 11 5 5 5-5" />
                <path d="M5 20h14" />
              </svg>
              <span>Install</span>
            </button>
          )}
        </div>
      </header>

      <div className="game-night">
        <h2>
          India’s Game Night. <em>Anywhere.</em>
        </h2>
        {plainVisit && greetingName && greetingName === playerName.trim() ? (
          <p className="lobby-greeting" lang={ml ? 'ml' : 'en'}>
            {ml ? 'വീണ്ടും സ്വാഗതം, ' : 'Welcome back, '}
            <bdi>{greetingName}</bdi>! <span aria-hidden="true">👋</span>{' '}
            {ml ? 'ഒരു കളി കൂടി ആയാലോ?' : 'Ready for another game?'}
          </p>
        ) : (
          <p>Old friends. Familiar games. No distance.</p>
        )}
      </div>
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
              aria-label="Your name"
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

      {features.party && pairing && <p className="panel" role="status">TV code ready. Pick a game, tap Play with friends, then confirm Pair TV in your lobby.</p>}
      {/* STEP 1: Single Unmistakable Game Picker */}
      <section className="clean-section" aria-label="Select a game">
        <div className="night-tabs">
          {['all', ...(stars.length ? ['stars'] : []), 'cards', 'board', 'two', 'quick']
            .filter((k) => visible(k).length)
            .map((key) => (
              <button
                type="button"
                key={key}
                aria-pressed={filter === key}
                onClick={() => {
                  setFilter(key);
                  if (!visible(key).some((g) => g.id === selectedGameId))
                    handleSelectGame(visible(key)[0].id);
                }}
              >
                {key === 'stars'
                  ? '★ Favourites'
                  : key === 'all'
                    ? 'All games'
                    : key === 'cards'
                      ? 'Cards'
                      : key === 'board'
                        ? 'Board'
                        : key === 'quick'
                          ? 'Quick'
                          : 'Two players'}
              </button>
            ))}
        </div>
        <div className="clean-game-grid" data-category={filter}>
          {visible(filter).map((game) => {
            const loc = regionProfile.gameLabels[game.id];
            const isSelected = selectedGameId === game.id;
            const playersBadge =
              game.id === 'four-in-a-row'
                ? '2P'
                : game.exactPlayers
                  ? `${game.exactPlayers}P ${game.teamBased ? (game.exactPlayers === 6 ? '3v3' : '2v2') : 'FFA'}`
                  : `${game.minPlayers}–${game.maxPlayers}P`;

            return (
              <button
                key={game.id}
                type="button"
                data-game={game.id}
                aria-pressed={isSelected}
                className={`clean-game-tile ${isSelected ? 'is-selected' : ''}`}
                onClick={() => handleSelectGame(game.id)}
              >
                <span className="clean-tile-name">{loc?.shortName ?? game.shortName}</span>
                <span className="clean-tile-sub">
                  {playersBadge} ·{' '}
                  {game.id === 'donkey' || game.id === 'snakes'
                    ? 'Easy'
                    : game.id === 'fifty-six'
                      ? 'Advanced'
                      : 'Medium'}
                </span>
                <span className="clean-tile-sub">{subtitles[game.id]}</span>
                <span aria-hidden="true" className="tile-art">
                  {game.id.endsWith('ludo') ? (
                    '⚄'
                  ) : game.id === 'bluff' ? (
                    '? ♠'
                  ) : game.id === 'snakes' ? (
                    '🐍'
                  ) : game.id === 'four-in-a-row' ? (
                    <svg width="32" height="23" viewBox="0 0 32 23">
                      <rect width="32" height="23" rx="4" fill="#115858" stroke="#f4cc7d" />
                      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => (
                        <circle
                          key={i}
                          cx={5.5 + 7 * (i % 4)}
                          cy={4.5 + 7 * Math.floor(i / 4)}
                          r="2.7"
                          fill={i >= 8 ? '#ffbe50' : [1, 4, 5, 7].includes(i) ? '#f26764' : '#062c2d'}
                        />
                      ))}
                    </svg>
                  ) : (
                    ''
                  )}
                  {PREVIEW_CARDS[game.id]?.map(({ rank, suit, red }, i) => (
                    <i key={i} style={{ color: red ? '#a82e39' : '#103528' }}>
                      {rank}
                      <br />
                      {suit}
                    </i>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* STEP 2: Single Clear Play Launcher Card */}
      <section ref={launcherRef} className="clean-launcher-card" aria-label={`Play ${selectedLabel.name}`}>
        <div className="night-selected">
          <h3 className="clean-launcher-title">{selectedLabel.name}</h3>
          <button
            type="button"
            className="star-game"
            aria-label="Favourite"
            aria-pressed={stars.includes(selectedMeta.id)}
            onClick={() => {
              const next = stars.includes(selectedMeta.id)
                ? stars.filter((id) => id !== selectedMeta.id)
                : [...stars, selectedMeta.id];
              setStars(next);
              if (filter === 'stars') setFilter('all');
              try {
                localStorage.setItem('turup_stars', next.join(','));
              } catch {}
            }}
          >
            {stars.includes(selectedMeta.id) ? '★' : '☆'}
          </button>
        </div>
        <p className="clean-launcher-desc">{selectedLabel.tagline}</p>
        <div className="night-actions">
          <button type="button" className="clean-text-link" onClick={() => onShowRules(selectedMeta.id)}>
            How to play →
          </button>
          {recent === selectedMeta.id && <small>Last played</small>}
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
            placeholder="Nickname (optional)"
            value={playerName}
            onChange={(e) => onChangePlayerName(e.target.value)}
          />
        </div>

        {selectedMeta.id === 'four-in-a-row' && (
          <details className="local-options">
            <summary>Solo difficulty · {options.difficulty ?? 'normal'}</summary>
            <GameSettingsPanel id={selectedMeta.id} options={options} change={setOptions} />
          </details>
        )}
        {!selectedMeta.exactPlayers && (
          <details className="local-options">
            <summary>Local settings · {passSeatCount} players</summary>
            <label>
              Players{' '}
              <select
                value={passSeatCount}
                onChange={(e) => setOptions({ ...options, seatCount: Number(e.target.value) })}
              >
                {Array.from({ length: selectedMeta.maxPlayers - selectedMeta.minPlayers + 1 }, (_, i) => (
                  <option key={i}>{selectedMeta.minPlayers + i}</option>
                ))}
              </select>
            </label>
            <GameSettingsPanel
              id={selectedMeta.id}
              options={options}
              change={(o) => setOptions({ ...options, ...o })}
            />
          </details>
        )}
        {/* Two Unmistakable Primary Start Buttons */}
        <div className="clean-cta-grid">
          <button
            type="button"
            className="btn btn-secondary clean-cta-btn"
            onClick={() => onStartSolo(selectedMeta.id, options)}
          >
            <span>Play solo</span>
            <span className="clean-cta-sub">Against AI</span>
          </button>

          <button
            type="button"
            className="btn btn-primary clean-cta-btn clean-cta-host"
            disabled={!wsConnected}
            onClick={() => onCreateWifiRoom(selectedMeta.id)}
          >
            <span>Play with friends</span>
            <span className="clean-cta-sub">
              {features.voiceChat && location.hostname === 'turup.app'
                ? ml
                  ? 'സ്വകാര്യ മേശ · വോയ്‌സ്'
                  : 'Private table · Voice'
                : 'Create a table'}
            </span>
          </button>
        </div>

        {onSavedTables && (
          <button type="button" className="btn btn-secondary" onClick={onSavedTables}>
            Saved Tables
          </button>
        )}

        {/* Join by Code + Pass & Play (1 Phone) */}
        <div className="clean-secondary-bar">
          <form onSubmit={handleJoinSubmit} className="clean-join-form">
            <input
              id="room-code-input"
              className="text-input clean-code-input"
              maxLength={6}
              placeholder="Room code"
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
              onClick={() => onStartPassAndPlay(selectedMeta.id, passNames.slice(0, passSeatCount), options)}
            >
              Start {selectedLabel.shortName} (Pass &amp; Play)
            </button>
          </div>
        )}
      </section>

      <div className="night-actions study-links">
        {features.daily && <a href="/daily/">Daily 28 · 5 puzzles →</a>}
        {features.tutorials && <a href="/learn/28/">Learn 28 · മലയാളം →</a>}
      </div>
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
            const canRejoinPlaying = rm.status === 'playing' && rm.roomCode === rejoinRoomCode;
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

      {/* Clean Minimal Footer with Share, Privacy & Crawlable SEO Guides */}
      <footer className="clean-footer">
        <Support />
        <div className="clean-footer-actions">
          {!isStandalone && (
            <button className="clean-footer-pill" onClick={onInstallApp}>
              Install app
            </button>
          )}
          <button
            type="button"
            className="clean-footer-pill"
            onClick={() => {
              trackEvent('invitation_share_clicked', {
                game_type: selectedMeta.id,
                invitation_source: 'whatsapp',
              });
              openWhatsAppShare(
                `Play ${selectedLabel.name} free on Turup — private hands on every phone, zero download:\n${shareUrl}`,
              );
            }}
          >
            Share on WhatsApp
          </button>
          {features.whatsNew && <WhatsNew canShow={plainVisit} ml={ml} />}
          <button type="button" className="clean-footer-pill" onClick={onOpenCookieSettings}>
            🍪 Privacy &amp; Cookies
          </button>
        </div>

        {'serviceWorker' in navigator && (
          <button
            className="clean-footer-pill"
            type="button"
            onClick={async () => {
              setDownload('Saving…');
              try {
                const res = await fetch('/offline.json');
                const { cache, assets } = await res.json();
                await (await caches.open(cache)).addAll(assets);
                setDownload('Games saved on this device');
              } catch {
                setDownload('Connect and retry saving games');
              }
            }}
          >
            {download}
          </button>
        )}
        <nav className="site-legal-links" aria-label="Game guides and legal">
          {features.party && <><a href="/tv/" target="_blank" rel="noopener">Open TV screen</a><span>•</span></>}
          <a href="/games/">All Guides</a>
          <span>•</span>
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
          <a href="/games/bluff">Bluff Guide</a>
          <span>•</span>
          <a href="/games/ludo">Ludo Guide</a>
          <span>•</span>
          <a href="/games/family-boards">Snakes &amp; Four in a Row</a>
          <span>•</span>
          <a href="/changelog">Changelog</a> · <a href="/contact">Help</a> · <a href="/about">About</a>
          <span>•</span>
          <a href="/privacy">Privacy</a>
        </nav>

        <div className="muted" style={{ fontSize: '0.72rem' }}>
          Turup (turup.app) • 100% Free Social Card &amp; Board Games • Zero Real Money
        </div>
      </footer>
    </main>
  );
};
