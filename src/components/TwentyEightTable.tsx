import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card, SUIT_COLOR, SUIT_LABEL, SUIT_SYMBOL } from '../../shared/cards.js';
import {
  MAX_BID,
  PublicSeatInfo,
  TwentyEightAction,
  TwentyEightPlayerView,
  getTeamForSeat,
} from '../../shared/games/twentyEight.js';
import { useWakeLock } from '../hooks/useWakeLock.js';
import { EmoteEvent } from '../hooks/useWifiClient.js';
import { soundEngine } from '../utils/sound.js';
import { PlayingCard } from './PlayingCard.js';
import { QrCodeBox } from './QrCodeBox.js';

interface TwentyEightTableProps {
  view: TwentyEightPlayerView;
  roomCode?: string;
  joinUrl?: string;
  isHost?: boolean;
  emotesBySeat?: Record<number, EmoteEvent>;
  onAction: (action: TwentyEightAction) => void;
  onSendEmote?: (emote: string) => void;
  onReturnToLobby?: () => void;
  onLeave: () => void;
  onShowRules: () => void;
}

type RelativePos = 'bottom' | 'right' | 'top' | 'left';

const REL_POS_MAP: RelativePos[] = ['bottom', 'right', 'top', 'left'];
const QUICK_EMOTES = ['☕', '🔥', '👏', '😂', '😮', '💪'];
const CONFETTI_PIECES = Array.from({ length: 22 }, (_, i) => i);

export const TwentyEightTable: React.FC<TwentyEightTableProps> = ({
  view,
  roomCode,
  joinUrl,
  isHost = false,
  emotesBySeat = {},
  onAction,
  onSendEmote,
  onReturnToLobby,
  onLeave,
  onShowRules,
}) => {
  const [bidValue, setBidValue] = useState<number>(view.minAllowedBid);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const [showTableMenu, setShowTableMenu] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [sweepingTo, setSweepingTo] = useState<RelativePos | null>(null);
  const [trumpAnnouncement, setTrumpAnnouncement] = useState<{
    revealerName: string;
    suit: Card['suit'];
    cardLabel: string;
  } | null>(null);

  // Keep phone screen awake during live gameplay
  useWakeLock(view.phase !== 'match_over');

  const getRelPos = (seat: number): RelativePos => {
    const offset = (seat - view.viewerSeat + 4) % 4;
    return REL_POS_MAP[offset];
  };

  const myTeam = getTeamForSeat(view.viewerSeat);
  const oppTeam = (1 - myTeam) as 0 | 1;
  const isMyTurn = view.currentSeat === view.viewerSeat && !view.pendingTrickResolution;
  const legalSet = useMemo(() => new Set(view.legalCardIds), [view.legalCardIds]);

  // Keep bid stepper synced with minAllowedBid
  useEffect(() => {
    setBidValue((prev) => Math.max(view.minAllowedBid, Math.min(MAX_BID, prev)));
  }, [view.minAllowedBid, view.roundNumber]);

  // Clear card selection whenever turn/phase/hand changes or selected card becomes illegal
  useEffect(() => {
    if (!isMyTurn || (view.phase !== 'playing' && view.phase !== 'select_trump')) {
      setSelectedCardId(null);
      return;
    }
    if (selectedCardId && !legalSet.has(selectedCardId)) {
      setSelectedCardId(null);
    }
  }, [isMyTurn, view.phase, selectedCardId, legalSet]);

  // Sound & dramatic visual cues derived from state transitions
  const prevTrickLenRef = useRef(view.currentTrick.length);
  const prevMyTurnRef = useRef(false);
  const prevTrumpRevealedRef = useRef(view.trumpRevealed);
  const prevHandCountRef = useRef(view.myHand.length);
  const prevPhaseRef = useRef(view.phase);

  useEffect(() => {
    // Card played sound
    if (view.currentTrick.length > prevTrickLenRef.current) {
      soundEngine.playCardSnap();
    }
    prevTrickLenRef.current = view.currentTrick.length;
  }, [view.currentTrick.length]);

  useEffect(() => {
    // Deal / second-deal flutter sound
    if (view.myHand.length > prevHandCountRef.current && view.myHand.length >= 4) {
      soundEngine.playDealFlutter();
    }
    prevHandCountRef.current = view.myHand.length;
  }, [view.myHand.length, view.roundNumber]);

  useEffect(() => {
    // Warm chime when it becomes your turn
    const activeActionTurn =
      isMyTurn && (view.phase === 'bidding' || view.phase === 'select_trump' || view.phase === 'playing');
    if (activeActionTurn && !prevMyTurnRef.current) {
      soundEngine.playYourTurnChime();
    }
    prevMyTurnRef.current = activeActionTurn;
  }, [isMyTurn, view.phase]);

  useEffect(() => {
    // Dramatic Trump Reveal banner + chord
    if (view.trumpRevealed && !prevTrumpRevealedRef.current && view.trumpSuit && view.revealedTrumpCard) {
      soundEngine.playTrumpReveal();
      const revealerName =
        view.trumpRevealedBy !== null ? view.seats[view.trumpRevealedBy]?.name ?? 'Player' : 'Bidder';
      setTrumpAnnouncement({
        revealerName,
        suit: view.trumpSuit,
        cardLabel: `${view.revealedTrumpCard.rank}${SUIT_SYMBOL[view.trumpSuit]}`,
      });
      const timer = window.setTimeout(() => setTrumpAnnouncement(null), 2600);
      prevTrumpRevealedRef.current = true;
      return () => window.clearTimeout(timer);
    }
    prevTrumpRevealedRef.current = view.trumpRevealed;
  }, [view.trumpRevealed, view.trumpSuit, view.revealedTrumpCard, view.trumpRevealedBy, view.seats]);

  useEffect(() => {
    // Trick sweep animation & chime right before trick clears
    if (!view.pendingTrickResolution) {
      setSweepingTo(null);
      return;
    }
    const winnerSeat = view.pendingTrickResolution.winnerSeat;
    if (getTeamForSeat(winnerSeat) === myTeam) {
      soundEngine.playTrickWin();
    }
    const targetRel = getRelPos(winnerSeat);
    const timer = window.setTimeout(() => {
      setSweepingTo(targetRel);
    }, 920);
    return () => window.clearTimeout(timer);
  }, [view.pendingTrickResolution, myTeam]);

  useEffect(() => {
    if (view.phase === 'match_over' && prevPhaseRef.current !== 'match_over') {
      if (view.winnerTeam === myTeam) {
        soundEngine.playMatchWin();
      }
    }
    prevPhaseRef.current = view.phase;
  }, [view.phase, view.winnerTeam, myTeam]);

  const seatAtRel = (rel: RelativePos): PublicSeatInfo => {
    const offset = REL_POS_MAP.indexOf(rel);
    const absSeat = (view.viewerSeat + offset) % 4;
    return view.seats[absSeat];
  };

  const handleToggleSound = () => {
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
  };

  const confirmCardPlay = (card: Card) => {
    setSelectedCardId(null);
    if (view.phase === 'select_trump') {
      onAction({ type: 'select_trump', cardId: card.id });
    } else if (view.phase === 'playing') {
      onAction({ type: 'play_card', cardId: card.id });
    }
  };

  const handleCardTap = (card: Card) => {
    if (selectedCardId === card.id) {
      confirmCardPlay(card);
    } else {
      soundEngine.playCardSelect();
      setSelectedCardId(card.id);
    }
  };

  const selectedCard = selectedCardId
    ? view.myHand.find((c) => c.id === selectedCardId) ?? null
    : null;

  const quickBidOptions = useMemo(() => {
    if (!view.canBid) return [];
    const min = view.minAllowedBid;
    const candidates = [min, min + 1, min + 2, 20, 24].filter(
      (n, idx, arr) => n >= min && n <= MAX_BID && arr.indexOf(n) === idx
    );
    return candidates.slice(0, 4);
  }, [view.canBid, view.minAllowedBid]);

  const renderOpponentSeat = (rel: 'top' | 'left' | 'right') => {
    const info = seatAtRel(rel);
    const isActive =
      view.currentSeat === info.seat &&
      !view.pendingTrickResolution &&
      view.phase !== 'round_over' &&
      view.phase !== 'match_over';
    const isDealer = view.dealerSeat === info.seat;
    const isBidder = view.bidderSeat === info.seat;
    const emote = emotesBySeat[info.seat];

    return (
      <div className={`table-seat rel-${rel}`}>
        <div className={`seat-badge team-${info.team} ${isActive ? 'active-turn' : ''}`}>
          {emote && <div className="emote-bubble">{emote.emote}</div>}

          {view.phase === 'bidding' && info.lastBid !== null && (
            <div className={`bid-bubble ${info.lastBid === 'pass' ? 'pass' : ''}`}>
              {info.lastBid === 'pass' ? 'PASS' : `BID ${info.lastBid}`}
            </div>
          )}

          <div className="seat-name" title={info.name}>
            {info.name}
          </div>
          <div className="seat-meta-row">
            {isDealer && <span className="dealer-chip" title="Dealer">D</span>}
            {isBidder && view.highestBid && (
              <span style={{ color: 'var(--kasavu-gold-bright)', fontWeight: 800 }}>
                Bid {view.highestBid}
              </span>
            )}
            <span>{info.seat === (view.viewerSeat + 2) % 4 ? 'Partner' : 'Opp'}</span>
            {!info.connected && !info.isBot && <span style={{ color: '#fca5a5' }}>• Offline</span>}
          </div>
        </div>

        <div className="mini-card-fan" aria-label={`${info.cardCount} cards`}>
          {Array.from({ length: Math.min(info.cardCount, 8) }).map((_, i) => (
            <div key={i} className="mini-card-back" />
          ))}
          {info.hasHiddenTrump && (
            <span
              title="Holds face-down trump card"
              style={{ marginLeft: 4, fontSize: '0.72rem', color: 'var(--kasavu-gold)' }}
            >
              🔒
            </span>
          )}
        </div>
      </div>
    );
  };

  const mySeatInfo = view.seats[view.viewerSeat];
  const myEmote = emotesBySeat[view.viewerSeat];
  const winningPlaySeat = view.pendingTrickResolution?.winnerSeat ?? null;
  const ledSuit = view.currentTrick.length > 0 ? view.currentTrick[0].card.suit : null;

  // Bid progress bar calculation
  const biddingTeam = view.bidderSeat !== null ? getTeamForSeat(view.bidderSeat) : null;
  const biddingTeamPts = biddingTeam !== null ? view.teamCardPoints[biddingTeam] : 0;
  const bidProgressPct =
    view.highestBid && biddingTeam !== null
      ? Math.min(100, Math.round((biddingTeamPts / view.highestBid) * 100))
      : 0;

  return (
    <div className="table-screen">
      {/* Compact 1-Row Mobile-Friendly Top Bar */}
      <header className="table-topbar">
        <div className="score-strip">
          <span className={`team-pill team-${myTeam}`}>
            Us {view.matchScores[myTeam]}
            <span className="score-sep">–</span>
            {view.matchScores[oppTeam]} Them
            <span className="score-target">/{view.targetScore}</span>
          </span>

          <span className="contract-pill">
            R{view.roundNumber}
            {view.highestBid !== null ? ` • ${view.highestBid}` : ' • Bid'}
            {view.trumpRevealed && view.trumpSuit
              ? ` ${SUIT_SYMBOL[view.trumpSuit]}`
              : view.phase === 'playing'
                ? ' 🔒'
                : ''}
            {view.phase === 'playing' ? ` • T${view.trickNumber}/8` : ''}
          </span>
        </div>

        <div className="header-actions" style={{ gap: 6 }}>
          {view.lastCompletedTrick && (
            <button
              type="button"
              className="btn btn-secondary btn-sm hide-xs"
              onClick={() => setShowLastTrick(true)}
            >
              Last
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm icon-btn"
            onClick={handleToggleSound}
            title={muted ? 'Unmute card sounds' : 'Mute card sounds'}
            aria-label={muted ? 'Unmute card sounds' : 'Mute card sounds'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowTableMenu(true)}
            aria-label="Table menu"
          >
            ⋯ Menu
          </button>
        </div>
      </header>

      {/* Main Felt Arena */}
      <main className="felt-arena">
        {renderOpponentSeat('top')}
        {renderOpponentSeat('left')}
        {renderOpponentSeat('right')}

        <div className="center-felt">
          {/* Dramatic Trump Reveal Announcement Toast */}
          {trumpAnnouncement && (
            <div className="trump-reveal-banner" role="alert">
              <div className="trump-reveal-kicker">തുറുപ്പ് REVEALED!</div>
              <div className="trump-reveal-main">
                <span className={SUIT_COLOR[trumpAnnouncement.suit] === 'red' ? 'suit-red-text' : ''}>
                  {SUIT_SYMBOL[trumpAnnouncement.suit]}
                </span>{' '}
                {SUIT_LABEL[trumpAnnouncement.suit]} ({trumpAnnouncement.cardLabel})
              </div>
              <div className="trump-reveal-sub">Opened by {trumpAnnouncement.revealerName}</div>
            </div>
          )}

          {/* Trump Slot */}
          {(view.phase === 'playing' || view.phase === 'round_over') && (
            <div className="trump-dock">
              <span className="trump-dock-label">
                {view.trumpRevealed && view.trumpSuit
                  ? `തുറുപ്പ് ${SUIT_SYMBOL[view.trumpSuit]}`
                  : 'തുറുപ്പ് • Hidden'}
              </span>
              {view.trumpRevealed && view.revealedTrumpCard ? (
                <PlayingCard
                  card={view.revealedTrumpCard}
                  size="xs"
                  showPoints={false}
                  isTrump
                  flipReveal
                />
              ) : (
                <PlayingCard
                  faceDown
                  size="xs"
                  title="Trump card is face-down until a void player reveals it"
                />
              )}
            </div>
          )}

          {/* Live Bid Meter + Round Points */}
          {view.phase === 'playing' && view.highestBid !== null && biddingTeam !== null && (
            <div className="round-pts-dock">
              <div className="round-pts-row">
                <span>
                  Us <strong style={{ color: '#fff' }}>{view.teamCardPoints[myTeam]}</strong> –{' '}
                  <strong>{view.teamCardPoints[oppTeam]}</strong> Them
                </span>
              </div>
              <div className="bid-meter-track" title={`Contract progress: ${biddingTeamPts}/${view.highestBid}`}>
                <div
                  className={`bid-meter-fill ${biddingTeamPts >= view.highestBid ? 'made' : ''}`}
                  style={{ width: `${bidProgressPct}%` }}
                />
              </div>
              <div className="bid-meter-label">
                {biddingTeam === myTeam ? 'Our' : 'Their'} bid: {biddingTeamPts}/{view.highestBid}
              </div>
            </div>
          )}

          {/* 4-Card Trick Diamond */}
          <div className={`trick-diamond ${sweepingTo ? `sweep-to-${sweepingTo}` : ''}`}>
            {ledSuit && !view.pendingTrickResolution && (
              <div className="led-suit-pill" title={`Led suit: ${SUIT_LABEL[ledSuit]}`}>
                Led{' '}
                <span className={SUIT_COLOR[ledSuit] === 'red' ? 'suit-red-text' : ''}>
                  {SUIT_SYMBOL[ledSuit]}
                </span>
              </div>
            )}

            {view.pendingTrickResolution && (
              <div className="trick-pts-pop">
                +{view.pendingTrickResolution.points} pt
                {view.pendingTrickResolution.points === 1 ? '' : 's'}
              </div>
            )}

            {view.currentTrick.map((play) => {
              const rel = getRelPos(play.seat);
              return (
                <div
                  key={`${play.seat}-${play.card.id}`}
                  className={`trick-slot rel-${rel} fly-from-${rel}`}
                >
                  <PlayingCard
                    card={play.card}
                    size="sm"
                    isTrump={play.playedAsTrump}
                    isWinner={winningPlaySeat === play.seat}
                    showPoints
                  />
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {/* Contextual Action Bar */}
      <section className="action-strip">
        <div className={`status-banner ${isMyTurn ? 'my-turn' : ''}`}>
          {view.statusMessage}
        </div>

        {/* Confirm Play / Hide Trump Bar (prevents accidental mobile mis-taps!) */}
        {selectedCard && isMyTurn && (view.phase === 'playing' || view.phase === 'select_trump') && (
          <div className="confirm-play-bar">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => confirmCardPlay(selectedCard)}
            >
              {view.phase === 'select_trump'
                ? `Hide ${selectedCard.rank}${SUIT_SYMBOL[selectedCard.suit]} as തുറുപ്പ്`
                : `Play ${selectedCard.rank}${SUIT_SYMBOL[selectedCard.suit]}`}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSelectedCardId(null)}
            >
              Cancel
            </button>
          </div>
        )}

        {/* Bidding Controls with Quick-Bid Chips */}
        {view.phase === 'bidding' && isMyTurn && (
          <div className="bidding-controls">
            {view.canBid && (
              <>
                <div className="bid-stepper">
                  <button
                    type="button"
                    aria-label="Decrease bid"
                    disabled={bidValue <= view.minAllowedBid}
                    onClick={() => setBidValue((v) => Math.max(view.minAllowedBid, v - 1))}
                  >
                    −
                  </button>
                  <span className="bid-stepper-val">{bidValue}</span>
                  <button
                    type="button"
                    aria-label="Increase bid"
                    disabled={bidValue >= MAX_BID}
                    onClick={() => setBidValue((v) => Math.min(MAX_BID, v + 1))}
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onAction({ type: 'bid', amount: bidValue })}
                >
                  Bid {bidValue}
                </button>
              </>
            )}

            {view.canPass && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onAction({ type: 'pass' })}
              >
                Pass
              </button>
            )}

            {quickBidOptions.length > 1 && (
              <div className="quick-bid-row">
                {quickBidOptions.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    className={`quick-bid-chip ${bidValue === amt ? 'active' : ''}`}
                    onClick={() => setBidValue(amt)}
                  >
                    {amt}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Select Trump Prompt */}
        {view.phase === 'select_trump' && isMyTurn && !selectedCard && (
          <div className="muted" style={{ color: '#fef08a', fontWeight: 700, fontSize: '0.84rem' }}>
            Tap a card to preview, then confirm to place it face-down as തുറുപ്പ്!
          </div>
        )}

        {/* Reveal Trump Prompt when void */}
        {view.phase === 'playing' && view.canRevealTrump && !selectedCard && (
          <div className="row-inline" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              className="btn reveal-trump-btn"
              onClick={() => onAction({ type: 'reveal_trump' })}
            >
              Reveal തുറുപ്പ് (Trump)
            </button>
            <span className="muted" style={{ fontSize: '0.76rem' }}>
              or pick a card to discard silently
            </span>
          </div>
        )}

        {view.phase === 'playing' && view.mustPlayTrump && view.trumpSuit && !selectedCard && (
          <div style={{ color: '#fde68a', fontWeight: 700, fontSize: '0.84rem' }}>
            തുറുപ്പ് is {SUIT_LABEL[view.trumpSuit]} {SUIT_SYMBOL[view.trumpSuit]} — play a trump card if you have one!
          </div>
        )}
      </section>

      {/* Player Hand Dock with Curved Fan Arc */}
      <footer className="hand-dock">
        <div className="hand-header-row">
          <div className="row-inline" style={{ gap: 6, flexWrap: 'wrap' }}>
            <strong style={{ color: 'var(--kasavu-cream)' }}>{mySeatInfo.name}</strong>
            {view.dealerSeat === view.viewerSeat && <span className="dealer-chip">D</span>}
            {myEmote && <span>{myEmote.emote}</span>}
            {view.myHiddenTrumpCard && !view.trumpRevealed && (
              <span
                className="badge"
                style={{
                  background: 'rgba(232, 190, 87, 0.16)',
                  color: SUIT_COLOR[view.myHiddenTrumpCard.suit] === 'red' ? '#fda4af' : '#fef08a',
                  border: '1px solid rgba(232, 190, 87, 0.45)',
                }}
              >
                Hidden: {view.myHiddenTrumpCard.rank}
                {SUIT_SYMBOL[view.myHiddenTrumpCard.suit]}
              </span>
            )}
          </div>

          {onSendEmote && (
            <div className="emote-bar" aria-label="Quick reactions">
              {QUICK_EMOTES.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="emote-btn"
                  onClick={() => onSendEmote(emoji)}
                  title={`Send ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="hand-fan">
          {view.myHand.map((card, index) => {
            const count = view.myHand.length;
            const center = (count - 1) / 2;
            const offset = index - center;
            const angle = Math.max(-10, Math.min(10, offset * 2.4));
            const archY = Math.round(Math.abs(offset) * Math.abs(offset) * 1.15);

            const isLegal = legalSet.has(card.id);
            const canTap =
              isMyTurn &&
              (view.phase === 'select_trump' || view.phase === 'playing') &&
              isLegal;
            const isSelected = selectedCardId === card.id;
            const dimmed = isMyTurn && view.phase === 'playing' && !isLegal;

            return (
              <div
                key={card.id}
                className={`hand-card-wrap deal-card-in ${isSelected ? 'is-selected' : ''}`}
                style={
                  {
                    '--fan-angle': `${angle}deg`,
                    '--fan-y': `${archY}px`,
                    '--deal-delay': `${index * 36}ms`,
                  } as React.CSSProperties
                }
              >
                <PlayingCard
                  card={card}
                  playable={canTap}
                  selected={isSelected}
                  disabled={dimmed}
                  isTrump={Boolean(view.trumpSuit && card.suit === view.trumpSuit)}
                  onClick={() => handleCardTap(card)}
                />
              </div>
            );
          })}
        </div>
      </footer>

      {/* Table Menu Drawer Modal */}
      {showTableMenu && (
        <div className="modal-backdrop" onClick={() => setShowTableMenu(false)}>
          <div className="modal-card stack" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 380 }}>
            <div className="modal-header" style={{ marginBottom: 4 }}>
              <h2>Table Menu</h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowTableMenu(false)}
              >
                Close
              </button>
            </div>

            {roomCode && (
              <div className="stack" style={{ alignItems: 'center', textAlign: 'center', padding: '6px 0' }}>
                <div className="row-inline" style={{ justifyContent: 'center' }}>
                  <span className="muted">Room Code:</span>
                  <span className="room-code-badge">{roomCode}</span>
                </div>
                {joinUrl && (
                  <QrCodeBox value={joinUrl} label="Table Join QR" />
                )}
              </div>
            )}

            <div className="stack" style={{ gap: 8 }}>
              {view.lastCompletedTrick && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setShowTableMenu(false);
                    setShowLastTrick(true);
                  }}
                >
                  View Last Completed Trick
                </button>
              )}

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setShowTableMenu(false);
                  onShowRules();
                }}
              >
                ? How to Play 28 (Rules &amp; Points)
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleToggleSound}
              >
                {muted ? '🔇 Sounds Off — Tap to Unmute' : '🔊 Sounds On — Tap to Mute'}
              </button>

              {isHost && onReturnToLobby && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setShowTableMenu(false);
                    onReturnToLobby();
                  }}
                >
                  Return Everyone to Lobby
                </button>
              )}

              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  setShowTableMenu(false);
                  onLeave();
                }}
              >
                Leave Table
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Last Completed Trick Modal */}
      {showLastTrick && view.lastCompletedTrick && (
        <div className="modal-backdrop" onClick={() => setShowLastTrick(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>
                Trick #{view.lastCompletedTrick.trickNumber} (+{view.lastCompletedTrick.points} pts)
              </h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowLastTrick(false)}
              >
                Close
              </button>
            </div>
            <div className="muted" style={{ marginBottom: 12 }}>
              Won by <strong>{view.seats[view.lastCompletedTrick.winnerSeat].name}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-around', gap: 8, flexWrap: 'wrap' }}>
              {view.lastCompletedTrick.plays.map((p) => (
                <div key={p.card.id} className="stack" style={{ alignItems: 'center', gap: 6 }}>
                  <PlayingCard
                    card={p.card}
                    size="sm"
                    isTrump={p.playedAsTrump}
                    isWinner={p.seat === view.lastCompletedTrick?.winnerSeat}
                  />
                  <span style={{ fontSize: '0.76rem', fontWeight: 700 }}>
                    {view.seats[p.seat].name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Round Over / Match Over Overlay */}
      {(view.phase === 'round_over' || view.phase === 'match_over') && view.lastRoundSummary && (
        <div className="modal-backdrop">
          {view.phase === 'match_over' && view.winnerTeam === myTeam && (
            <div className="confetti-layer" aria-hidden="true">
              {CONFETTI_PIECES.map((idx) => (
                <span
                  key={idx}
                  className="confetti-petal"
                  style={
                    {
                      '--x': `${(idx * 37) % 100}%`,
                      '--delay': `${(idx % 7) * 0.22}s`,
                      '--dur': `${2.4 + (idx % 4) * 0.45}s`,
                      '--hue': idx % 3 === 0 ? '#f8da82' : idx % 3 === 1 ? '#fb923c' : '#38d9c0',
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          <div className="modal-card" style={{ textAlign: 'center', position: 'relative', zIndex: 2 }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--kasavu-gold)', letterSpacing: '0.08em' }}>
              {view.phase === 'match_over' ? 'MATCH COMPLETE' : `ROUND ${view.lastRoundSummary.roundNumber} COMPLETE`}
            </div>

            <h2 style={{ margin: '8px 0 6px', fontSize: '1.4rem' }}>
              {view.phase === 'match_over'
                ? view.winnerTeam === myTeam
                  ? 'Poli! Your Team Won the Match! 🏆'
                  : 'Cousins Took This Match!'
                : view.lastRoundSummary.bidMade
                  ? `Bid of ${view.lastRoundSummary.bid} Made!`
                  : `Bid of ${view.lastRoundSummary.bid} Set!`}
            </h2>

            <p className="muted" style={{ margin: 0 }}>
              Bidder: <strong>{view.seats[view.lastRoundSummary.bidderSeat].name}</strong> • തുറുപ്പ്:{' '}
              <strong>
                {view.lastRoundSummary.trumpCard.rank}
                {SUIT_SYMBOL[view.lastRoundSummary.trumpSuit]} ({SUIT_LABEL[view.lastRoundSummary.trumpSuit]})
              </strong>{' '}
              • Stake: <strong>+{view.lastRoundSummary.stake}</strong>
            </p>

            <div className="summary-stat-grid">
              <div className="summary-stat">
                <div style={{ fontSize: '0.76rem', color: myTeam === 0 ? 'var(--team-a)' : 'var(--team-b)', fontWeight: 700 }}>
                  Our Team Card Pts
                </div>
                <div className="summary-stat-val">{view.lastRoundSummary.teamCardPoints[myTeam]}</div>
                <div className="muted" style={{ fontSize: '0.74rem' }}>
                  Match: {view.matchScores[myTeam]} / {view.targetScore}
                </div>
              </div>

              <div className="summary-stat">
                <div style={{ fontSize: '0.76rem', color: oppTeam === 0 ? 'var(--team-a)' : 'var(--team-b)', fontWeight: 700 }}>
                  Opponents Card Pts
                </div>
                <div className="summary-stat-val">{view.lastRoundSummary.teamCardPoints[oppTeam]}</div>
                <div className="muted" style={{ fontSize: '0.74rem' }}>
                  Match: {view.matchScores[oppTeam]} / {view.targetScore}
                </div>
              </div>
            </div>

            <div className="row-inline" style={{ justifyContent: 'center', marginTop: 14, flexWrap: 'wrap' }}>
              {view.phase === 'round_over' ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onAction({ type: 'next_round' })}
                >
                  Deal Round {view.roundNumber + 1}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onAction({ type: 'new_match' })}
                >
                  Play New Match
                </button>
              )}

              {isHost && onReturnToLobby && (
                <button type="button" className="btn btn-secondary" onClick={onReturnToLobby}>
                  Back to Lobby
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
