import React, { useState } from 'react';
import { GAME_CATALOG } from '../../shared/games/index.js';
import { NetworkInfoResponse } from '../../shared/protocol.js';
import { OpenRoomItem } from '../hooks/useWifiClient.js';
import { COMMUNITY_LINKS } from '../config/community.js';
import { openWhatsAppShare } from '../utils/share.js';
import { QrCodeBox } from './QrCodeBox.js';

interface HomeScreenProps {
  wsConnected: boolean;
  networkInfo: NetworkInfoResponse | null;
  openRooms: OpenRoomItem[];
  playerName: string;
  initialRoomCode: string;
  rejoinRoomCode: string | null;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  onChangePlayerName: (name: string) => void;
  onCreateWifiRoom: (gameId: string) => void;
  onJoinWifiRoom: (roomCode: string) => void;
  onDismissRejoin: () => void;
  onStartSolo: (gameId: string) => void;
  onStartPassAndPlay: (gameId: string, names: string[]) => void;
  onShowRules: (gameId?: string) => void;
  onRefreshRooms: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  wsConnected,
  networkInfo,
  openRooms,
  playerName,
  initialRoomCode,
  rejoinRoomCode,
  canInstallPwa,
  onInstallPwa,
  onChangePlayerName,
  onCreateWifiRoom,
  onJoinWifiRoom,
  onDismissRejoin,
  onStartSolo,
  onStartPassAndPlay,
  onShowRules,
  onRefreshRooms,
}) => {
  const [selectedGameId, setSelectedGameId] = useState('twenty-eight');
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [showPassSetup, setShowPassSetup] = useState(false);
  const [passNames, setPassNames] = useState<string[]>([
    playerName || 'Cousin 1',
    'Cousin 2',
    'Cousin 3',
    'Cousin 4',
    'Cousin 5',
    'Cousin 6',
  ]);
  const selectedMeta = GAME_CATALOG.find((g) => g.id === selectedGameId) ?? GAME_CATALOG[0];
  const passSeatCount = selectedMeta.exactPlayers ?? 4;

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    onJoinWifiRoom(joinCode.trim().toUpperCase());
  };

  return (
    <div className="home-container">
      <header className="brand-header">
        <div className="brand-title-wrap">
          <div className="brand-logo" aria-hidden="true">
            🪔
          </div>
          <div>
            <h1 className="brand-title">
              Cheettukali <span className="malayalam-tag">ചീട്ടുകളി</span>
            </h1>
            <p className="brand-subtitle">Tharavadu Veranda • Cousins&apos; Card Table PWA</p>
          </div>
        </div>

        <div className="header-actions">
          <span className="status-pill" title="Connection to multiplayer room server">
            <span className={`status-dot ${wsConnected ? 'online' : 'offline'}`} />
            {wsConnected ? 'Veranda Live' : 'Offline Mode'}
          </span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onShowRules(selectedGameId)}>
            ? Rules
          </button>
          {canInstallPwa && (
            <button type="button" className="btn btn-primary btn-sm" onClick={onInstallPwa}>
              + Install App
            </button>
          )}
        </div>
      </header>

      <div className="veranda-banner">
        <div className="veranda-banner-text">
          <span style={{ fontSize: '1.25rem' }}>☕</span>
          <span>
            Grab a chaya, sit around the veranda mat, and deal <strong>28 (ഇരുപത്തിയെട്ട്)</strong> — every cousin holds private cards on their own phone!
          </span>
        </div>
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
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onDismissRejoin}
                title="Dismiss"
              >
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
                QR TABLE INVITE
              </div>
              <h2 style={{ margin: '3px 0 0', fontFamily: 'Georgia, serif', fontSize: '1.25rem' }}>
                Join Veranda Table <span className="room-code-badge" style={{ marginLeft: 6 }}>{initialRoomCode}</span>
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
              placeholder="Enter your name (e.g. Achu, Meenu)..."
              value={playerName}
              onChange={(e) => onChangePlayerName(e.target.value)}
              autoFocus
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!wsConnected}
            >
              Join Table {initialRoomCode}
            </button>
          </form>
        </section>
      )}

      <div className="home-grid">
        {/* Left: Wi-Fi Room Host & Join */}
        <section className="panel stack">
          <h2 className="panel-title">
            <span>Gather the Cousins</span>
            <span className="badge live">Private Hands per Phone</span>
          </h2>

          <div>
            <label className="field-label" htmlFor="player-name-input">
              Your Name on the Mat
            </label>
            <input
              id="player-name-input"
              className="text-input"
              maxLength={18}
              placeholder="e.g. Achu, Meenu, Unni..."
              value={playerName}
              onChange={(e) => onChangePlayerName(e.target.value)}
            />
          </div>

          <div className="row-inline" style={{ flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 1, minWidth: 160 }}
              disabled={!wsConnected}
              onClick={() => onCreateWifiRoom(selectedGameId)}
            >
              Host {selectedMeta.shortName} Veranda Table
            </button>
          </div>

          {/* Quick Game Switcher Chips */}
          <div className="row-inline" style={{ flexWrap: 'wrap', gap: 6 }}>
            {GAME_CATALOG.filter((g) => g.playable).map((g) => (
              <button
                key={g.id}
                type="button"
                className={`btn btn-sm ${selectedGameId === g.id ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setSelectedGameId(g.id)}
              >
                {g.id === 'donkey' ? '🫏 ' : '♠ '}
                {g.name}
              </button>
            ))}
          </div>

          <form onSubmit={handleJoinSubmit} className="stack" style={{ gap: 8 }}>
            <label className="field-label" htmlFor="room-code-input">
              Join a Friend&apos;s Room Code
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

          {/* Active rooms auto-discovered */}
          <div className="stack" style={{ marginTop: 4 }}>
            <div className="row-inline" style={{ justifyContent: 'space-between' }}>
              <span className="field-label" style={{ margin: 0 }}>
                Open Veranda Tables (Wi-Fi &amp; 4G/5G)
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onRefreshRooms}>
                Refresh
              </button>
            </div>

            {openRooms.length === 0 ? (
              <div className="muted" style={{ fontSize: '0.82rem' }}>
                {wsConnected
                  ? 'No active tables right now — tap "Host New 28 Table" to start one!'
                  : 'Connect to your host Wi-Fi URL to discover tables, or play offline below.'}
              </div>
            ) : (
              openRooms.map((rm) => {
                const canRejoinPlaying =
                  rm.status === 'playing' &&
                  ((rm.disconnectedCount ?? 0) > 0 || rm.roomCode === rejoinRoomCode);
                return (
                  <div key={rm.roomCode} className="open-room-card">
                    <div>
                      <div className="row-inline" style={{ gap: 8 }}>
                        <span className="room-code-badge">{rm.roomCode}</span>
                        <strong>
                          {rm.hostName}&apos;s{' '}
                          {GAME_CATALOG.find((g) => g.id === rm.gameId)?.shortName ?? rm.gameId} Table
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
                <span>Invite Friends to Open App</span>
              </h2>
              <QrCodeBox
                value={networkInfo.primaryUrl}
                fallbackSvg={networkInfo.qrSvg}
                label="App Invite QR Code"
              />
              <div className="wifi-url-pill" style={{ width: '100%' }}>
                {networkInfo.primaryUrl}
              </div>
              <button
                type="button"
                className="btn btn-whatsapp btn-sm"
                style={{ width: '100%' }}
                onClick={() =>
                  openWhatsAppShare(
                    `🃏 Come play 28 (ഇരുപത്തിയെട്ട്) on Cheettukali!\nWorks on Wi-Fi or 4G/5G — install as an app on your phone:\n${networkInfo.primaryUrl}`
                  )
                }
              >
                Share Cheettukali on WhatsApp
              </button>
              <div className="muted" style={{ fontSize: '0.78rem' }}>
                Play live over Wi-Fi or 4G/5G anywhere—or play Solo &amp; Pass-and-Play completely offline!
              </div>
            </section>
          )}

          <section className="panel stack">
            <h2 className="panel-title">
              <span>Offline Modes</span>
              <span className="badge">Works Without Wi-Fi</span>
            </h2>
            <p className="muted" style={{ margin: 0 }}>
              Practice {selectedMeta.shortName} with smart AI bots or pass one phone around with privacy shields.
            </p>
            <div className="row-inline" style={{ flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1 }}
                onClick={() => onStartSolo(selectedGameId)}
              >
                Solo {selectedMeta.shortName} vs AI
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1 }}
                onClick={() => {
                  const next = [...passNames];
                  next[0] = playerName || 'Cousin 1';
                  setPassNames(next);
                  setShowPassSetup((v) => !v);
                }}
              >
                Pass &amp; Play (1 Device)
              </button>
            </div>

            {showPassSetup && (
              <div className="stack" style={{ marginTop: 6, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                <div className="muted" style={{ fontSize: '0.78rem' }}>
                  {selectedMeta.teamBased
                    ? 'Alternating seats are partners (Team A vs Team B)'
                    : 'Free-for-all Kazhutha (Donkey) — avoid being last!'}
                </div>
                {Array.from({ length: passSeatCount }, (_, idx) => (
                  <input
                    key={idx}
                    className="text-input"
                    style={{ padding: '8px 12px', fontSize: '0.88rem' }}
                    placeholder={`Cousin ${idx + 1}`}
                    value={passNames[idx] ?? `Cousin ${idx + 1}`}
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
                  Start Pass &amp; Play {selectedMeta.shortName}
                </button>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Extensible Game Library */}
      <section className="panel">
        <h2 className="panel-title">
          <span>Card Game Library</span>
          <span className="muted" style={{ fontSize: '0.78rem' }}>
            Modular engine — more games plug right into this table
          </span>
        </h2>

        <div className="game-catalog-grid">
          {GAME_CATALOG.map((game) => (
            <button
              key={game.id}
              type="button"
              disabled={!game.playable}
              className={`game-card ${selectedGameId === game.id ? 'selected' : ''} ${
                !game.playable ? 'locked' : ''
              }`}
              onClick={() => game.playable && setSelectedGameId(game.id)}
            >
              <div className="game-card-top">
                <strong style={{ fontSize: '1rem' }}>{game.name}</strong>
                <span className={`badge ${game.playable ? 'live' : ''}`}>
                  {game.badge ?? (game.playable ? 'Playable' : 'Planned')}
                </span>
              </div>
              <span className="muted" style={{ fontSize: '0.8rem' }}>
                {game.tagline}
              </span>
              <span className="muted" style={{ fontSize: '0.74rem', marginTop: 'auto' }}>
                {game.exactPlayers
                  ? `${game.exactPlayers} Players`
                  : `${game.minPlayers}–${game.maxPlayers} Players`}
                {game.teamBased ? ' • Partnerships' : ' • Free-for-all'}
              </span>
            </button>
          ))}
        </div>
      </section>
      <footer className="site-legal-footer">
        <span>Cheettukali (ചീട്ടുകളി) • Free &amp; Open-Source Card Room</span>
        <div className="site-legal-links">
          <a href="/about.html">About &amp; 28 Guide</a>
          <span>•</span>
          <a href="/privacy.html">Privacy</a>
          <span>•</span>
          <a href={COMMUNITY_LINKS.github} target="_blank" rel="noopener noreferrer">
            GitHub (MIT)
          </a>
          {COMMUNITY_LINKS.patreon && (
            <>
              <span>•</span>
              <a href={COMMUNITY_LINKS.patreon} target="_blank" rel="noopener noreferrer">
                ☕ Support on Patreon
              </a>
            </>
          )}
        </div>
      </footer>
    </div>
  );
};
