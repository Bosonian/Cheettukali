import { PartyControls } from './PartyControls.js';
import type {PartyAction} from '../../shared/party.js';
import { VoiceButton } from './VoiceControls.js';
import { GameSettingsPanel } from './GameSettingsPanel.js';
import React, { useState } from 'react';
import { GAME_CATALOG, getMeta } from '../../shared/games/catalog.js';
import { RoomSeatSlot, RoomSnapshot } from '../../shared/protocol.js';
import { RegionProfile } from '../../shared/regions.js';
import { trackEvent } from '../utils/analytics.js';
import {
  buildRoomInviteText,
  buildSavedTableInviteText,
  nativeOrCopyShare,
  openWhatsAppShare,
} from '../utils/share.js';
import { QrCodeBox } from './QrCodeBox.js';

function qrInvite(link: string) {
  const url = new URL(link);
  url.searchParams.set('via', 'qr');
  return url.href;
}

interface LobbyScreenProps {
  room: RoomSnapshot;
  regionProfile: RegionProfile;
  playerId: string | null;
  mySeat: number | null;
  joinUrl: string;
  qrSvg: string;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onClaimSeat: (seat: number) => void;
  onSwapSeats: (seatA: number, seatB: number) => void;
  onShuffleTeams: () => void;
  onToggleBot: (seat: number) => void;
  onUpdateSettings: (settings: import('../../shared/tableSettings.js').TableChange) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onShowRules: () => void;
  onCopyLink: (url: string) => void;
  savedControls?: React.ReactNode;
  onParty:(action:PartyAction)=>void;
  scanned:string;
  clearScan:()=>void;
}

const FOUR_SEAT_DIRECTIONS: Record<number, { label: string; posClass: string }> = {
  0: { label: 'South • Team A', posClass: 'seat-pos-south' },
  1: { label: 'East • Team B', posClass: 'seat-pos-east' },
  2: { label: 'North • Team A', posClass: 'seat-pos-north' },
  3: { label: 'West • Team B', posClass: 'seat-pos-west' },
};

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  room,
  regionProfile,
  playerId,
  mySeat,
  joinUrl,
  qrSvg,
  isFullscreen = false,
  onToggleFullscreen,
  onClaimSeat,
  onSwapSeats,
  onShuffleTeams,
  onToggleBot,
  onUpdateSettings,
  onStartGame,
  onLeaveRoom,
  onShowRules,
  onCopyLink,
  savedControls, onParty, scanned, clearScan,
}) => {
  const [swapSourceSeat, setSwapSourceSeat] = useState<number | null>(null);
  const meta = getMeta(room.gameId);
  const isHost = playerId !== null && room.hostPlayerId === playerId;
  const humanCount = room.seats.filter((s) => s.occupantType === 'human').length;
  const emptyCount = room.seats.filter((s) => s.occupantType === 'empty').length;
  const isDonkey = room.gameId === 'donkey';
  const isRummy = room.gameId === 'rummy';
  const isFfa = !meta?.teamBased;
  const isFourSeatTeam =
    (room.gameId === 'twenty-eight' || room.gameId === 'twenty-nine') && room.seats.length === 4;

  const localized = regionProfile.gameLabels[room.gameId];
  const gameLabel = localized?.name ?? meta?.name ?? room.gameId;
  const shortLabel = localized?.shortName ?? meta?.shortName ?? room.gameId;
  const savedTable = room.savedTable;
  const inviteText = savedTable
    ? buildSavedTableInviteText(savedTable.name, gameLabel, joinUrl)
    : buildRoomInviteText(room.roomCode, joinUrl, room.seats.find((seat) => seat.isHost)?.name).replace(
        '28 (ഇരുപത്തിയെട്ട്)',
        gameLabel,
      );

  const renderSeatCard = (slot: RoomSeatSlot, posClass = '') => {
    const isMe = mySeat === slot.seat;
    const hostReserved = Boolean(savedTable && !room.hostPlayerId && slot.seat === savedTable.hostSeat);
    const preferredName = savedTable?.seatLabels[slot.seat];
    const teamColor = isFfa
      ? 'var(--kasavu-gold-bright)'
      : slot.team === 0
        ? 'var(--team-a)'
        : 'var(--team-b)';
    const seatHeader = isFourSeatTeam
      ? (FOUR_SEAT_DIRECTIONS[slot.seat]?.label ?? `Seat ${slot.seat + 1}`)
      : isFfa
        ? `Spot ${slot.seat + 1}`
        : `Seat ${slot.seat + 1} • ${slot.team === 0 ? 'Team A' : 'Team B'}`;

    const isSwapSource = swapSourceSeat === slot.seat;

    return (
      <div
        key={slot.seat}
        className={`seat-card ${!isFfa ? `team-${slot.team}` : ''} ${posClass} ${isMe ? 'is-me' : ''} ${
          isSwapSource ? 'is-swap-source' : ''
        }`}
      >
        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: teamColor }}>{seatHeader}</div>

        <div style={{ fontWeight: 800, fontSize: '0.96rem' }}>
          {slot.occupantType === 'empty'
            ? hostReserved
              ? 'Host seat'
              : preferredName || 'Open Seat'
            : slot.name}
          {slot.isHost ? ' ★' : ''}
        </div>

        <div className="muted" style={{ fontSize: '0.72rem' }}>
          {isSwapSource
            ? 'Now tap another seat to swap!'
            : slot.occupantType === 'human'
              ? isMe
                ? 'You'
                : slot.connected
                  ? 'Connected'
                  : 'Reconnecting...'
              : slot.occupantType === 'bot'
                ? 'AI Bot'
                : hostReserved
                  ? 'Reserved for host'
                  : 'Tap to sit here'}
        </div>

        <div className="row-inline" style={{ justifyContent: 'center', marginTop: 2, flexWrap: 'wrap' }}>
          {isHost && swapSourceSeat !== null ? (
            isSwapSource ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSwapSourceSeat(null)}
              >
                Cancel
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  onSwapSeats(swapSourceSeat, slot.seat);
                  setSwapSourceSeat(null);
                }}
              >
                ⇄ Swap Here
              </button>
            )
          ) : (
            <>
              {!isMe && !hostReserved && slot.occupantType !== 'human' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onClaimSeat(slot.seat)}
                >
                  Sit Here
                </button>
              )}

              {isHost && slot.occupantType !== 'empty' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSwapSourceSeat(slot.seat)}
                  title="Swap this seat with another player to change teammates"
                >
                  ⇄ Swap
                </button>
              )}

              {isHost && slot.occupantType !== 'human' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onToggleBot(slot.seat)}
                >
                  {slot.occupantType === 'bot' ? 'Remove Bot' : '+ Bot'}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="lobby-container">
      <header className="brand-header">
        <div className="brand-title-wrap">
          <div className="brand-logo brand-logo-img-wrap">
            <img src="/icons/icon-192.png" alt="Turup" className="brand-logo-img" width={50} height={50} />
          </div>
          <div>
            <h1 className="brand-title">
              {savedTable?.name ?? `${shortLabel} Table`}
              {!savedTable && (
                <span className="room-code-badge" style={{ marginLeft: 8 }}>
                  {room.roomCode}
                </span>
              )}
            </h1>
            <p className="brand-subtitle">
              {meta?.board || room.gameId === 'bluff'
                ? meta?.tagline
                : isRummy
                  ? 'Free 13-Card Indian Rummy (2–6 Players) • Invite friends or add AI bots'
                  : isDonkey
                    ? `Free-for-all ${shortLabel} • Invite 3–6 friends or fill open spots with AI bots`
                    : room.gameId === 'callbreak'
                      ? '4-Player Free-for-All Spades Trump • Invite friends or fill with AI bots'
                      : room.gameId === 'fifty-six'
                        ? '3v3 Alternating Partnerships (Seats 1,3,5 vs 2,4,6) • Tap any open seat'
                        : 'Opposite players are partners • Tap any open spot on the mat to team up'}
            </p>
          </div>
        </div>

        <div className="header-actions">
          {onToggleFullscreen && (
            <button
              type="button"
              className="btn btn-secondary btn-sm icon-btn"
              onClick={onToggleFullscreen}
              title={isFullscreen ? 'Exit Full Screen' : 'Enter Full Screen'}
              aria-label={isFullscreen ? 'Exit Full Screen' : 'Enter Full Screen'}
            >
              {isFullscreen ? '⤡' : '⛶'}
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={onShowRules}>
            ? Rules
          </button>
          <button type="button" className="btn btn-danger btn-sm" onClick={onLeaveRoom}>
            Leave Table
          </button>
        </div>
      </header>

      <VoiceButton lobby />
      <PartyControls key={room.roomCode} room={room} host={isHost} mySeat={mySeat} send={onParty} scanned={scanned} clear={clearScan} />
      <div className="lobby-grid">
        <section className="panel stack">
          <h2 className="panel-title">
            <span>
              {gameLabel} ({humanCount}/{room.seats.length} Humans)
            </span>
            <div className="row-inline" style={{ gap: 6 }}>
              {isHost && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setSwapSourceSeat(null);
                    onShuffleTeams();
                  }}
                  title="Randomly mix teammates around the mat"
                >
                  🔀 {isFfa ? 'Shuffle Seats' : 'Shuffle Teams'}
                </button>
              )}
              {!meta?.board && <span className="badge live">Counter-Clockwise</span>}
            </div>
          </h2>

          {isFourSeatTeam ? (
            <div className="lobby-table-map">
              {room.seats.map((slot) => renderSeatCard(slot, FOUR_SEAT_DIRECTIONS[slot.seat]?.posClass))}
              <div className="seat-pos-center">
                <div
                  style={{
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    color: 'var(--kasavu-gold-bright)',
                    fontFamily: 'Georgia, serif',
                  }}
                >
                  {gameLabel}
                </div>
                <div className="muted" style={{ fontSize: '0.72rem', marginTop: 4 }}>
                  <span style={{ color: 'var(--team-a)' }}>
                    {room.seats[0].occupantType === 'empty' ? 'South' : room.seats[0].name} &amp;{' '}
                    {room.seats[2].occupantType === 'empty' ? 'North' : room.seats[2].name}
                  </span>
                  <br />
                  vs
                  <br />
                  <span style={{ color: 'var(--team-b)' }}>
                    {room.seats[1].occupantType === 'empty' ? 'East' : room.seats[1].name} &amp;{' '}
                    {room.seats[3].occupantType === 'empty' ? 'West' : room.seats[3].name}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="lobby-multi-grid">{room.seats.map((slot) => renderSeatCard(slot))}</div>
          )}

          <div
            className="row-inline"
            style={{ justifyContent: 'space-between', flexWrap: 'wrap', paddingTop: 6 }}
          >
            {isHost && !savedTable && (
              <label>
                Switch game{' '}
                <select
                  className="text-input"
                  value={room.gameId}
                  onChange={(e) => onUpdateSettings({ gameId: e.target.value })}
                >
                  {GAME_CATALOG.map((g) => (
                    <option disabled={g.maxPlayers < humanCount} key={g.id} value={g.id}>
                      {g.shortName}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <GameSettingsPanel
              id={room.gameId}
              options={room}
              change={onUpdateSettings}
              locked={!isHost}
              online
            />
            {!meta?.exactPlayers && meta ? (
              <div className="row-inline" style={{ gap: 6, flexWrap: 'wrap' }}>
                <span className="muted">Table Size:</span>
                {Array.from(
                  { length: meta.maxPlayers - meta.minPlayers + 1 },
                  (_, i) => i + meta.minPlayers,
                ).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    disabled={!isHost || cnt < humanCount}
                    className={`btn btn-sm ${room.seats.length === cnt ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => onUpdateSettings({ seatCount: cnt })}
                  >
                    {cnt}P
                  </button>
                ))}
              </div>
            ) : room.gameId === 'four-in-a-row' ? null : room.gameId === 'callbreak' ? (
              <span className="muted" style={{ fontSize: '0.84rem' }}>
                5-Round Spades Match • 4 Players
              </span>
            ) : (
              <div className="row-inline" style={{ gap: 8 }}>
                <span className="muted">Play to Match Score:</span>
                {[4, 6, 8].map((pts) => (
                  <button
                    key={pts}
                    type="button"
                    disabled={!isHost}
                    className={`btn btn-sm ${room.targetScore === pts ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => onUpdateSettings({ targetScore: pts })}
                  >
                    {pts} pts
                  </button>
                ))}
              </div>
            )}

            {isHost ? (
              <button type="button" className="btn btn-primary" onClick={onStartGame}>
                {emptyCount > 0
                  ? `Start ${shortLabel} (+${emptyCount} AI Bot${emptyCount > 1 ? 's' : ''})`
                  : `${meta?.board ? 'Start' : 'Deal Cards & Start'} ${shortLabel}`}
              </button>
            ) : (
              <span className="status-pill">
                {savedTable && !savedTable.hostPresent
                  ? 'Waiting for the host to join…'
                  : 'Waiting for host to start…'}
              </span>
            )}
          </div>
        </section>

        <section className="panel stack" style={{ alignItems: 'center', textAlign: 'center' }}>
          <h2 className="panel-title" style={{ width: '100%' }}>
            <span>{savedTable ? 'Permanent invite link' : 'Scan to Join This Room'}</span>
          </h2>

          <QrCodeBox
            value={joinUrl ? qrInvite(joinUrl) : `${window.location.origin}/?via=qr&room=${room.roomCode}`}
            fallbackSvg={qrSvg}
            label="Room QR Code"
          />

          {!savedTable && (
            <div>
              <div className="muted" style={{ fontSize: '0.76rem', marginBottom: 4 }}>
                Room Code
              </div>
              <div className="room-code-badge" style={{ fontSize: '1.35rem', padding: '6px 16px' }}>
                {room.roomCode}
              </div>
            </div>
          )}

          {joinUrl && (
            <>
              <div className="wifi-url-pill" style={{ width: '100%' }}>
                {joinUrl}
              </div>
              <button
                type="button"
                className="btn btn-whatsapp"
                style={{ width: '100%' }}
                onClick={() => {
                  trackEvent('invitation_share_clicked', {
                    game_type: room.gameId,
                    invitation_source: 'whatsapp',
                  });
                  openWhatsAppShare(inviteText);
                }}
              >
                {savedTable ? 'Invite on WhatsApp' : 'Share Invite on WhatsApp'}
              </button>
              <div className="row-inline" style={{ width: '100%' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ flex: 1 }}
                  onClick={async () => {
                    trackEvent('invitation_share_clicked', {
                      game_type: room.gameId,
                      invitation_source: 'native',
                    });
                    const res = await nativeOrCopyShare(
                      savedTable?.name ?? `Join Turup ${shortLabel} Table`,
                      inviteText,
                      joinUrl,
                    );
                    if (res !== 'failed')
                      trackEvent('invitation_share_completed', {
                        game_type: room.gameId,
                        invitation_source: res === 'copied' ? 'copy' : 'native',
                      });
                  }}
                >
                  Share Link
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => onCopyLink(joinUrl)}
                >
                  Copy Link
                </button>
              </div>
            </>
          )}

          <p className="muted" style={{ fontSize: '0.78rem', margin: 0 }}>
            Works on Wi-Fi or 4G/5G mobile data! Cousins scan the QR or tap your WhatsApp link—cards stay
            private to each phone.
          </p>
        </section>
      </div>

      {savedControls}
    </div>
  );
};
