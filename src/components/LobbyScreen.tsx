import React from 'react';
import { RoomSeatSlot, RoomSnapshot } from '../../shared/protocol.js';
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
                Team A: South + North
                <br />
                Team B: East + West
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
                className="btn btn-secondary btn-sm"
                style={{ width: '100%' }}
                onClick={() => onCopyLink(joinUrl)}
              >
                Copy Join Link
              </button>
            </>
          )}

          <p className="muted" style={{ fontSize: '0.78rem', margin: 0 }}>
            Every player scans the QR code on their own phone on the same Wi-Fi. Cards stay strictly private to each device!
          </p>
        </section>
      </div>
    </div>
  );
};
