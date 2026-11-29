import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card, SUIT_COLOR, SUIT_LABEL, SUIT_SYMBOL } from '../../shared/cards.js';
import {
  MAX_BID,
  PublicSeatInfo,
  TwentyEightAction,
  TwentyEightPlayerView,
  getTeamForSeat,
} from '../../shared/games/twentyEight.js';
import { TABLE_EMOTES } from '../../shared/protocol.js';
import { RegionProfile } from '../../shared/regions.js';
import { showBetweenMatchAd } from '../config/ads.js';
import { useHeroicCutIn } from '../hooks/useHeroicCutIn.js';
import { useWakeLock } from '../hooks/useWakeLock.js';
import { EmoteEvent } from '../hooks/useWifiClient.js';
import { buildMatchResultShareText, openWhatsAppShare } from '../utils/share.js';
import { COMMUNITY_LINKS } from '../config/community.js';
import { soundEngine } from '../utils/sound.js';
import { AdSlot } from './AdSlot.js';
import { HEROIC_LINES, HeroicCutIn, pickRotatingLine } from './HeroicCutIn.js';
import { PlayingCard } from './PlayingCard.js';
import { QrCodeBox } from './QrCodeBox.js';

interface TwentyEightTableProps {
  view: TwentyEightPlayerView;
  regionProfile: RegionProfile;
  roomCode?: string;
  joinUrl?: string;
  isHost?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  emotesBySeat?: Record<number, EmoteEvent>;
  onAction: (action: TwentyEightAction) => void;
  onSendEmote?: (emote: string) => void;
  onReturnToLobby?: () => void;
  onLeave: () => void;
  onShowRules: () => void;
}

type RelativePos = 'bottom' | 'right' | 'top' | 'left';
type AtmosphereMode = 'lamps' | 'monsoon' | 'classic';

const REL_POS_MAP: RelativePos[] = ['bottom', 'right', 'top', 'left'];
const CONFETTI_PIECES = Array.from({ length: 22 }, (_, i) => i);
const RAIN_DROPS = Array.from({ length: 18 }, (_, i) => i);
const ATMOSPHERE_KEY = 'cheettukali_atmosphere';
const IDLE_ALERT_SEC_KEY = 'cheettukali_idle_alert_sec';
const IDLE_ALERT_OPTIONS = [0, 10, 15, 25, 40] as const;

function readIdleAlertSeconds(): number {
  try {
    const raw = localStorage.getItem(IDLE_ALERT_SEC_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (IDLE_ALERT_OPTIONS.includes(parsed as (typeof IDLE_ALERT_OPTIONS)[number])) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return 15; // default 15 seconds
}

function cleanSeatName(name: string): string {
  return name.replace(/\s*\((Bot|Partner)\)\s*$/i, '').trim() || name;
}

function getTeamDisplayName(seats: PublicSeatInfo[], team: 0 | 1): string {
  const members = seats.filter((s) => s.team === team).map((s) => cleanSeatName(s.name));
  return members.length === 2 ? `${members[0]} & ${members[1]}` : team === 0 ? 'Team A' : 'Team B';
}

function isPhraseReaction(text: string): boolean {
  return text.length > 3;
}

export const TwentyEightTable: React.FC<TwentyEightTableProps> = ({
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
  const is29 = view.gameId === 'twenty-nine';
  const maxBidForGame = is29 ? 29 : MAX_BID;
  const trumpWord = regionProfile.ui.trumpLabel;
  const [bidValue, setBidValue] = useState<number>(view.minAllowedBid);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const [showKanakku, setShowKanakku] = useState(false);
  const [showTableMenu, setShowTableMenu] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [showWhispers, setShowWhispers] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [rainAudio, setRainAudio] = useState<boolean>(() => soundEngine.isRainAudioEnabled());
  const [idleAlertSec, setIdleAlertSec] = useState<number>(() => readIdleAlertSeconds());
  const [turnFlashSeq, setTurnFlashSeq] = useState<number>(0);
  const [showTurnFlash, setShowTurnFlash] = useState<boolean>(false);
  const [activityTick, setActivityTick] = useState<number>(0);
  const [atmosphere, setAtmosphere] = useState<AtmosphereMode>(() => {
    try {
      const saved = localStorage.getItem(ATMOSPHERE_KEY);
      if (saved === 'monsoon' || saved === 'lamps' || saved === 'classic') return saved;
    } catch {
      // ignore
    }
    return 'lamps';
  });
  const [sweepingTo, setSweepingTo] = useState<RelativePos | null>(null);
  const [trumpAnnouncement, setTrumpAnnouncement] = useState<{
    revealerName: string;
    suit: Card['suit'];
    cardLabel: string;
  } | null>(null);

  // Keep phone screen awake during live gameplay
  useWakeLock(view.phase !== 'match_over');

  // Non-repetitive anime heroic cut-ins
  const heroic = useHeroicCutIn(view.roundNumber);

  // Manage soft ambient monsoon rain loop cleanly
  useEffect(() => {
    if (atmosphere === 'monsoon' && rainAudio && !muted) {
      soundEngine.startRainLoop();
    } else {
      soundEngine.stopRainLoop();
    }
    return () => {
      soundEngine.stopRainLoop();
    };
  }, [atmosphere, rainAudio, muted]);

  const handleSetAtmosphere = (next: AtmosphereMode) => {
    setAtmosphere(next);
    try {
      localStorage.setItem(ATMOSPHERE_KEY, next);
    } catch {
      // ignore
    }
  };

  const handleToggleRainAudio = () => {
    const next = !rainAudio;
    setRainAudio(next);
    soundEngine.setRainAudio(next);
  };

  const handleSetIdleAlertSec = (seconds: number) => {
    setIdleAlertSec(seconds);
    try {
      localStorage.setItem(IDLE_ALERT_SEC_KEY, String(seconds));
    } catch {
      // ignore
    }
  };

  const triggerTurnFlashAlert = () => {
    soundEngine.playTurnNudgeAlert();
    setTurnFlashSeq((s) => s + 1);
    setShowTurnFlash(true);
  };

  const getRelPos = (seat: number): RelativePos => {
    const offset = (seat - view.viewerSeat + 4) % 4;
    return REL_POS_MAP[offset];
  };

  const myTeam = getTeamForSeat(view.viewerSeat);
  const oppTeam = (1 - myTeam) as 0 | 1;
  const myTeamName = useMemo(() => getTeamDisplayName(view.seats, myTeam), [view.seats, myTeam]);
  const oppTeamName = useMemo(() => getTeamDisplayName(view.seats, oppTeam), [view.seats, oppTeam]);
  const isMyTurn = view.currentSeat === view.viewerSeat && !view.pendingTrickResolution;
  const legalSet = useMemo(() => new Set(view.legalCardIds), [view.legalCardIds]);

  // Keep bid stepper synced with minAllowedBid
  useEffect(() => {
    setBidValue((prev) => Math.max(view.minAllowedBid, Math.min(maxBidForGame, prev)));
  }, [view.minAllowedBid, view.roundNumber, maxBidForGame]);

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
    if (view.currentTrick.length > prevTrickLenRef.current) {
      soundEngine.playCardSnap();
    }
    prevTrickLenRef.current = view.currentTrick.length;
  }, [view.currentTrick.length]);

  useEffect(() => {
    if (view.myHand.length > prevHandCountRef.current && view.myHand.length >= 4) {
      soundEngine.playDealFlutter();
    }
    prevHandCountRef.current = view.myHand.length;
  }, [view.myHand.length, view.roundNumber]);

  useEffect(() => {
    const activeActionTurn =
      isMyTurn && (view.phase === 'bidding' || view.phase === 'select_trump' || view.phase === 'playing');
    if (activeActionTurn && !prevMyTurnRef.current) {
      soundEngine.playYourTurnChime();
    }
    prevMyTurnRef.current = activeActionTurn;
  }, [isMyTurn, view.phase]);

  useEffect(() => {
    if (view.trumpRevealed && !prevTrumpRevealedRef.current && view.trumpSuit && view.revealedTrumpCard) {
      soundEngine.playTrumpReveal();
      const revealerName =
        view.trumpRevealedBy !== null ? view.seats[view.trumpRevealedBy]?.name ?? 'Player' : 'Bidder';
      const triggered = heroic.triggerMoment(
        'trump_reveal',
        {
          style: 'kasavu-burst',
          kicker: 'തുറുപ്പ് AWAKENED',
          headline: `${SUIT_SYMBOL[view.trumpSuit]} ${SUIT_LABEL[view.trumpSuit].toUpperCase()}!`,
          subline: `${view.revealedTrumpCard.rank}${SUIT_SYMBOL[view.trumpSuit]} opened by ${cleanSeatName(revealerName)}`,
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
        const timer = window.setTimeout(() => setTrumpAnnouncement(null), 2400);
        prevTrumpRevealedRef.current = true;
        return () => window.clearTimeout(timer);
      }
    }
    prevTrumpRevealedRef.current = view.trumpRevealed;
  }, [view.trumpRevealed, view.trumpSuit, view.revealedTrumpCard, view.trumpRevealedBy, view.seats, heroic.triggerMoment]);

  useEffect(() => {
    if (view.phase === 'bidding' && view.highestBid !== null && view.highestBid >= 20 && view.bidderSeat !== null) {
      const bidderName = cleanSeatName(view.seats[view.bidderSeat]?.name ?? 'Bidder');
      heroic.triggerMoment('high_bid', {
        style: 'crimson-impact',
        kicker: `HIGH CONTRACT • ${view.highestBid}`,
        headline: pickRotatingLine(HEROIC_LINES.highBid, view.roundNumber + view.highestBid),
        subline: `${bidderName} boldly called ${view.highestBid}!`,
        emblem: '🔥',
      });
    }
  }, [view.phase, view.highestBid, view.bidderSeat, view.roundNumber, view.seats, heroic.triggerMoment]);

  useEffect(() => {
    if (!view.pendingTrickResolution) {
      setSweepingTo(null);
      return;
    }
    const winnerSeat = view.pendingTrickResolution.winnerSeat;
    const winnerName = cleanSeatName(view.seats[winnerSeat]?.name ?? 'Player');
    const pts = view.pendingTrickResolution.points;

    if (view.pendingTrickResolution.highlight === 'jack_cut') {
      soundEngine.playJackCutAccent();
      heroic.triggerMoment('jack_cut', {
        style: 'slash-gold',
        kicker: 'TRUMP SLASH • 3 PTS',
        headline: pickRotatingLine(HEROIC_LINES.jackCut, view.roundNumber + view.trickNumber),
        subline: `${winnerName} cut the Jack (+${pts} pts)!`,
        emblem: '⚔️',
      });
    } else {
      if (getTeamForSeat(winnerSeat) === myTeam) {
        soundEngine.playTrickWin();
      }
      if (pts >= 6) {
        heroic.triggerMoment('monster_trick', {
          style: 'emerald-wind',
          kicker: `HEAVY HAUL • +${pts} PTS`,
          headline: pickRotatingLine(HEROIC_LINES.monsterTrick, view.roundNumber + view.trickNumber),
          subline: `${winnerName} swept a massive trick!`,
          emblem: '⚡',
        });
      }
    }
    const targetRel = getRelPos(winnerSeat);
    const timer = window.setTimeout(() => {
      setSweepingTo(targetRel);
    }, 1020);
    return () => window.clearTimeout(timer);
  }, [view.pendingTrickResolution, myTeam, view.roundNumber, view.trickNumber, view.seats, heroic.triggerMoment]);

  useEffect(() => {
    if (view.phase === 'match_over' && prevPhaseRef.current !== 'match_over') {
      if (view.winnerTeam === myTeam) {
        soundEngine.playMatchWin();
      }
    }
    prevPhaseRef.current = view.phase;
  }, [view.phase, view.winnerTeam, myTeam]);

  // Auto-hide the 3-flash alert overlay right after its 3 flashes complete (~1.35s)
  useEffect(() => {
    if (!showTurnFlash) return;
    const hideTimer = window.setTimeout(() => setShowTurnFlash(false), 1350);
    return () => window.clearTimeout(hideTimer);
  }, [showTurnFlash, turnFlashSeq]);

  // Idle inactivity timer for the ACTIVE player: flashes screen 3x + sound + vibration
  const isActionTurnForMe =
    isMyTurn && (view.phase === 'bidding' || view.phase === 'select_trump' || view.phase === 'playing');

  useEffect(() => {
    if (!isActionTurnForMe || idleAlertSec <= 0) {
      setShowTurnFlash(false);
      return;
    }

    const intervalId = window.setInterval(() => {
      triggerTurnFlashAlert();
    }, idleAlertSec * 1000);

    return () => window.clearInterval(intervalId);
  }, [isActionTurnForMe, idleAlertSec, view.phase, view.trickNumber, view.currentTrick.length, view.highestBid, activityTick]);

  const seatAtRel = (rel: RelativePos): PublicSeatInfo => {
    const offset = REL_POS_MAP.indexOf(rel);
    const absSeat = (view.viewerSeat + offset) % 4;
    return view.seats[absSeat];
  };

  const handleToggleSound = () => {
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
  };

  const handleReaction = (reaction: string) => {
    onSendEmote?.(reaction);
    setShowWhispers(false);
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
    setActivityTick((t) => t + 1);
    setShowTurnFlash(false);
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
      (n, idx, arr) => n >= min && n <= maxBidForGame && arr.indexOf(n) === idx
    );
    return candidates.slice(0, 4);
  }, [view.canBid, view.minAllowedBid, maxBidForGame]);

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
          {emote && (
            <div className={`emote-bubble ${isPhraseReaction(emote.emote) ? 'whisper-pill' : ''}`}>
              {emote.emote}
            </div>
          )}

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

  const biddingTeam = view.bidderSeat !== null ? getTeamForSeat(view.bidderSeat) : null;
  const biddingTeamPts = biddingTeam !== null ? view.teamCardPoints[biddingTeam] : 0;
  const bidProgressPct =
    view.highestBid && biddingTeam !== null
      ? Math.min(100, Math.round((biddingTeamPts / view.highestBid) * 100))
      : 0;

  // Compute graceful "Big Moment" laurel badges for Round Summary
  const roundMomentBadge = useMemo(() => {
    const s = view.lastRoundSummary;
    if (!s) return null;
    if (s.teamCardPoints[0] === 28 || s.teamCardPoints[1] === 28) {
      return '✦ Perfect 28/28 — Total Domination ✦';
    }
    if (s.teamTricksWon[0] === 8 || s.teamTricksWon[1] === 8) {
      return '✦ Clean Sweep — All 8 Tricks! ✦';
    }
    if (s.bidMade && s.teamCardPoints[s.biddingTeam] === s.bid) {
      return '✦ Right on the Dot — Exact Bid Made! ✦';
    }
    return null;
  }, [view.lastRoundSummary]);

  const activeTurnGlow =
    isMyTurn && (view.phase === 'bidding' || view.phase === 'select_trump' || view.phase === 'playing');

  return (
    <div className={`table-screen atmosphere-${atmosphere}`}>
      <HeroicCutIn moment={heroic.moment} />

      {/* 3-Flash Screen Nudge Alert Overlay (only fires on idle active player) */}
      {showTurnFlash && (
        <div
          key={turnFlashSeq}
          className="turn-flash-overlay"
          role="alert"
          aria-live="assertive"
        >
          <div className="turn-flash-badge">
            <span>🪔 Your Turn!</span>
          </div>
        </div>
      )}

      {/* Subtle Ambient Veranda Atmosphere Layers (non-interactive, edge-only) */}
      {atmosphere === 'lamps' && (
        <div className="lamp-glow-layer" aria-hidden="true">
          <div className="lamp-glow-orb orb-left" />
          <div className="lamp-glow-orb orb-right" />
        </div>
      )}

      {atmosphere === 'monsoon' && (
        <div className="monsoon-rain-layer" aria-hidden="true">
          {RAIN_DROPS.map((idx) => {
            // Keep raindrops gracefully along the outer veranda edges (left 0–13% or right 87–100%)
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

      {/* Compact 1-Row Mobile-Friendly Top Bar */}
      <header className="table-topbar">
        <div className="score-strip">
          <button
            type="button"
            className={`team-pill team-${myTeam} score-pill-btn`}
            onClick={() => setShowKanakku(true)}
            title={`${myTeamName} vs ${oppTeamName} — Tap to open Kanakku score ledger`}
          >
            <span>
              Us {view.matchScores[myTeam]}
              <span className="score-sep">–</span>
              {view.matchScores[oppTeam]} Them
              <span className="score-target">/{view.targetScore}</span>
            </span>
            <span className="ledger-mini-icon" aria-hidden="true">📒</span>
          </button>

          <span className="contract-pill">
            {is29 ? '29 • ' : ''}R{view.roundNumber}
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
          {view.lastCompletedTrick && (
            <button
              type="button"
              className="btn btn-secondary btn-sm hide-xs"
              onClick={() => setShowLastTrick(true)}
            >
              Last
            </button>
          )}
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
                  ? `${trumpWord} ${SUIT_SYMBOL[view.trumpSuit]}`
                  : `${trumpWord} • Hidden`}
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
              <div className="trick-pts-stack">
                <div className="trick-pts-pop">
                  +{view.pendingTrickResolution.points} pt
                  {view.pendingTrickResolution.points === 1 ? '' : 's'}
                </div>
                {view.pendingTrickResolution.highlight === 'jack_cut' && (
                  <div className="moment-chip">Cut the Jack! 👑</div>
                )}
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

        {/* Confirm Play / Hide Trump Bar */}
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
                    disabled={bidValue >= maxBidForGame}
                    onClick={() => setBidValue((v) => Math.min(maxBidForGame, v + 1))}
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

      {/* Player Hand Dock with Curved Fan Arc & Soft Turn Rail Glow */}
      <footer className={`hand-dock ${activeTurnGlow ? 'my-turn-glow' : ''}`}>
        {showWhispers && onSendEmote && (
          <div className="whisper-tray" role="group" aria-label="Regional table whispers">
            {regionProfile.whispers.map((phrase) => (
              <button
                key={phrase}
                type="button"
                className="whisper-tray-btn"
                onClick={() => handleReaction(phrase)}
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
            {myEmote && (
              <span className={isPhraseReaction(myEmote.emote) ? 'self-whisper-tag' : ''}>
                {myEmote.emote}
              </span>
            )}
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
              {TABLE_EMOTES.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="emote-btn"
                  onClick={() => handleReaction(emoji)}
                  title={`Send ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
              <button
                type="button"
                className={`emote-btn whisper-toggle-btn ${showWhispers ? 'active' : ''}`}
                onClick={() => setShowWhispers((v) => !v)}
                title="Table whispers"
                aria-label="Open cousin whispers"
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

      {/* Kanakku (കണക്ക്) Score Ledger Modal */}
      {showKanakku && (
        <div className="modal-backdrop" onClick={() => setShowKanakku(false)}>
          <div className="modal-card kanakku-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>
                Kanakku Ledger <span className="malayalam-tag" style={{ fontSize: '0.88rem' }}>കണക്ക്</span>
              </h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowKanakku(false)}
              >
                Close
              </button>
            </div>

            <div className="kanakku-score-head">
              <div className={`kanakku-team team-${myTeam}`}>
                <div className="kanakku-team-name">{myTeamName}</div>
                <div className="kanakku-team-score">
                  {view.matchScores[myTeam]} <span className="muted">/ {view.targetScore}</span>
                </div>
              </div>
              <div className="kanakku-vs">vs</div>
              <div className={`kanakku-team team-${oppTeam}`}>
                <div className="kanakku-team-name">{oppTeamName}</div>
                <div className="kanakku-team-score">
                  {view.matchScores[oppTeam]} <span className="muted">/ {view.targetScore}</span>
                </div>
              </div>
            </div>

            {view.roundHistory.length === 0 ? (
              <p className="muted" style={{ textAlign: 'center', margin: '16px 0 6px' }}>
                Round 1 is underway — each finished hand will be noted here like the veranda notebook.
              </p>
            ) : (
              <table className="rules-table kanakku-table">
                <thead>
                  <tr>
                    <th>R#</th>
                    <th>Bidder</th>
                    <th>Bid</th>
                    <th>തുറുപ്പ്</th>
                    <th>Pts</th>
                    <th>Stake</th>
                  </tr>
                </thead>
                <tbody>
                  {view.roundHistory.map((r) => {
                    const winnerIsUs = r.roundWinnerTeam === myTeam;
                    return (
                      <tr key={r.roundNumber}>
                        <td>{r.roundNumber}</td>
                        <td>{cleanSeatName(view.seats[r.bidderSeat]?.name ?? `S${r.bidderSeat}`)}</td>
                        <td>{r.bid}</td>
                        <td className={SUIT_COLOR[r.trumpSuit] === 'red' ? 'suit-red-text' : ''}>
                          {SUIT_SYMBOL[r.trumpSuit]}
                        </td>
                        <td>
                          {r.teamCardPoints[myTeam]}–{r.teamCardPoints[oppTeam]}
                        </td>
                        <td>
                          <span
                            className={`badge ${winnerIsUs ? 'live' : ''}`}
                            style={{
                              color: winnerIsUs ? '#6ee7b7' : '#fdba74',
                              background: winnerIsUs
                                ? 'rgba(52, 211, 153, 0.16)'
                                : 'rgba(251, 146, 60, 0.16)',
                            }}
                          >
                            {winnerIsUs ? `Us +${r.stake}` : `Them +${r.stake}`}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Table Menu Drawer Modal */}
      {showTableMenu && (
        <div className="modal-backdrop" onClick={() => setShowTableMenu(false)}>
          <div className="modal-card stack" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 400 }}>
            <div className="modal-header" style={{ marginBottom: 4 }}>
              <h2>Veranda Menu</h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowTableMenu(false)}
              >
                Close
              </button>
            </div>

            {/* Atmosphere Mode Picker */}
            <div className="stack" style={{ gap: 6 }}>
              <span className="field-label" style={{ margin: 0 }}>Veranda Atmosphere</span>
              <div className="atmosphere-picker">
                {(
                  [
                    { id: 'lamps', label: '🪔 Lamps' },
                    { id: 'monsoon', label: '🌧️ Monsoon' },
                    { id: 'classic', label: '🌿 Classic' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`btn btn-sm ${atmosphere === item.id ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => handleSetAtmosphere(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              {atmosphere === 'monsoon' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleToggleRainAudio}
                >
                  {rainAudio ? '🌧️ Soft Rain Hush: ON' : '🌧️ Soft Rain Hush: OFF'}
                </button>
              )}
            </div>

            {/* Idle Turn Nudge Alert Timer */}
            <div className="stack" style={{ gap: 6 }}>
              <div className="row-inline" style={{ justifyContent: 'space-between' }}>
                <span className="field-label" style={{ margin: 0 }}>Turn Nudge Alert (3x Flash + Buzz)</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                  onClick={triggerTurnFlashAlert}
                >
                  Test
                </button>
              </div>
              <div className="idle-timer-picker">
                {IDLE_ALERT_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    className={`btn btn-sm ${idleAlertSec === sec ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => handleSetIdleAlertSec(sec)}
                  >
                    {sec === 0 ? 'Off' : `${sec}s`}
                  </button>
                ))}
              </div>
            </div>

            {roomCode && (
              <div className="stack" style={{ alignItems: 'center', textAlign: 'center', padding: '4px 0' }}>
                <div className="row-inline" style={{ justifyContent: 'center' }}>
                  <span className="muted">Room Code:</span>
                  <span className="room-code-badge">{roomCode}</span>
                </div>
                {joinUrl && <QrCodeBox value={joinUrl} label="Table Join QR" />}
              </div>
            )}

            <div className="stack" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setShowTableMenu(false);
                  setShowKanakku(true);
                }}
              >
                📒 Kanakku Score Ledger ({view.roundHistory.length} rounds)
              </button>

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
                onClick={heroic.toggleEnabled}
              >
                {heroic.enabled ? '⚡ Heroic Cut-Ins: ON' : '⚡ Heroic Cut-Ins: OFF'}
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
                  if (roomCode && view.phase !== 'match_over') {
                    setShowLeaveConfirm(true);
                  } else {
                    onLeave();
                  }
                }}
              >
                Leave Table
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mid-Game Leave Confirmation (Failsafe Reminder of Room Code) */}
      {showLeaveConfirm && (
        <div className="modal-backdrop" onClick={() => setShowLeaveConfirm(false)}>
          <div className="modal-card stack" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 380, textAlign: 'center' }}>
            <h2 style={{ margin: 0 }}>Leave Table Mid-Game?</h2>
            <p className="muted" style={{ margin: 0 }}>
              Your seat &amp; cards stay safely reserved. You can jump right back in anytime using Room Code{' '}
              <span className="room-code-badge" style={{ marginLeft: 4 }}>{roomCode}</span>.
            </p>
            <div className="row-inline" style={{ justifyContent: 'center', marginTop: 6 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setShowLeaveConfirm(false)}
              >
                Stay in Game
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  setShowLeaveConfirm(false);
                  onLeave();
                }}
              >
                Leave for Now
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
              {view.lastCompletedTrick.highlight === 'jack_cut' ? ' • Cut the Jack! 👑' : ''}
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

            <h2 style={{ margin: '8px 0 6px', fontSize: '1.36rem' }}>
              {view.phase === 'match_over'
                ? view.winnerTeam === myTeam
                  ? `Poli! ${myTeamName} Won! 🏆`
                  : `${oppTeamName} Took the Match!`
                : view.lastRoundSummary.bidMade
                  ? `Bid of ${view.lastRoundSummary.bid} Made!`
                  : `Bid of ${view.lastRoundSummary.bid} Set!`}
            </h2>

            {roundMomentBadge && (
              <div className="round-moment-laurel">{roundMomentBadge}</div>
            )}

            <p className="muted" style={{ margin: '6px 0 0' }}>
              Bidder: <strong>{cleanSeatName(view.seats[view.lastRoundSummary.bidderSeat].name)}</strong> • തുറുപ്പ്:{' '}
              <strong>
                {view.lastRoundSummary.trumpCard.rank}
                {SUIT_SYMBOL[view.lastRoundSummary.trumpSuit]} ({SUIT_LABEL[view.lastRoundSummary.trumpSuit]})
              </strong>{' '}
              • Stake: <strong>+{view.lastRoundSummary.stake}</strong>
            </p>

            <div className="summary-stat-grid">
              <div className="summary-stat">
                <div style={{ fontSize: '0.76rem', color: myTeam === 0 ? 'var(--team-a)' : 'var(--team-b)', fontWeight: 700 }}>
                  {myTeamName}
                </div>
                <div className="summary-stat-val">{view.lastRoundSummary.teamCardPoints[myTeam]} pts</div>
                <div className="muted" style={{ fontSize: '0.74rem' }}>
                  Match: {view.matchScores[myTeam]} / {view.targetScore}
                </div>
              </div>

              <div className="summary-stat">
                <div style={{ fontSize: '0.76rem', color: oppTeam === 0 ? 'var(--team-a)' : 'var(--team-b)', fontWeight: 700 }}>
                  {oppTeamName}
                </div>
                <div className="summary-stat-val">{view.lastRoundSummary.teamCardPoints[oppTeam]} pts</div>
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
                    const winTeam = view.winnerTeam ?? myTeam;
                    const loseTeam = (1 - winTeam) as 0 | 1;
                    const winName = getTeamDisplayName(view.seats, winTeam);
                    const loseName = getTeamDisplayName(view.seats, loseTeam);
                    const appUrl =
                      typeof window !== 'undefined' ? window.location.origin : 'https://cheettukali.bosdeepak.workers.dev';
                    openWhatsAppShare(
                      buildMatchResultShareText(
                        winName,
                        loseName,
                        view.matchScores[winTeam],
                        view.matchScores[loseTeam],
                        appUrl
                      )
                    );
                  }}
                >
                  Share Result on WhatsApp
                </button>
              )}

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowKanakku(true)}
              >
                📒 Kanakku
              </button>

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
              <div style={{ marginTop: 14 }}>
                <a
                  href={COMMUNITY_LINKS.patreon}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="patreon-quiet-link"
                >
                  ☕ Enjoying the veranda? Support Cheettukali on Patreon
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
