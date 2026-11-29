import React from 'react';
import { RoomSeatSlot, RoomSnapshot } from '../../shared/protocol.js';
import { buildRoomInviteText, nativeOrCopyShare, openWhatsAppShare } from '../utils/share.js';
import { AdSlot } from './AdSlot.js';
import { QrCodeBox } from './QrCodeBox.js';

interface LobbyScreenProps {
  room: RoomSnapshot;
  playerId: string | null;
  mySeat: number | null;
  joinUrl: string;
  qrSvg: string;
  onClaimSeat: (seat: number) => void;
  onToggleBot: (seat: number) => void;
  onUpdateTargetScore: (score: number) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onShowRules: () => void;
  onCopyLink: (url: string) => void;
}

const SEAT_DIRECTIONS: Record<number, { label: string; posClass: string }> = {
  0: { label: 'South • Team A', posClass: 'seat-pos-south' },
  1: { label: 'East • Team B', posClass: 'seat-pos-east' },
  2: { label: 'North • Team A', posClass: 'seat-pos-north' },
  3: { label: 'West • Team B', posClass: 'seat-pos-west' },
};

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  room,
  playerId,
  mySeat,
  joinUrl,
  qrSvg,
  onClaimSeat,
  onToggleBot,
  onUpdateTargetScore,
  onStartGame,
  onLeaveRoom,
  onShowRules,
  onCopyLink,
}) => {
  const isHost = playerId !== null && room.hostPlayerId === playerId;
  const humanCount = room.seats.filter((s) => s.occupantType === 'human').length;
  const emptyCount = room.seats.filter((s) => s.occupantType === 'empty').length;

  const renderSeatCard = (slot: RoomSeatSlot) => {
    const dir = SEAT_DIRECTIONS[slot.seat];
    const isMe = mySeat === slot.seat;

    return (
      <div
        key={slot.seat}
        className={`seat-card team-${slot.team} ${dir.posClass} ${isMe ? 'is-me' : ''}`}
      >
        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: slot.team === 0 ? 'var(--team-a)' : 'var(--team-b)' }}>
          {dir.label}
        </div>

        <div style={{ fontWeight: 800, fontSize: '0.96rem' }}>
          {slot.occupantType === 'empty' ? 'Open Seat' : slot.name}
          {slot.isHost ? ' ★' : ''}
        </div>

        <div className="muted" style={{ fontSize: '0.72rem' }}>
          {slot.occupantType === 'human'
            ? isMe
              ? 'You'
              : slot.connected
                ? 'Connected on Wi-Fi'
                : 'Reconnecting...'
            : slot.occupantType === 'bot'
              ? 'AI Bot Partner/Opp'
              : 'Tap to sit here'}
        </div>

        <div className="row-inline" style={{ justifyContent: 'center', marginTop: 2, flexWrap: 'wrap' }}>
          {!isMe && slot.occupantType !== 'human' && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onClaimSeat(slot.seat)}
            >
              Sit Here
            </button>
          )}

          {isHost && slot.occupantType !== 'human' && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onToggleBot(slot.seat)}
            >
              {slot.occupantType === 'bot' ? 'Remove Bot' : '+ Add Bot'}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="lobby-container">
      <header className="brand-header">
        <div className="brand-title-wrap">
          <div className="brand-logo">🪔</div>
          <div>
            <h1 className="brand-title">
              Veranda Table <span className="room-code-badge" style={{ marginLeft: 8 }}>{room.roomCode}</span>
            </h1>
            <p className="brand-subtitle">
              Opposite cousins are partners • Tap any open spot on the mat to team up
            </p>
          </div>
        </div>

        <div className="header-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onShowRules}>
            ? Rules
          </button>
          <button type="button" className="btn btn-danger btn-sm" onClick={onLeaveRoom}>
            Leave Table
          </button>
        </div>
      </header>

      <div className="lobby-grid">
        {/* Left: Visual 4-seat partnership table */}
        <section className="panel stack">
          <h2 className="panel-title">
            <span>Table Seating ({humanCount}/4 Humans)</span>
            <span className="badge live">Counter-Clockwise</span>
          </h2>

          <div className="lobby-table-map">
            {room.seats.map(renderSeatCard)}
            <div className="seat-pos-center">
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--kasavu-gold-bright)', fontFamily: 'Georgia, serif' }}>
                28 • ഇരുപത്തിയെട്ട്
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

          <div
            className="row-inline"
            style={{ justifyContent: 'space-between', flexWrap: 'wrap', paddingTop: 6 }}
          >
            <div className="row-inline" style={{ gap: 8 }}>
              <span className="muted">Play to Match Score:</span>
              {[4, 6, 8].map((pts) => (
                <button
                  key={pts}
                  type="button"
                  disabled={!isHost}
                  className={`btn btn-sm ${room.targetScore === pts ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => onUpdateTargetScore(pts)}
                >
                  {pts} pts
                </button>
              ))}
            </div>

            {isHost ? (
              <button type="button" className="btn btn-primary" onClick={onStartGame}>
                {emptyCount > 0
                  ? `Start 28 (+${emptyCount} AI Bot${emptyCount > 1 ? 's' : ''})`
                  : 'Deal Cards & Start 28'}
              </button>
            ) : (
              <span className="status-pill">Waiting for host to deal cards...</span>
            )}
          </div>
        </section>

        {/* Right: Scan QR / Share Link */}
        <section className="panel stack" style={{ alignItems: 'center', textAlign: 'center' }}>
          <h2 className="panel-title" style={{ width: '100%' }}>
            <span>Scan to Join This Room</span>
          </h2>

          <QrCodeBox
            value={joinUrl || `${window.location.origin}/?room=${room.roomCode}`}
            fallbackSvg={qrSvg}
            label="Room QR Code"
          />

          <div>
            <div className="muted" style={{ fontSize: '0.76rem', marginBottom: 4 }}>
              Room Code
            </div>
            <div className="room-code-badge" style={{ fontSize: '1.35rem', padding: '6px 16px' }}>
              {room.roomCode}
            </div>
          </div>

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
                  const hostName = room.seats.find((s) => s.isHost)?.name;
                  openWhatsAppShare(buildRoomInviteText(room.roomCode, joinUrl, hostName));
                }}
              >
                Share Invite on WhatsApp
              </button>
              <div className="row-inline" style={{ width: '100%' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ flex: 1 }}
                  onClick={async () => {
                    const hostName = room.seats.find((s) => s.isHost)?.name;
                    const res = await nativeOrCopyShare(
                      'Join Cheettukali 28 Table',
                      buildRoomInviteText(room.roomCode, joinUrl, hostName),
                      joinUrl
                    );
                    if (res === 'copied') onCopyLink(joinUrl);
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
            Works on Wi-Fi or 4G/5G mobile data! Cousins scan the QR or tap your WhatsApp link—cards stay private to each phone.
          </p>
        </section>
      </div>

      <AdSlot placement="lobby" />
    </div>
  );
};
