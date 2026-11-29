import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card, SUIT_COLOR, SUIT_LABEL, SUIT_SYMBOL } from '../../shared/cards.js';
import {
  FIFTY_SIX_MAX_BID,
  FiftySixAction,
  FiftySixPlayerView,
} from '../../shared/games/fiftySix.js';
import { PublicSeatInfo, getTeamForSeat } from '../../shared/games/twentyEight.js';
import { TABLE_EMOTES } from '../../shared/protocol.js';
import { RegionProfile } from '../../shared/regions.js';
import { showBetweenMatchAd } from '../config/ads.js';
import { COMMUNITY_LINKS } from '../config/community.js';
import { useHeroicCutIn } from '../hooks/useHeroicCutIn.js';
import { useWakeLock } from '../hooks/useWakeLock.js';
import { EmoteEvent } from '../hooks/useWifiClient.js';
import { buildMatchResultShareText, openWhatsAppShare } from '../utils/share.js';
import { soundEngine } from '../utils/sound.js';
import { AdSlot } from './AdSlot.js';
import { HEROIC_LINES, HeroicCutIn, pickRotatingLine } from './HeroicCutIn.js';
import { PlayingCard } from './PlayingCard.js';
import { QrCodeBox } from './QrCodeBox.js';

interface FiftySixTableProps {
  view: FiftySixPlayerView;
  regionProfile: RegionProfile;
  roomCode?: string;
  joinUrl?: string;
  isHost?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  emotesBySeat?: Record<number, EmoteEvent>;
  onAction: (action: FiftySixAction) => void;
  onSendEmote?: (emote: string) => void;
  onReturnToLobby?: () => void;
  onLeave: () => void;
  onShowRules: () => void;
}

type AtmosphereMode = 'lamps' | 'monsoon' | 'classic';
const CONFETTI_PIECES = Array.from({ length: 22 }, (_, i) => i);
const RAIN_DROPS = Array.from({ length: 18 }, (_, i) => i);
const ATMOSPHERE_KEY = 'cheettukali_atmosphere';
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

function cleanName(name: string): string {
  return name.replace(/\s*\((Bot|Partner)\)\s*$/i, '').trim() || name;
}

function getTeamDisplayName6(seats: PublicSeatInfo[], team: 0 | 1): string {
  const names = seats.filter((s) => s.team === team).map((s) => cleanName(s.name));
  return names.length === 3 ? `${names[0]}, ${names[1]} & ${names[2]}` : team === 0 ? 'Team A' : 'Team B';
}

function isPhraseReaction(text: string): boolean {
  return text.length > 3;
}

export const FiftySixTable: React.FC<FiftySixTableProps> = ({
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
  const [bidValue, setBidValue] = useState(view.minAllowedBid);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [showKanakku, setShowKanakku] = useState(false);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const [showTableMenu, setShowTableMenu] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [showWhispers, setShowWhispers] = useState(false);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [rainAudio, setRainAudio] = useState(() => soundEngine.isRainAudioEnabled());
  const [idleAlertSec, setIdleAlertSec] = useState(() => readIdleSec());
  const [turnFlashSeq, setTurnFlashSeq] = useState(0);
  const [showTurnFlash, setShowTurnFlash] = useState(false);
  const [activityTick, setActivityTick] = useState(0);
  const [atmosphere, setAtmosphere] = useState<AtmosphereMode>(() => {
    try {
      const saved = localStorage.getItem(ATMOSPHERE_KEY);
      if (saved === 'monsoon' || saved === 'lamps' || saved === 'classic') return saved;
    } catch {
      // ignore
    }
    return 'lamps';
  });
  const [trumpAnnouncement, setTrumpAnnouncement] = useState<{
    revealerName: string;
    suit: Card['suit'];
    cardLabel: string;
  } | null>(null);

  useWakeLock(view.phase !== 'match_over');
  const heroic = useHeroicCutIn(view.roundNumber);

  useEffect(() => {
    if (atmosphere === 'monsoon' && rainAudio && !muted) soundEngine.startRainLoop();
    else soundEngine.stopRainLoop();
    return () => soundEngine.stopRainLoop();
  }, [atmosphere, rainAudio, muted]);

  const myTeam = getTeamForSeat(view.viewerSeat);
  const oppTeam = (1 - myTeam) as 0 | 1;
  const myTeamName = useMemo(() => getTeamDisplayName6(view.seats, myTeam), [view.seats, myTeam]);
  const oppTeamName = useMemo(() => getTeamDisplayName6(view.seats, oppTeam), [view.seats, oppTeam]);
  const isMyTurn = view.currentSeat === view.viewerSeat && !view.pendingTrickResolution;
  const legalSet = useMemo(() => new Set(view.legalCardIds), [view.legalCardIds]);

  useEffect(() => {
    setBidValue((prev) => Math.max(view.minAllowedBid, Math.min(FIFTY_SIX_MAX_BID, prev)));
  }, [view.minAllowedBid, view.roundNumber]);

  useEffect(() => {
    if (!isMyTurn || (view.phase !== 'playing' && view.phase !== 'select_trump')) {
      setSelectedCardId(null);
      return;
    }
    if (selectedCardId && !legalSet.has(selectedCardId)) setSelectedCardId(null);
  }, [isMyTurn, view.phase, selectedCardId, legalSet]);

  const prevTrickLenRef = useRef(view.currentTrick.length);
  const prevMyTurnRef = useRef(false);
  const prevTrumpRevRef = useRef(view.trumpRevealed);
  const prevPhaseRef = useRef(view.phase);

  useEffect(() => {
    if (view.currentTrick.length > prevTrickLenRef.current) soundEngine.playCardSnap();
    prevTrickLenRef.current = view.currentTrick.length;
  }, [view.currentTrick.length]);

  const isActionTurnForMe =
    isMyTurn && (view.phase === 'bidding' || view.phase === 'select_trump' || view.phase === 'playing');

  useEffect(() => {
    if (isActionTurnForMe && !prevMyTurnRef.current) soundEngine.playYourTurnChime();
    prevMyTurnRef.current = isActionTurnForMe;
  }, [isActionTurnForMe]);

  useEffect(() => {
    if (view.trumpRevealed && !prevTrumpRevRef.current && view.trumpSuit && view.revealedTrumpCard) {
      soundEngine.playTrumpReveal();
      const revealerName =
        view.trumpRevealedBy !== null ? view.seats[view.trumpRevealedBy]?.name ?? 'Player' : 'Bidder';
      const triggered = heroic.triggerMoment(
        'trump_reveal',
        {
          style: 'kasavu-burst',
          kicker: '56 • തുറുപ്പ് AWAKENED',
          headline: `${SUIT_SYMBOL[view.trumpSuit]} ${SUIT_LABEL[view.trumpSuit].toUpperCase()}!`,
          subline: `${view.revealedTrumpCard.rank}${SUIT_SYMBOL[view.trumpSuit]} opened by ${cleanName(revealerName)}`,
          emblem: SUIT_SYMBOL[view.trumpSuit],
        },
        { ignoreCooldown: true }
      );
      if (!triggered) {
        setTrumpAnnouncement({
          revealerName,
          suit: view.trumpSuit,
          cardLabel: `${view.revealedTrumpCard.rank}${SUIT_SYMBOL[view.trumpSuit]}`,
        });
        const t = window.setTimeout(() => setTrumpAnnouncement(null), 2400);
        prevTrumpRevRef.current = true;
        return () => window.clearTimeout(t);
      }
    }
    prevTrumpRevRef.current = view.trumpRevealed;
  }, [view.trumpRevealed, view.trumpSuit, view.revealedTrumpCard, view.trumpRevealedBy, view.seats, heroic.triggerMoment]);

  useEffect(() => {
    if (view.phase === 'bidding' && view.highestBid !== null && view.highestBid >= 40 && view.bidderSeat !== null) {
      const bidderName = cleanName(view.seats[view.bidderSeat]?.name ?? 'Bidder');
      heroic.triggerMoment('high_bid', {
        style: 'crimson-impact',
        kicker: `HIGH 56 CALL • ${view.highestBid}`,
        headline: pickRotatingLine(HEROIC_LINES.highBid, view.roundNumber + view.highestBid),
        subline: `${bidderName} boldly called ${view.highestBid}!`,
        emblem: '🔥',
      });
    }
  }, [view.phase, view.highestBid, view.bidderSeat, view.roundNumber, view.seats, heroic.triggerMoment]);

  useEffect(() => {
    if (!view.pendingTrickResolution) return;
    const winnerName = cleanName(view.seats[view.pendingTrickResolution.winnerSeat]?.name ?? 'Player');
    const pts = view.pendingTrickResolution.points;
    if (view.pendingTrickResolution.highlight === 'jack_cut') {
      soundEngine.playJackCutAccent();
      heroic.triggerMoment('jack_cut', {
        style: 'slash-gold',
        kicker: 'TRUMP SLASH • 56',
        headline: pickRotatingLine(HEROIC_LINES.jackCut, view.roundNumber + view.trickNumber),
        subline: `${winnerName} cut the Jack (+${pts} pts)!`,
        emblem: '⚔️',
      });
    } else {
      if (getTeamForSeat(view.pendingTrickResolution.winnerSeat) === myTeam) soundEngine.playTrickWin();
      if (pts >= 10) {
        heroic.triggerMoment('monster_trick', {
          style: 'emerald-wind',
          kicker: `DOUBLE-DECK HAUL • +${pts} PTS`,
          headline: pickRotatingLine(HEROIC_LINES.monsterTrick, view.roundNumber + view.trickNumber),
          subline: `${winnerName} swept +${pts} points!`,
          emblem: '⚡',
        });
      }
    }
  }, [view.pendingTrickResolution, myTeam, view.roundNumber, view.trickNumber, view.seats, heroic.triggerMoment]);

  useEffect(() => {
    if (view.phase === 'match_over' && prevPhaseRef.current !== 'match_over' && view.winnerTeam === myTeam) {
      soundEngine.playMatchWin();
    }
    prevPhaseRef.current = view.phase;
  }, [view.phase, view.winnerTeam, myTeam]);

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
    if (!isActionTurnForMe || idleAlertSec <= 0) {
      setShowTurnFlash(false);
      return;
    }
    const id = window.setInterval(triggerTurnFlashAlert, idleAlertSec * 1000);
    return () => window.clearInterval(id);
  }, [isActionTurnForMe, idleAlertSec, view.phase, view.trickNumber, view.currentTrick.length, view.highestBid, activityTick]);

  const confirmCardPlay = (card: Card) => {
    setSelectedCardId(null);
    if (view.phase === 'select_trump') onAction({ type: 'select_trump', cardId: card.id });
    else if (view.phase === 'playing') onAction({ type: 'play_card', cardId: card.id });
  };

  const handleCardTap = (card: Card) => {
    setActivityTick((t) => t + 1);
    setShowTurnFlash(false);
    if (selectedCardId === card.id) confirmCardPlay(card);
    else {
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
    return [min, min + 1, min + 2, 40, 48]
      .filter((n, i, a) => n >= min && n <= FIFTY_SIX_MAX_BID && a.indexOf(n) === i)
      .slice(0, 4);
  }, [view.canBid, view.minAllowedBid]);

  // 5 other seats ordered counter-clockwise around the top arc:
  // Left (+5), Top-Left (+4 Partner), Top (+3), Top-Right (+2 Partner), Right (+1)
  const orderedOtherOffsets = [5, 4, 3, 2, 1];
  const mySeatInfo = view.seats[view.viewerSeat];
  const myEmote = emotesBySeat[view.viewerSeat];
  const ledSuit = view.currentTrick.length > 0 ? view.currentTrick[0].card.suit : null;
  const biddingTeam = view.bidderSeat !== null ? getTeamForSeat(view.bidderSeat) : null;
  const biddingTeamPts = biddingTeam !== null ? view.teamCardPoints[biddingTeam] : 0;
  const bidPct =
    view.highestBid && biddingTeam !== null
      ? Math.min(100, Math.round((biddingTeamPts / view.highestBid) * 100))
      : 0;

  return (
    <div className={`table-screen atmosphere-${atmosphere}`}>
      <HeroicCutIn moment={heroic.moment} />
      {showTurnFlash && (
        <div key={turnFlashSeq} className="turn-flash-overlay" role="alert" aria-live="assertive">
          <div className="turn-flash-badge">
            <span>🪔 Your Turn! (56)</span>
          </div>
        </div>
      )}

      {atmosphere === 'lamps' && (
        <div className="lamp-glow-layer" aria-hidden="true">
          <div className="lamp-glow-orb orb-left" />
          <div className="lamp-glow-orb orb-right" />
        </div>
      )}

      {atmosphere === 'monsoon' && (
        <div className="monsoon-rain-layer" aria-hidden="true">
          {RAIN_DROPS.map((idx) => {
            const onLeft = idx % 2 === 0;
            const edgePos = onLeft ? (idx * 3.1) % 13 : 87 + ((idx * 3.7) % 13);
            return (
              <span
                key={idx}
                className="rain-streak"
                style={
                  {
                    '--rx': `${edgePos}%`,
                    '--rdelay': `${(idx % 9) * 0.32}s`,
                    '--rdur': `${1.15 + (idx % 4) * 0.24}s`,
                  } as React.CSSProperties
                }
              />
            );
          })}
        </div>
      )}

      {/* Top Bar */}
      <header className="table-topbar">
        <div className="score-strip">
          <button
            type="button"
            className={`team-pill team-${myTeam} score-pill-btn`}
            onClick={() => setShowKanakku(true)}
            title={`${myTeamName} vs ${oppTeamName}`}
          >
            <span>
              Us {view.matchScores[myTeam]}
              <span className="score-sep">–</span>
              {view.matchScores[oppTeam]} Them
              <span className="score-target">/{view.targetScore}</span>
            </span>
            <span className="ledger-mini-icon">📒</span>
          </button>

          <span className="contract-pill">
            56 • R{view.roundNumber}
            {view.highestBid !== null ? ` • ${view.highestBid}` : ' • Bid'}
            {view.trumpRevealed && view.trumpSuit
              ? ` ${SUIT_SYMBOL[view.trumpSuit]}`
              : view.phase === 'playing'
                ? ' 🔒'
                : ''}
            {view.phase === 'playing' ? ` • T${view.trickNumber}/8` : ''}
          </span>
          {roomCode && (
            <button
              type="button"
              className="room-code-mini-pill"
              onClick={() => setShowTableMenu(true)}
              title={`Room Code ${roomCode} — tap to view QR or share`}
            >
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
          <button
            type="button"
            className="btn btn-secondary btn-sm icon-btn"
            onClick={() => setMuted(soundEngine.toggleMute())}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowTableMenu(true)}>
            ⋯ Menu
          </button>
        </div>
      </header>

      {/* 6-Player Veranda Arena */}
      <main className="donkey-arena">
        <div className="fiftysix-seats-arc">
          {orderedOtherOffsets.map((offset) => {
            const seat = (view.viewerSeat + offset) % 6;
            const info = view.seats[seat];
            const isActive =
              view.currentSeat === seat &&
              !view.pendingTrickResolution &&
              view.phase !== 'round_over' &&
              view.phase !== 'match_over';
            const isPartner = info.team === myTeam;
            const emote = emotesBySeat[seat];
            return (
              <div key={seat} className="table-seat">
                <div className={`seat-badge team-${info.team} ${isActive ? 'active-turn' : ''}`}>
                  {emote && (
                    <div className={`emote-bubble ${isPhraseReaction(emote.emote) ? 'whisper-pill' : ''}`}>
                      {emote.emote}
                    </div>
                  )}
                  {view.phase === 'bidding' && info.lastBid !== null && (
                    <div className={`bid-bubble ${info.lastBid === 'pass' ? 'pass' : ''}`}>
                      {info.lastBid === 'pass' ? 'PASS' : info.lastBid}
                    </div>
                  )}
                  <div className="seat-name">{info.name}</div>
                  <div className="seat-meta-row">
                    {view.dealerSeat === seat && <span className="dealer-chip">D</span>}
                    <span>{isPartner ? 'Partner' : 'Opp'}</span>
                    <span>• {info.cardCount}</span>
                    {info.hasHiddenTrump && <span>🔒</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="donkey-center-mat" style={{ position: 'relative' }}>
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

          {/* Status strip inside 56 mat: Bid Meter + Trump Slot */}
          {(view.phase === 'playing' || view.phase === 'round_over') && (
            <div className="fiftysix-mat-meta">
              {view.highestBid !== null && biddingTeam !== null && (
                <div className="round-pts-dock" style={{ position: 'static' }}>
                  <div>
                    Us <strong style={{ color: '#fff' }}>{view.teamCardPoints[myTeam]}</strong> –{' '}
                    <strong>{view.teamCardPoints[oppTeam]}</strong> Them
                  </div>
                  <div className="bid-meter-track">
                    <div
                      className={`bid-meter-fill ${biddingTeamPts >= view.highestBid ? 'made' : ''}`}
                      style={{ width: `${bidPct}%` }}
                    />
                  </div>
                  <div className="bid-meter-label">
                    {biddingTeam === myTeam ? 'Our' : 'Their'} bid: {biddingTeamPts}/{view.highestBid}
                  </div>
                </div>
              )}

              {ledSuit && !view.pendingTrickResolution && (
                <div className="donkey-led-bar">
                  Led:{' '}
                  <strong className={SUIT_COLOR[ledSuit] === 'red' ? 'suit-red-text' : ''}>
                    {SUIT_SYMBOL[ledSuit]}
                  </strong>
                </div>
              )}

              <div className="row-inline" style={{ gap: 6 }}>
                <span className="trump-dock-label">
                  {view.trumpRevealed && view.trumpSuit
                    ? `തുറുപ്പ് ${SUIT_SYMBOL[view.trumpSuit]}`
                    : 'തുറുപ്പ് 🔒'}
                </span>
                {view.trumpRevealed && view.revealedTrumpCard ? (
                  <PlayingCard card={view.revealedTrumpCard} size="xs" showPoints={false} isTrump flipReveal />
                ) : (
                  <PlayingCard faceDown size="xs" />
                )}
              </div>
            </div>
          )}

          {view.pendingTrickResolution && (
            <div className="row-inline" style={{ gap: 6 }}>
              <span className="donkey-outcome-pill clean">
                +{view.pendingTrickResolution.points} pts → {view.seats[view.pendingTrickResolution.winnerSeat]?.name}
              </span>
              {view.pendingTrickResolution.highlight === 'jack_cut' && (
                <span className="moment-chip">Cut the Jack! 👑</span>
              )}
            </div>
          )}

          {/* 6-card trick grid */}
          <div className="donkey-trick-cards">
            {view.currentTrick.length === 0 ? (
              <div className="muted" style={{ fontSize: '0.84rem' }}>
                {view.phase === 'bidding'
                  ? '3v3 Double-Deck Auction (28–56)...'
                  : view.phase === 'select_trump'
                    ? 'Bidder is hiding the തുറുപ്പ് card...'
                    : 'Waiting for lead card...'}
              </div>
            ) : (
              view.currentTrick.map((play) => (
                <div key={`${play.seat}-${play.card.id}`} className="donkey-played-item fly-from-bottom">
                  <PlayingCard
                    card={play.card}
                    size="sm"
                    isTrump={play.playedAsTrump}
                    isWinner={view.pendingTrickResolution?.winnerSeat === play.seat}
                    showPoints
                  />
                  <span className="donkey-played-name">{cleanName(view.seats[play.seat]?.name ?? '')}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </main>

      {/* Action Strip */}
      <section className="action-strip">
        <div className={`status-banner ${isMyTurn ? 'my-turn' : ''}`}>{view.statusMessage}</div>

        {selectedCard && isMyTurn && (view.phase === 'playing' || view.phase === 'select_trump') && (
          <div className="confirm-play-bar">
            <button type="button" className="btn btn-primary" onClick={() => confirmCardPlay(selectedCard)}>
              {view.phase === 'select_trump'
                ? `Hide ${selectedCard.rank}${SUIT_SYMBOL[selectedCard.suit]} as തുറുപ്പ്`
                : `Play ${selectedCard.rank}${SUIT_SYMBOL[selectedCard.suit]}`}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedCardId(null)}>
              Cancel
            </button>
          </div>
        )}

        {view.phase === 'bidding' && isMyTurn && (
          <div className="bidding-controls">
            {view.canBid && (
              <>
                <div className="bid-stepper">
                  <button
                    type="button"
                    disabled={bidValue <= view.minAllowedBid}
                    onClick={() => setBidValue((v) => Math.max(view.minAllowedBid, v - 1))}
                  >
                    −
                  </button>
                  <span className="bid-stepper-val">{bidValue}</span>
                  <button
                    type="button"
                    disabled={bidValue >= FIFTY_SIX_MAX_BID}
                    onClick={() => setBidValue((v) => Math.min(FIFTY_SIX_MAX_BID, v + 1))}
                  >
                    +
                  </button>
                </div>
                <button type="button" className="btn btn-primary" onClick={() => onAction({ type: 'bid', amount: bidValue })}>
                  Bid {bidValue}
                </button>
              </>
            )}
            {view.canPass && (
              <button type="button" className="btn btn-secondary" onClick={() => onAction({ type: 'pass' })}>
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

        {view.phase === 'select_trump' && isMyTurn && !selectedCard && (
          <div className="muted" style={{ color: '#fef08a', fontWeight: 700, fontSize: '0.84rem' }}>
            Tap a card to hide face-down as തുറുപ്പ് (Trump)!
          </div>
        )}

        {view.phase === 'playing' && view.canRevealTrump && !selectedCard && (
          <div className="row-inline" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
            <button type="button" className="btn reveal-trump-btn" onClick={() => onAction({ type: 'reveal_trump' })}>
              Reveal തുറുപ്പ് (Trump)
            </button>
            <span className="muted" style={{ fontSize: '0.76rem' }}>or discard silently</span>
          </div>
        )}
      </section>

      {/* Hand Dock */}
      <footer className={`hand-dock ${isActionTurnForMe ? 'my-turn-glow' : ''}`}>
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
          <div className="row-inline" style={{ gap: 6, flexWrap: 'wrap' }}>
            <strong style={{ color: 'var(--kasavu-cream)' }}>{mySeatInfo.name}</strong>
            {view.dealerSeat === view.viewerSeat && <span className="dealer-chip">D</span>}
            {myEmote && <span className="self-whisper-tag">{myEmote.emote}</span>}
            {view.myHiddenTrumpCard && !view.trumpRevealed && (
              <span className="badge" style={{ color: '#fef08a', border: '1px solid rgba(232,190,87,0.45)' }}>
                Hidden: {view.myHiddenTrumpCard.rank}
                {SUIT_SYMBOL[view.myHiddenTrumpCard.suit]}
              </span>
            )}
          </div>

          {onSendEmote && (
            <div className="emote-bar">
              {TABLE_EMOTES.map((emoji) => (
                <button key={emoji} type="button" className="emote-btn" onClick={() => onSendEmote(emoji)}>
                  {emoji}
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

        <div className="hand-fan">
          {view.myHand.map((card, index) => {
            const count = view.myHand.length;
            const center = (count - 1) / 2;
            const offset = index - center;
            const angle = Math.max(-10, Math.min(10, offset * 2.4));
            const archY = Math.round(Math.abs(offset) * Math.abs(offset) * 1.15);
            const isLegal = legalSet.has(card.id);
            const canTap = isMyTurn && (view.phase === 'select_trump' || view.phase === 'playing') && isLegal;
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

      {/* Kanakku Score Ledger */}
      {showKanakku && (
        <div className="modal-backdrop" onClick={() => setShowKanakku(false)}>
          <div className="modal-card kanakku-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>56 Kanakku <span className="malayalam-tag" style={{ fontSize: '0.88rem' }}>കണക്ക്</span></h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowKanakku(false)}>Close</button>
            </div>
            <div className="kanakku-score-head">
              <div className={`kanakku-team team-${myTeam}`}>
                <div className="kanakku-team-name">{myTeamName}</div>
                <div className="kanakku-team-score">{view.matchScores[myTeam]} <span className="muted">/ {view.targetScore}</span></div>
              </div>
              <div className="kanakku-vs">vs</div>
              <div className={`kanakku-team team-${oppTeam}`}>
                <div className="kanakku-team-name">{oppTeamName}</div>
                <div className="kanakku-team-score">{view.matchScores[oppTeam]} <span className="muted">/ {view.targetScore}</span></div>
              </div>
            </div>
            {view.roundHistory.length === 0 ? (
              <p className="muted" style={{ textAlign: 'center' }}>Round 1 is underway!</p>
            ) : (
              <table className="rules-table kanakku-table">
                <thead>
                  <tr><th>R#</th><th>Bidder</th><th>Bid</th><th>തുറുപ്പ്</th><th>Pts</th><th>Stake</th></tr>
                </thead>
                <tbody>
                  {view.roundHistory.map((r) => {
                    const winUs = r.roundWinnerTeam === myTeam;
                    return (
                      <tr key={r.roundNumber}>
                        <td>{r.roundNumber}</td>
                        <td>{cleanName(view.seats[r.bidderSeat]?.name ?? '')}</td>
                        <td>{r.bid}</td>
                        <td className={SUIT_COLOR[r.trumpSuit] === 'red' ? 'suit-red-text' : ''}>{SUIT_SYMBOL[r.trumpSuit]}</td>
                        <td>{r.teamCardPoints[myTeam]}–{r.teamCardPoints[oppTeam]}</td>
                        <td><span className="badge">{winUs ? `Us +${r.stake}` : `Them +${r.stake}`}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Table Menu */}
      {showTableMenu && (
        <div className="modal-backdrop" onClick={() => setShowTableMenu(false)}>
          <div className="modal-card stack" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 400 }}>
            <div className="modal-header" style={{ marginBottom: 4 }}>
              <h2>Veranda Menu (56)</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowTableMenu(false)}>Close</button>
            </div>
            <div className="stack" style={{ gap: 6 }}>
              <span className="field-label" style={{ margin: 0 }}>Veranda Atmosphere</span>
              <div className="atmosphere-picker">
                {(['lamps', 'monsoon', 'classic'] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={`btn btn-sm ${atmosphere === id ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => {
                      setAtmosphere(id);
                      try { localStorage.setItem(ATMOSPHERE_KEY, id); } catch { /* ignore */ }
                    }}
                  >
                    {id === 'lamps' ? '🪔 Lamps' : id === 'monsoon' ? '🌧️ Monsoon' : '🌿 Classic'}
                  </button>
                ))}
              </div>
              {atmosphere === 'monsoon' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    const next = !rainAudio;
                    setRainAudio(next);
                    soundEngine.setRainAudio(next);
                  }}
                >
                  {rainAudio ? '🌧️ Soft Rain Hush: ON' : '🌧️ Soft Rain Hush: OFF'}
                </button>
              )}
            </div>

            <div className="stack" style={{ gap: 6 }}>
              <div className="row-inline" style={{ justifyContent: 'space-between' }}>
                <span className="field-label" style={{ margin: 0 }}>Turn Nudge Alert (3x Flash + Buzz)</span>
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
              <div className="stack" style={{ alignItems: 'center', textAlign: 'center' }}>
                <div className="row-inline" style={{ justifyContent: 'center' }}>
                  <span className="muted">Room Code:</span>
                  <span className="room-code-badge">{roomCode}</span>
                </div>
                {joinUrl && <QrCodeBox value={joinUrl} label="Table QR" />}
              </div>
            )}

            <button type="button" className="btn btn-secondary" onClick={() => { setShowTableMenu(false); setShowKanakku(true); }}>
              📒 Kanakku Ledger ({view.roundHistory.length} rounds)
            </button>
            {view.lastCompletedTrick && (
              <button type="button" className="btn btn-secondary" onClick={() => { setShowTableMenu(false); setShowLastTrick(true); }}>
                View Last Completed Trick
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={heroic.toggleEnabled}>
              {heroic.enabled ? '⚡ Heroic Cut-Ins: ON' : '⚡ Heroic Cut-Ins: OFF'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => { setShowTableMenu(false); onShowRules(); }}>
              ? How to Play 56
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
            <h2 style={{ margin: 0 }}>Leave 56 Table Mid-Game?</h2>
            <p className="muted" style={{ margin: 0 }}>
              Your seat &amp; cards stay reserved. Rejoin anytime with Room Code <span className="room-code-badge">{roomCode}</span>.
            </p>
            <div className="row-inline" style={{ justifyContent: 'center' }}>
              <button type="button" className="btn btn-primary" onClick={() => setShowLeaveConfirm(false)}>Stay</button>
              <button type="button" className="btn btn-danger" onClick={() => { setShowLeaveConfirm(false); onLeave(); }}>Leave</button>
            </div>
          </div>
        </div>
      )}

      {showLastTrick && view.lastCompletedTrick && (
        <div className="modal-backdrop" onClick={() => setShowLastTrick(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Trick #{view.lastCompletedTrick.trickNumber} (+{view.lastCompletedTrick.points} pts)</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowLastTrick(false)}>Close</button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
              {view.lastCompletedTrick.plays.map((p) => (
                <div key={p.card.id} className="stack" style={{ alignItems: 'center', gap: 4 }}>
                  <PlayingCard card={p.card} size="sm" isTrump={p.playedAsTrump} isWinner={p.seat === view.lastCompletedTrick?.winnerSeat} />
                  <span style={{ fontSize: '0.72rem', fontWeight: 700 }}>{cleanName(view.seats[p.seat]?.name ?? '')}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Round Over / Match Over */}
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
              {view.phase === 'match_over' ? '56 MATCH COMPLETE' : `ROUND ${view.lastRoundSummary.roundNumber} COMPLETE`}
            </div>
            <h2 style={{ margin: '8px 0 6px' }}>
              {view.phase === 'match_over'
                ? view.winnerTeam === myTeam
                  ? `Poli! ${myTeamName} Won! 🏆`
                  : `${oppTeamName} Took the Match!`
                : view.lastRoundSummary.bidMade
                  ? `Bid of ${view.lastRoundSummary.bid} Made!`
                  : `Bid of ${view.lastRoundSummary.bid} Set!`}
            </h2>
            <p className="muted" style={{ margin: 0 }}>
              Bidder: <strong>{cleanName(view.seats[view.lastRoundSummary.bidderSeat]?.name ?? '')}</strong> • തുറുപ്പ്:{' '}
              <strong>{view.lastRoundSummary.trumpCard.rank}{SUIT_SYMBOL[view.lastRoundSummary.trumpSuit]}</strong> • Stake:{' '}
              <strong>+{view.lastRoundSummary.stake}</strong>
            </p>
            <div className="summary-stat-grid">
              <div className="summary-stat">
                <div style={{ fontSize: '0.72rem', color: myTeam === 0 ? 'var(--team-a)' : 'var(--team-b)', fontWeight: 700 }}>{myTeamName}</div>
                <div className="summary-stat-val">{view.lastRoundSummary.teamCardPoints[myTeam]} pts</div>
                <div className="muted" style={{ fontSize: '0.72rem' }}>Match: {view.matchScores[myTeam]}/{view.targetScore}</div>
              </div>
              <div className="summary-stat">
                <div style={{ fontSize: '0.72rem', color: oppTeam === 0 ? 'var(--team-a)' : 'var(--team-b)', fontWeight: 700 }}>{oppTeamName}</div>
                <div className="summary-stat-val">{view.lastRoundSummary.teamCardPoints[oppTeam]} pts</div>
                <div className="muted" style={{ fontSize: '0.72rem' }}>Match: {view.matchScores[oppTeam]}/{view.targetScore}</div>
              </div>
            </div>
            <div className="row-inline" style={{ justifyContent: 'center', flexWrap: 'wrap', marginTop: 12 }}>
              {view.phase === 'round_over' ? (
                <button type="button" className="btn btn-primary" onClick={() => onAction({ type: 'next_round' })}>
                  Deal Round {view.roundNumber + 1}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => showBetweenMatchAd(() => onAction({ type: 'new_match' }))}
                >
                  Play New Match
                </button>
              )}
              {view.phase === 'match_over' && (
                <button
                  type="button"
                  className="btn btn-whatsapp"
                  onClick={() => {
                    const w = view.winnerTeam ?? myTeam;
                    const l = (1 - w) as 0 | 1;
                    const url = typeof window !== 'undefined' ? window.location.origin : 'https://cheettukali.bosdeepak.workers.dev';
                    openWhatsAppShare(
                      buildMatchResultShareText(
                        getTeamDisplayName6(view.seats, w),
                        getTeamDisplayName6(view.seats, l),
                        view.matchScores[w],
                        view.matchScores[l],
                        url
                      ).replace('in 28', 'in 56')
                    );
                  }}
                >
                  Share on WhatsApp
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={() => setShowKanakku(true)}>📒 Kanakku</button>
              {isHost && onReturnToLobby && (
                <button type="button" className="btn btn-secondary" onClick={onReturnToLobby}>
                  {view.phase === 'match_over' ? '🔀 Change Teammates' : 'Lobby'}
                </button>
              )}
            </div>
            <div style={{ marginTop: 12 }}>
              <AdSlot placement="roundSummary" compact />
            </div>

            {COMMUNITY_LINKS.patreon && view.phase === 'match_over' && (
              <div style={{ marginTop: 12 }}>
                <a href={COMMUNITY_LINKS.patreon} target="_blank" rel="noopener noreferrer" className="patreon-quiet-link">
                  ☕ Support Cheettukali on Patreon
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
