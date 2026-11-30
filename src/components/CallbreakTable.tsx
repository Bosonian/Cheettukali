import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card, SUIT_COLOR, SUIT_SYMBOL } from '../../shared/cards.js';
import { CallbreakAction, CallbreakPlayerView } from '../../shared/games/callbreak.js';
import { TABLE_EMOTES } from '../../shared/protocol.js';
import { RegionProfile } from '../../shared/regions.js';
import { showBetweenMatchAd } from '../config/ads.js';
import { useHeroicCutIn } from '../hooks/useHeroicCutIn.js';
import { useWakeLock } from '../hooks/useWakeLock.js';
import { EmoteEvent } from '../hooks/useWifiClient.js';
import { openWhatsAppShare } from '../utils/share.js';
import { soundEngine } from '../utils/sound.js';
import { AdSlot } from './AdSlot.js';
import { HeroicCutIn } from './HeroicCutIn.js';
import { PlayingCard } from './PlayingCard.js';
import { QrCodeBox } from './QrCodeBox.js';

interface CallbreakTableProps {
  view: CallbreakPlayerView;
  regionProfile: RegionProfile;
  roomCode?: string;
  joinUrl?: string;
  isHost?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  emotesBySeat?: Record<number, EmoteEvent>;
  onAction: (action: CallbreakAction) => void;
  onSendEmote?: (emote: string) => void;
  onReturnToLobby?: () => void;
  onLeave: () => void;
  onShowRules: () => void;
}

type RelativePos = 'bottom' | 'right' | 'top' | 'left';
const REL_POS_MAP: RelativePos[] = ['bottom', 'right', 'top', 'left'];
const IDLE_ALERT_SEC_KEY = 'cheettukali_idle_alert_sec';
const IDLE_ALERT_OPTIONS = [0, 10, 15, 25, 40] as const;

function readIdleSec(): number {
  try {
    const raw = localStorage.getItem(IDLE_ALERT_SEC_KEY);
    if (raw !== null) {
      const n = Number(raw);
      if (IDLE_ALERT_OPTIONS.includes(n as (typeof IDLE_ALERT_OPTIONS)[number])) return n;
    }
  } catch {
    // ignore
  }
  return 15;
}

export const CallbreakTable: React.FC<CallbreakTableProps> = ({
  view,
  regionProfile,
  roomCode,
  joinUrl,
  isHost = false,
  isFullscreen = false,
  onToggleFullscreen,
  emotesBySeat = {},
  onAction,
  onSendEmote,
  onReturnToLobby,
  onLeave,
  onShowRules,
}) => {
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [showTableMenu, setShowTableMenu] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [showWhispers, setShowWhispers] = useState(false);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [idleAlertSec, setIdleAlertSec] = useState(() => readIdleSec());
  const [turnFlashSeq, setTurnFlashSeq] = useState(0);
  const [showTurnFlash, setShowTurnFlash] = useState(false);
  const [activityTick, setActivityTick] = useState(0);

  useWakeLock(view.phase !== 'match_over');
  const heroic = useHeroicCutIn(view.roundNumber);

  const getRelPos = (seat: number): RelativePos => REL_POS_MAP[(seat - view.viewerSeat + 4) % 4];
  const isMyTurn = view.currentSeat === view.viewerSeat && !view.pendingTrickResolution;
  const legalSet = useMemo(() => new Set(view.legalCardIds), [view.legalCardIds]);

  useEffect(() => {
    if (!isMyTurn || view.phase !== 'playing') {
      setSelectedCardId(null);
      return;
    }
    if (selectedCardId && !legalSet.has(selectedCardId)) setSelectedCardId(null);
  }, [isMyTurn, view.phase, selectedCardId, legalSet]);

  const prevTrickLenRef = useRef(view.currentTrick.length);
  const prevTurnRef = useRef(false);

  useEffect(() => {
    if (view.currentTrick.length > prevTrickLenRef.current) soundEngine.playCardSnap();
    prevTrickLenRef.current = view.currentTrick.length;
  }, [view.currentTrick.length]);

  const isActionTurn = isMyTurn && (view.phase === 'bidding' || view.phase === 'playing');
  useEffect(() => {
    if (isActionTurn && !prevTurnRef.current) soundEngine.playYourTurnChime();
    prevTurnRef.current = isActionTurn;
  }, [isActionTurn]);

  useEffect(() => {
    if (!showTurnFlash) return;
    const t = window.setTimeout(() => setShowTurnFlash(false), 1350);
    return () => window.clearTimeout(t);
  }, [showTurnFlash, turnFlashSeq]);

  const triggerTurnFlashAlert = () => {
    soundEngine.playTurnNudgeAlert();
    setTurnFlashSeq((s) => s + 1);
    setShowTurnFlash(true);
  };

  useEffect(() => {
    if (!isActionTurn || idleAlertSec <= 0) {
      setShowTurnFlash(false);
      return;
    }
    const id = window.setInterval(triggerTurnFlashAlert, idleAlertSec * 1000);
    return () => window.clearInterval(id);
  }, [isActionTurn, idleAlertSec, view.trickNumber, view.currentTrick.length, activityTick]);

  // Heroic cut-in for bold 5+ trick call in Callbreak
  useEffect(() => {
    if (view.phase === 'bidding') {
      const highCaller = view.seats.find((s) => (s.bid ?? 0) >= 5);
      if (highCaller) {
        heroic.triggerMoment('high_call', {
          style: 'crimson-impact',
          kicker: `BOLD CALL • ${highCaller.bid} TRICKS`,
          headline: 'HUKUM KA IKKA!',
          subline: `${highCaller.name} called ${highCaller.bid} tricks!`,
          emblem: '♠',
        });
      }
    }
  }, [view.phase, view.seats, heroic.triggerMoment]);

  const confirmPlay = (card: Card) => {
    setSelectedCardId(null);
    onAction({ type: 'play_card', cardId: card.id });
  };

  const handleCardTap = (card: Card) => {
    setActivityTick((t) => t + 1);
    setShowTurnFlash(false);
    if (selectedCardId === card.id) confirmPlay(card);
    else {
      soundEngine.playCardSelect();
      setSelectedCardId(card.id);
    }
  };

  const selectedCard = selectedCardId
    ? view.myHand.find((c) => c.id === selectedCardId) ?? null
    : null;
  const mySeat = view.seats[view.viewerSeat];
  const ledSuit = view.currentTrick[0]?.card.suit ?? null;

  const renderSeat = (rel: 'top' | 'left' | 'right') => {
    const offset = REL_POS_MAP.indexOf(rel);
    const info = view.seats[(view.viewerSeat + offset) % 4];
    const active = view.currentSeat === info.seat && !view.pendingTrickResolution && view.phase !== 'round_over' && view.phase !== 'match_over';
    const emote = emotesBySeat[info.seat];

    return (
      <div className={`table-seat rel-${rel}`}>
        <div className={`seat-badge ${active ? 'active-turn' : ''}`}>
          {emote && (
            <div className={`emote-bubble ${emote.emote.length > 3 ? 'whisper-pill' : ''}`}>
              {emote.emote}
            </div>
          )}
          <div className="seat-name">{info.name}</div>
          <div className="seat-meta-row">
            <span>{info.bid !== null ? `${info.tricksWon}/${info.bid}` : 'Calling…'}</span>
            <span>• {info.totalScore}p</span>
          </div>
        </div>
        <div className="mini-card-fan">
          {Array.from({ length: Math.min(info.cardCount, 8) }).map((_, i) => (
            <div key={i} className="mini-card-back" />
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="table-screen atmosphere-lamps">
      <HeroicCutIn moment={heroic.moment} />
      {showTurnFlash && (
        <div key={turnFlashSeq} className="turn-flash-overlay" role="alert" aria-live="assertive">
          <div className="turn-flash-badge">
            <span>♠ Your Turn!</span>
          </div>
        </div>
      )}

      <header className="table-topbar">
        <div className="score-strip">
          <span className="contract-pill">
            ♠ Callbreak • R{view.roundNumber}/{view.totalRounds}
            {view.phase === 'playing' ? ` • T${view.trickNumber}/13` : ''}
          </span>
          <span className="status-pill" style={{ padding: '4px 9px' }}>
            You: {mySeat.tricksWon}/{mySeat.bid ?? '?'} ({mySeat.totalScore}p)
          </span>
          {roomCode && (
            <button type="button" className="room-code-mini-pill" onClick={() => setShowTableMenu(true)}>
              #{roomCode}
            </button>
          )}
        </div>

        <div className="header-actions" style={{ gap: 6 }}>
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
          <button type="button" className="btn btn-secondary btn-sm icon-btn" onClick={() => setMuted(soundEngine.toggleMute())}>
            {muted ? '🔇' : '🔊'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowTableMenu(true)}>
            ⋯ Menu
          </button>
        </div>
      </header>

      <main className="felt-arena callbreak-arena">
        {renderSeat('top')}
        {renderSeat('left')}
        {renderSeat('right')}

        <div className="center-felt">
          <div className="trump-dock">
            <span className="trump-dock-label">{regionProfile.ui.trumpLabel}: ♠ Always</span>
          </div>

          <div className="trick-diamond">
            {ledSuit && !view.pendingTrickResolution && (
              <div className="led-suit-pill">
                Led <span className={SUIT_COLOR[ledSuit] === 'red' ? 'suit-red-text' : ''}>{SUIT_SYMBOL[ledSuit]}</span>
              </div>
            )}
            {view.currentTrick.map((play) => {
              const rel = getRelPos(play.seat);
              return (
                <div key={`${play.seat}-${play.card.id}`} className={`trick-slot rel-${rel} fly-from-${rel}`}>
                  <PlayingCard
                    card={play.card}
                    size="sm"
                    showPoints={false}
                    isTrump={play.card.suit === 'spades'}
                    isWinner={view.pendingTrickResolution?.winnerSeat === play.seat}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </main>

      <section className="action-strip">
        <div className={`status-banner ${isMyTurn ? 'my-turn' : ''}`}>{view.statusMessage}</div>

        {view.phase === 'bidding' && view.canBid && (
          <div className="bidding-controls">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <button
                key={n}
                type="button"
                className="btn btn-primary btn-sm"
                style={{ minWidth: 38 }}
                onClick={() => onAction({ type: 'bid', tricks: n })}
              >
                {n}
              </button>
            ))}
          </div>
        )}

        {selectedCard && isMyTurn && view.phase === 'playing' && (
          <div className="confirm-play-bar">
            <button type="button" className="btn btn-primary" onClick={() => confirmPlay(selectedCard)}>
              Play {selectedCard.rank}
              {SUIT_SYMBOL[selectedCard.suit]}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedCardId(null)}>
              Cancel
            </button>
          </div>
        )}
      </section>

      <footer className={`hand-dock ${isActionTurn ? 'my-turn-glow' : ''}`}>
        {showWhispers && onSendEmote && (
          <div className="whisper-tray">
            {regionProfile.whispers.map((phrase) => (
              <button
                key={phrase}
                type="button"
                className="whisper-tray-btn"
                onClick={() => {
                  onSendEmote(phrase);
                  setShowWhispers(false);
                }}
              >
                {phrase}
              </button>
            ))}
          </div>
        )}

        <div className="hand-header-row">
          <div className="row-inline" style={{ gap: 6 }}>
            <strong style={{ color: 'var(--kasavu-cream)' }}>{mySeat.name}</strong>
            <span className="badge">Tricks: {mySeat.tricksWon}/{mySeat.bid ?? '?'}</span>
          </div>
          {onSendEmote && (
            <div className="emote-bar">
              {TABLE_EMOTES.map((e) => (
                <button key={e} type="button" className="emote-btn" onClick={() => onSendEmote(e)}>
                  {e}
                </button>
              ))}
              <button
                type="button"
                className={`emote-btn whisper-toggle-btn ${showWhispers ? 'active' : ''}`}
                onClick={() => setShowWhispers((v) => !v)}
              >
                💬
              </button>
            </div>
          )}
        </div>

        <div className="hand-fan donkey-hand-fan">
          {view.myHand.map((card, index) => {
            const count = view.myHand.length;
            const offset = index - (count - 1) / 2;
            const angle = Math.max(-9, Math.min(9, offset * (count > 10 ? 1.2 : 2)));
            const archY = Math.round(Math.abs(offset) * Math.abs(offset) * (count > 10 ? 0.35 : 0.8));
            const isLegal = legalSet.has(card.id);
            const isSelected = selectedCardId === card.id;
            return (
              <div
                key={card.id}
                className={`hand-card-wrap ${isSelected ? 'is-selected' : ''}`}
                style={
                  {
                    '--fan-angle': `${angle}deg`,
                    '--fan-y': `${archY}px`,
                    marginLeft: index === 0 ? 0 : count > 10 ? -24 : -16,
                  } as React.CSSProperties
                }
              >
                <PlayingCard
                  card={card}
                  playable={isMyTurn && view.phase === 'playing' && isLegal}
                  selected={isSelected}
                  disabled={isMyTurn && view.phase === 'playing' && !isLegal}
                  isTrump={card.suit === 'spades'}
                  showPoints={false}
                  onClick={() => handleCardTap(card)}
                />
              </div>
            );
          })}
        </div>
      </footer>

      {showTableMenu && (
        <div className="modal-backdrop" onClick={() => setShowTableMenu(false)}>
          <div className="modal-card stack" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 400 }}>
            <div className="modal-header" style={{ marginBottom: 4 }}>
              <h2>Callbreak Menu</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowTableMenu(false)}>Close</button>
            </div>
            <div className="stack" style={{ gap: 6 }}>
              <div className="row-inline" style={{ justifyContent: 'space-between' }}>
                <span className="field-label" style={{ margin: 0 }}>Turn Nudge (3x Flash + Buzz)</span>
                <button type="button" className="btn btn-secondary btn-sm" style={{ padding: '3px 8px', fontSize: '0.72rem' }} onClick={triggerTurnFlashAlert}>Test</button>
              </div>
              <div className="idle-timer-picker">
                {IDLE_ALERT_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    className={`btn btn-sm ${idleAlertSec === sec ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => {
                      setIdleAlertSec(sec);
                      try { localStorage.setItem(IDLE_ALERT_SEC_KEY, String(sec)); } catch { /* ignore */ }
                    }}
                  >
                    {sec === 0 ? 'Off' : `${sec}s`}
                  </button>
                ))}
              </div>
            </div>
            {roomCode && (
              <div className="stack" style={{ alignItems: 'center' }}>
                <span className="room-code-badge">{roomCode}</span>
                {joinUrl && <QrCodeBox value={joinUrl} label="Room QR" />}
              </div>
            )}
            <button type="button" className="btn btn-secondary" onClick={heroic.toggleEnabled}>
              {heroic.enabled ? '⚡ Heroic Cut-Ins: ON' : '⚡ Heroic Cut-Ins: OFF'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => { setShowTableMenu(false); onShowRules(); }}>
              ? How to Play Callbreak
            </button>
            {isHost && onReturnToLobby && (
              <button type="button" className="btn btn-secondary" onClick={() => { setShowTableMenu(false); onReturnToLobby(); }}>
                Return Everyone to Lobby
              </button>
            )}
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                setShowTableMenu(false);
                if (roomCode && view.phase !== 'match_over') setShowLeaveConfirm(true);
                else onLeave();
              }}
            >
              Leave Table
            </button>
          </div>
        </div>
      )}

      {showLeaveConfirm && (
        <div className="modal-backdrop" onClick={() => setShowLeaveConfirm(false)}>
          <div className="modal-card stack" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 380, textAlign: 'center' }}>
            <h2 style={{ margin: 0 }}>Leave Callbreak Mid-Game?</h2>
            <p className="muted" style={{ margin: 0 }}>
              Your seat stays reserved. Rejoin anytime with <span className="room-code-badge">{roomCode}</span>.
            </p>
            <div className="row-inline" style={{ justifyContent: 'center' }}>
              <button type="button" className="btn btn-primary" onClick={() => setShowLeaveConfirm(false)}>Stay</button>
              <button type="button" className="btn btn-danger" onClick={() => { setShowLeaveConfirm(false); onLeave(); }}>Leave</button>
            </div>
          </div>
        </div>
      )}

      {(view.phase === 'round_over' || view.phase === 'match_over') && view.lastRoundSummary && (
        <div className="modal-backdrop">
          <div className="modal-card stack" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--kasavu-gold)' }}>
              {view.phase === 'match_over'
                ? 'CALLBREAK MATCH COMPLETE'
                : `ROUND ${view.lastRoundSummary.roundNumber}/${view.totalRounds} COMPLETE`}
            </div>
            <h2 style={{ margin: '4px 0' }}>
              {view.phase === 'match_over' && view.winnerSeat !== null
                ? `🏆 ${view.seats[view.winnerSeat].name} Wins Callbreak!`
                : `Round ${view.lastRoundSummary.roundNumber} Standings`}
            </h2>
            <table className="rules-table">
              <thead>
                <tr><th>Player</th><th>Call</th><th>Won</th><th>Round</th><th>Total</th></tr>
              </thead>
              <tbody>
                {view.seats.map((s) => (
                  <tr key={s.seat}>
                    <td><strong>{s.name}</strong></td>
                    <td>{view.lastRoundSummary!.bids[s.seat]}</td>
                    <td>{view.lastRoundSummary!.tricksWon[s.seat]}</td>
                    <td>{view.lastRoundSummary!.roundDeltas[s.seat] > 0 ? `+${view.lastRoundSummary!.roundDeltas[s.seat]}` : view.lastRoundSummary!.roundDeltas[s.seat]}</td>
                    <td><strong>{view.lastRoundSummary!.totalsAfter[s.seat]}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="row-inline" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
              {view.phase === 'round_over' ? (
                <button type="button" className="btn btn-primary" onClick={() => onAction({ type: 'next_round' })}>
                  Deal Round {view.roundNumber + 1}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => showBetweenMatchAd(() => onAction({ type: 'new_match' }))}
                  >
                    Play New Match
                  </button>
                  <button
                    type="button"
                    className="btn btn-whatsapp"
                    onClick={() => {
                      const w = view.winnerSeat ?? 0;
                      const url = typeof window !== 'undefined' ? window.location.origin : 'https://turup.app';
                      openWhatsAppShare(
                        `🏆 ${view.seats[w].name} won Callbreak (${view.seats[w].totalScore} pts) on Turup!\n♠ Play free on your phone:\n${url}`
                      );
                    }}
                  >
                    Share on WhatsApp
                  </button>
                </>
              )}
              {isHost && onReturnToLobby && (
                <button type="button" className="btn btn-secondary" onClick={onReturnToLobby}>Lobby</button>
              )}
            </div>
            <AdSlot placement="roundSummary" compact />
          </div>
        </div>
      )}
    </div>
  );
};
