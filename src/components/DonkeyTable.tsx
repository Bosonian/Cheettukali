import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card, SUIT_COLOR, SUIT_LABEL, SUIT_SYMBOL } from '../../shared/cards.js';
import { DonkeyAction, DonkeyPlayerView } from '../../shared/games/donkey.js';
import { TABLE_EMOTES } from '../../shared/protocol.js';
import { RegionProfile } from '../../shared/regions.js';
import { showBetweenMatchAd } from '../config/ads.js';
import { COMMUNITY_LINKS } from '../config/community.js';
import { useHeroicCutIn } from '../hooks/useHeroicCutIn.js';
import { useWakeLock } from '../hooks/useWakeLock.js';
import { EmoteEvent } from '../hooks/useWifiClient.js';
import { openWhatsAppShare } from '../utils/share.js';
import { soundEngine } from '../utils/sound.js';
import { AdSlot } from './AdSlot.js';
import { HEROIC_LINES, HeroicCutIn, pickRotatingLine } from './HeroicCutIn.js';
import { PlayingCard } from './PlayingCard.js';
import { QrCodeBox } from './QrCodeBox.js';

interface DonkeyTableProps {
  view: DonkeyPlayerView;
  regionProfile: RegionProfile;
  roomCode?: string;
  joinUrl?: string;
  isHost?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  emotesBySeat?: Record<number, EmoteEvent>;
  onAction: (action: DonkeyAction) => void;
  onSendEmote?: (emote: string) => void;
  onReturnToLobby?: () => void;
  onLeave: () => void;
  onShowRules: () => void;
}

type AtmosphereMode = 'lamps' | 'monsoon' | 'classic';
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

function isPhraseReaction(text: string): boolean {
  return text.length > 3;
}

export const DonkeyTable: React.FC<DonkeyTableProps> = ({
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

  useWakeLock(view.phase === 'playing');
  const heroic = useHeroicCutIn(view.roundNumber);

  useEffect(() => {
    if (atmosphere === 'monsoon' && rainAudio && !muted) {
      soundEngine.startRainLoop();
    } else {
      soundEngine.stopRainLoop();
    }
    return () => soundEngine.stopRainLoop();
  }, [atmosphere, rainAudio, muted]);

  const isMyTurn = view.phase === 'playing' && view.currentSeat === view.viewerSeat && !view.pendingResolution;
  const legalSet = useMemo(() => new Set(view.legalCardIds), [view.legalCardIds]);

  useEffect(() => {
    if (!isMyTurn) {
      setSelectedCardId(null);
      return;
    }
    if (selectedCardId && !legalSet.has(selectedCardId)) {
      setSelectedCardId(null);
    }
  }, [isMyTurn, selectedCardId, legalSet]);

  const prevTrickLenRef = useRef(view.currentTrick.length);
  const prevMyTurnRef = useRef(false);
  const prevResOutcomeRef = useRef<string | null>(null);

  useEffect(() => {
    if (view.currentTrick.length > prevTrickLenRef.current) {
      soundEngine.playCardSnap();
    }
    prevTrickLenRef.current = view.currentTrick.length;
  }, [view.currentTrick.length]);

  useEffect(() => {
    if (isMyTurn && !prevMyTurnRef.current) {
      soundEngine.playYourTurnChime();
    }
    prevMyTurnRef.current = isMyTurn;
  }, [isMyTurn]);

  useEffect(() => {
    const res = view.pendingResolution;
    const outcome = res?.outcome ?? null;
    if (outcome === 'vettu' && prevResOutcomeRef.current !== 'vettu' && res) {
      soundEngine.playJackCutAccent();
      if (res.cardsPickedUp >= 3) {
        const attacker = res.vettuBySeat !== undefined ? view.seats[res.vettuBySeat]?.name ?? 'Someone' : 'Someone';
        const victim = view.seats[res.affectedSeat]?.name ?? 'Someone';
        heroic.triggerMoment('vettu_strike', {
          style: 'crimson-impact',
          kicker: `KAZHUTHA VETTU • +${res.cardsPickedUp} CARDS`,
          headline: pickRotatingLine(HEROIC_LINES.vettuStrike, view.roundNumber + view.trickNumber),
          subline: `${attacker} struck ${victim}!`,
          emblem: '💥',
        });
      }
    }
    prevResOutcomeRef.current = outcome;
  }, [view.pendingResolution, view.roundNumber, view.trickNumber, view.seats, heroic.triggerMoment]);

  useEffect(() => {
    const firstSafe = view.seats.find((s) => s.safeRank === 1);
    if (firstSafe && view.phase === 'playing') {
      heroic.triggerMoment('first_escape', {
        style: 'emerald-wind',
        kicker: 'FIRST TO ESCAPE #1',
        headline: pickRotatingLine(HEROIC_LINES.firstEscape, view.roundNumber),
        subline: `${firstSafe.name} is completely SAFE!`,
        emblem: '✨',
      });
    }
  }, [view.seats, view.phase, view.roundNumber, heroic.triggerMoment]);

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
    if (!isMyTurn || idleAlertSec <= 0) {
      setShowTurnFlash(false);
      return;
    }
    const id = window.setInterval(triggerTurnFlashAlert, idleAlertSec * 1000);
    return () => window.clearInterval(id);
  }, [isMyTurn, idleAlertSec, view.trickNumber, view.currentTrick.length, activityTick]);

  const confirmPlay = (card: Card) => {
    setSelectedCardId(null);
    onAction({ type: 'play_card', cardId: card.id });
  };

  const handleCardTap = (card: Card) => {
    setActivityTick((t) => t + 1);
    setShowTurnFlash(false);
    if (selectedCardId === card.id) {
      confirmPlay(card);
    } else {
      soundEngine.playCardSelect();
      setSelectedCardId(card.id);
    }
  };

  const selectedCard = selectedCardId
    ? view.myHand.find((c) => c.id === selectedCardId) ?? null
    : null;

  // Order other players counter-clockwise starting after viewerSeat
  const otherSeats = useMemo(() => {
    const total = view.seats.length;
    const list = [];
    for (let offset = 1; offset < total; offset++) {
      list.push(view.seats[(view.viewerSeat + offset) % total]);
    }
    return list;
  }, [view.seats, view.viewerSeat]);

  const mySeat = view.seats[view.viewerSeat];
  const myEmote = emotesBySeat[view.viewerSeat];
  const isVettuCard = Boolean(selectedCard && view.ledSuit && selectedCard.suit !== view.ledSuit);

  return (
    <div className={`table-screen atmosphere-${atmosphere}`}>
      <HeroicCutIn moment={heroic.moment} />
      {showTurnFlash && (
        <div key={turnFlashSeq} className="turn-flash-overlay" role="alert" aria-live="assertive">
          <div className="turn-flash-badge">
            <span>🫏 Your Turn!</span>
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
          <span className="contract-pill">
            🫏 {regionProfile.gameLabels.donkey?.shortName ?? 'Bhabhi'} • R{view.roundNumber} • T{view.trickNumber}
          </span>
          <span className="status-pill" style={{ padding: '4px 9px' }}>
            Thrown: {view.discardedCount}/52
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
            title={muted ? 'Unmute' : 'Mute'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowTableMenu(true)}>
            ⋯ Menu
          </button>
        </div>
      </header>

      {/* Main Arena: Opponents Ring + Center Trick Mat */}
      <main className="donkey-arena">
        <div className="donkey-opponents-row">
          {otherSeats.map((info) => {
            const isActive = view.phase === 'playing' && view.currentSeat === info.seat && !view.pendingResolution;
            const emote = emotesBySeat[info.seat];
            return (
              <div key={info.seat} className="table-seat">
                <div className={`seat-badge ${isActive ? 'active-turn' : ''} ${info.isSafe ? 'seat-safe' : ''}`}>
                  {emote && (
                    <div className={`emote-bubble ${isPhraseReaction(emote.emote) ? 'whisper-pill' : ''}`}>
                      {emote.emote}
                    </div>
                  )}
                  <div className="seat-name">{info.name}</div>
                  <div className="seat-meta-row">
                    {info.isSafe ? (
                      <span style={{ color: '#6ee7b7', fontWeight: 800 }}>✓ Safe #{info.safeRank}</span>
                    ) : (
                      <span>{info.cardCount} cards</span>
                    )}
                    {info.donkeyCount > 0 && (
                      <span title="Kazhutha count">• 🫏{info.donkeyCount}</span>
                    )}
                    {!info.connected && !info.isBot && <span style={{ color: '#fca5a5' }}>• Offline</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="donkey-center-mat">
          {view.ledSuit && !view.pendingResolution && (
            <div className="donkey-led-bar">
              Led Suit:{' '}
              <strong className={SUIT_COLOR[view.ledSuit] === 'red' ? 'suit-red-text' : ''}>
                {SUIT_SYMBOL[view.ledSuit]} {SUIT_LABEL[view.ledSuit]}
              </strong>
            </div>
          )}

          {view.pendingResolution && (
            <div className={`donkey-outcome-pill ${view.pendingResolution.outcome}`}>
              {view.pendingResolution.outcome === 'vettu'
                ? `VETTU! 🫏 ${view.seats[view.pendingResolution.affectedSeat]?.name} picks up +${view.pendingResolution.cardsPickedUp}!`
                : 'Clean Trick — Discarded!'}
            </div>
          )}

          <div className="donkey-trick-cards">
            {view.currentTrick.length === 0 ? (
              <div className="muted" style={{ fontSize: '0.84rem' }}>
                {view.mustPlayAceOfSpades
                  ? 'Lead Trick 1 with the Ace of Spades (A♠)!'
                  : 'Waiting for lead card...'}
              </div>
            ) : (
              view.currentTrick.map((play) => (
                <div key={`${play.seat}-${play.card.id}`} className="donkey-played-item fly-from-bottom">
                  <PlayingCard
                    card={play.card}
                    size="sm"
                    showPoints={false}
                    isWinner={
                      play.isVettu ||
                      (view.pendingResolution?.affectedSeat === play.seat &&
                        view.pendingResolution.outcome === 'clean')
                    }
                  />
                  <span className="donkey-played-name">
                    {view.seats[play.seat]?.name}
                    {play.isVettu ? ' ⚡' : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </main>

      {/* Action Strip */}
      <section className="action-strip">
        <div className={`status-banner ${isMyTurn ? 'my-turn' : ''}`}>{view.statusMessage}</div>

        {selectedCard && isMyTurn && (
          <div className="confirm-play-bar">
            <button
              type="button"
              className={`btn ${isVettuCard ? 'reveal-trump-btn' : 'btn-primary'}`}
              onClick={() => confirmPlay(selectedCard)}
            >
              {isVettuCard
                ? `VETTU! Hit with ${selectedCard.rank}${SUIT_SYMBOL[selectedCard.suit]}`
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
      </section>

      {/* Hand Dock */}
      <footer className={`hand-dock ${isMyTurn ? 'my-turn-glow' : ''}`}>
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
            <span className="badge">
              {mySeat.isSafe ? `✓ Safe #${mySeat.safeRank}` : `${view.myHand.length} cards`}
            </span>
            {mySeat.donkeyCount > 0 && <span className="badge">🫏 {mySeat.donkeyCount}</span>}
            {myEmote && <span className="self-whisper-tag">{myEmote.emote}</span>}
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

        {mySeat.isSafe ? (
          <div style={{ padding: '14px 8px', color: '#6ee7b7', fontWeight: 700, fontSize: '0.92rem' }}>
            ✓ You escaped SAFE (#{mySeat.safeRank})! Watch the other cousins battle to avoid Kazhutha!
          </div>
        ) : (
          <div className="hand-fan donkey-hand-fan">
            {view.myHand.map((card, index) => {
              const count = view.myHand.length;
              const center = (count - 1) / 2;
              const offset = index - center;
              const angle = Math.max(-9, Math.min(9, offset * (count > 10 ? 1.2 : 2.1)));
              const archY = Math.round(Math.abs(offset) * Math.abs(offset) * (count > 10 ? 0.35 : 0.9));
              const isLegal = legalSet.has(card.id);
              const canTap = isMyTurn && isLegal;
              const isSelected = selectedCardId === card.id;
              const dimmed = isMyTurn && !isLegal;

              return (
                <div
                  key={card.id}
                  className={`hand-card-wrap ${isSelected ? 'is-selected' : ''}`}
                  style={
                    {
                      '--fan-angle': `${angle}deg`,
                      '--fan-y': `${archY}px`,
                      marginLeft: index === 0 ? 0 : count > 12 ? -28 : count > 9 ? -22 : -14,
                    } as React.CSSProperties
                  }
                >
                  <PlayingCard
                    card={card}
                    playable={canTap}
                    selected={isSelected}
                    disabled={dimmed}
                    showPoints={false}
                    onClick={() => handleCardTap(card)}
                  />
                </div>
              );
            })}
          </div>
        )}
      </footer>

      {/* Table Menu */}
      {showTableMenu && (
        <div className="modal-backdrop" onClick={() => setShowTableMenu(false)}>
          <div className="modal-card stack" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 400 }}>
            <div className="modal-header" style={{ marginBottom: 4 }}>
              <h2>Veranda Menu</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowTableMenu(false)}>
                Close
              </button>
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
                <button type="button" className="btn btn-secondary btn-sm" style={{ padding: '3px 8px', fontSize: '0.72rem' }} onClick={triggerTurnFlashAlert}>
                  Test
                </button>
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

            <button type="button" className="btn btn-secondary" onClick={heroic.toggleEnabled}>
              {heroic.enabled ? '⚡ Heroic Cut-Ins: ON' : '⚡ Heroic Cut-Ins: OFF'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => { setShowTableMenu(false); onShowRules(); }}>
              ? How to Play Kazhutha (Donkey)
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
                if (roomCode && view.phase === 'playing') setShowLeaveConfirm(true);
                else onLeave();
              }}
            >
              Leave Table
            </button>
          </div>
        </div>
      )}

      {/* Mid-Game Leave Confirmation */}
      {showLeaveConfirm && (
        <div className="modal-backdrop" onClick={() => setShowLeaveConfirm(false)}>
          <div className="modal-card stack" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 380, textAlign: 'center' }}>
            <h2 style={{ margin: 0 }}>Leave Table Mid-Game?</h2>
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

      {/* Round Over Overlay */}
      {view.phase === 'round_over' && view.lastRoundSummary && (
        <div className="modal-backdrop">
          <div className="modal-card stack" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '2.5rem' }}>🫏</div>
            <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--kasavu-gold)', letterSpacing: '0.08em' }}>
              ROUND {view.lastRoundSummary.roundNumber} COMPLETE
            </div>
            <h2 style={{ margin: '2px 0' }}>
              {view.seats[view.lastRoundSummary.donkeySeat]?.name} is the Kazhutha!
            </h2>

            <div className="stack" style={{ gap: 6, marginTop: 6 }}>
              {view.seats
                .slice()
                .sort((a, b) => a.donkeyCount - b.donkeyCount)
                .map((s) => (
                  <div key={s.seat} className="open-room-card" style={{ padding: '8px 12px' }}>
                    <strong>
                      {s.name}
                      {s.seat === view.lastRoundSummary?.donkeySeat ? ' 🫏' : ' ✓'}
                    </strong>
                    <span className="badge">
                      {s.donkeyCount} Donkey{s.donkeyCount === 1 ? '' : 's'}
                    </span>
                  </div>
                ))}
            </div>

            <div className="row-inline" style={{ justifyContent: 'center', flexWrap: 'wrap', marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => showBetweenMatchAd(() => onAction({ type: 'next_round' }))}
              >
                Deal Round {view.roundNumber + 1}
              </button>
              <button
                type="button"
                className="btn btn-whatsapp"
                onClick={() => {
                  const donkeyName = view.seats[view.lastRoundSummary!.donkeySeat]?.name ?? 'Someone';
                  const url = typeof window !== 'undefined' ? window.location.origin : 'https://cheettukali.bosdeepak.workers.dev';
                  openWhatsAppShare(
                    `🫏 Ha! ${donkeyName} became the Kazhutha (Donkey) in Round ${view.roundNumber} on Cheettukali!\n☕ Join the veranda:\n${url}`
                  );
                }}
              >
                Share on WhatsApp
              </button>
              {isHost && onReturnToLobby && (
                <button type="button" className="btn btn-secondary" onClick={onReturnToLobby}>
                  Lobby
                </button>
              )}
            </div>

            <AdSlot placement="roundSummary" compact />

            {COMMUNITY_LINKS.patreon && (
              <a href={COMMUNITY_LINKS.patreon} target="_blank" rel="noopener noreferrer" className="patreon-quiet-link">
                ☕ Support Cheettukali on Patreon
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
