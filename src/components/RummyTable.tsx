import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SUIT_SYMBOL } from '../../shared/cards.js';
import {
  RummyAction,
  RummyCard,
  RummyPlayerView,
} from '../../shared/games/rummy.js';
import { TABLE_EMOTES } from '../../shared/protocol.js';
import { RegionProfile } from '../../shared/regions.js';
import { showBetweenMatchAd } from '../config/ads.js';
import { useHeroicCutIn } from '../hooks/useHeroicCutIn.js';
import { useWakeLock } from '../hooks/useWakeLock.js';
import { EmoteEvent } from '../hooks/useWifiClient.js';
import { buildSavedTableInviteText, openWhatsAppShare } from '../utils/share.js';
import { soundEngine } from '../utils/sound.js';
import { AdSlot } from './AdSlot.js';
import { HeroicCutIn } from './HeroicCutIn.js';
import { PlayingCard } from './PlayingCard.js';
import { QrCodeBox } from './QrCodeBox.js';

interface RummyTableProps {
  view: RummyPlayerView;
  regionProfile: RegionProfile;
  roomCode?: string;
  joinUrl?: string;
  savedTableName?: string;
  isHost?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  emotesBySeat?: Record<number, EmoteEvent>;
  onAction: (action: RummyAction) => void;
  onSendEmote?: (emote: string) => void;
  onReturnToLobby?: () => void;
  onLeave: () => void;
  onShowRules: () => void;
}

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

function meldBadgeLabel(kind: 'pure_sequence' | 'impure_sequence' | 'set'): string {
  if (kind === 'pure_sequence') return 'Pure Seq';
  if (kind === 'impure_sequence') return 'Sequence';
  return 'Set';
}

export const RummyTable: React.FC<RummyTableProps> = ({
  view,
  regionProfile,
  roomCode,
  joinUrl,
  savedTableName,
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
  const [groupMode, setGroupMode] = useState<'grouped' | 'suit'>('grouped');
  const [showTableMenu, setShowTableMenu] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [showDropConfirm, setShowDropConfirm] = useState(false);
  const [showWhispers, setShowWhispers] = useState(false);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [idleAlertSec, setIdleAlertSec] = useState(() => readIdleSec());
  const [turnFlashSeq, setTurnFlashSeq] = useState(0);
  const [showTurnFlash, setShowTurnFlash] = useState(false);
  const [activityTick, setActivityTick] = useState(0);

  useWakeLock(view.phase !== 'round_over');
  const heroic = useHeroicCutIn(view.roundNumber);

  const isMyTurn = view.phase !== 'round_over' && view.currentSeat === view.viewerSeat;
  const canDraw = isMyTurn && view.phase === 'drawing';
  const canDiscard = isMyTurn && view.phase === 'discarding';
  const winningSet = useMemo(() => new Set(view.winningDiscardIds), [view.winningDiscardIds]);

  const prevWinnerRef = useRef<number | null>(null);
  useEffect(() => {
    if (view.phase === 'round_over' && view.winnerSeat !== null && prevWinnerRef.current !== view.winnerSeat) {
      if (view.winnerSeat === view.viewerSeat) {
        soundEngine.playMatchWin();
        heroic.triggerMoment(`rummy-win-r${view.roundNumber}`, {
          style: 'slash-gold',
          kicker: 'VALID SHOW • 0 PTS',
          headline: 'RUMMY DECLARE!',
          subline: 'Pure Sequence + Melds complete!',
          emblem: '👑',
        });
      }
    }
    prevWinnerRef.current = view.winnerSeat;
  }, [view.phase, view.winnerSeat, view.viewerSeat, view.roundNumber, heroic.triggerMoment]);

  useEffect(() => {
    if (!canDiscard) {
      setSelectedCardId(null);
    }
  }, [canDiscard, view.myHand.length]);

  useEffect(() => {
    if (!showTurnFlash) return;
    const t = window.setTimeout(() => setShowTurnFlash(false), 1350);
    return () => window.clearTimeout(t);
  }, [showTurnFlash, turnFlashSeq]);

  useEffect(() => {
    if (!isMyTurn || idleAlertSec <= 0) {
      setShowTurnFlash(false);
      return;
    }
    const id = window.setInterval(() => {
      soundEngine.playTurnNudgeAlert();
      setTurnFlashSeq((s) => s + 1);
      setShowTurnFlash(true);
    }, idleAlertSec * 1000);
    return () => window.clearInterval(id);
  }, [isMyTurn, idleAlertSec, view.phase, view.myHand.length, activityTick]);

  const selectedCard = selectedCardId
    ? view.myHand.find((c) => c.id === selectedCardId) ?? null
    : null;
  const isBlockedOpenDiscard = Boolean(
    selectedCard && view.drawnFromOpenCardId && selectedCard.id === view.drawnFromOpenCardId
  );
  const canDeclareSelected = Boolean(selectedCard && winningSet.has(selectedCard.id));

  const handleCardTap = (card: RummyCard) => {
    setActivityTick((t) => t + 1);
    setShowTurnFlash(false);
    if (!canDiscard) return;
    if (selectedCardId === card.id) {
      if (winningSet.has(card.id)) {
        soundEngine.playTrumpReveal();
        onAction({ type: 'declare', cardId: card.id });
      } else if (!view.drawnFromOpenCardId || card.id !== view.drawnFromOpenCardId) {
        soundEngine.playCardSnap();
        onAction({ type: 'discard', cardId: card.id });
      }
      setSelectedCardId(null);
    } else {
      soundEngine.playCardSelect();
      setSelectedCardId(card.id);
    }
  };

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
  const ev = view.myEvaluation;

  const renderCardButton = (card: RummyCard) => {
    const isWild = !card.isPrintedJoker && card.rank === view.wildJokerRank;
    const isWinDiscard = canDiscard && winningSet.has(card.id);
    const isSameOpen = canDiscard && view.drawnFromOpenCardId === card.id;
    return (
      <div key={card.id} className={`rummy-card-wrap ${isWinDiscard ? 'is-win-discard' : ''}`}>
        <PlayingCard
          card={card}
          size="sm"
          showPoints={false}
          isPrintedJoker={Boolean(card.isPrintedJoker)}
          isWildJoker={isWild}
          playable={canDiscard}
          selected={selectedCardId === card.id}
          disabled={isSameOpen && !isWinDiscard}
          onClick={() => handleCardTap(card)}
        />
      </div>
    );
  };

  return (
    <div className="table-screen atmosphere-lamps">
      <HeroicCutIn moment={heroic.moment} />
      {showTurnFlash && (
        <div key={turnFlashSeq} className="turn-flash-overlay" role="alert" aria-live="assertive">
          <div className="turn-flash-badge">
            <span>🃏 Your Turn — Rummy!</span>
          </div>
        </div>
      )}

      <header className="table-topbar">
        <div className="score-strip">
          <span className="contract-pill">
            🃏 {regionProfile.gameLabels.rummy?.shortName ?? 'Rummy'} • R{view.roundNumber}
          </span>
          <span className="status-pill" style={{ padding: '4px 9px' }}>
            Wild: <strong>{view.wildJokerRank}★</strong>
          </span>
          <span className="status-pill" style={{ padding: '4px 9px' }}>
            Pts: <strong>{mySeat?.totalPoints ?? 0}</strong>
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
          <button
            type="button"
            className="btn btn-secondary btn-sm icon-btn"
            onClick={() => setMuted(soundEngine.toggleMute())}
            aria-label={muted ? 'Unmute' : 'Mute'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowTableMenu(true)}>
            ⋯ Menu
          </button>
        </div>
      </header>

      {/* Main Rummy Felt */}
      <main className="rummy-arena">
        {/* Opponents Strip */}
        <div className="donkey-opponents-row">
          {otherSeats.map((info) => {
            const active = view.phase !== 'round_over' && view.currentSeat === info.seat;
            const emote = emotesBySeat[info.seat];
            return (
              <div key={info.seat} className="table-seat">
                <div className={`seat-badge ${active ? 'active-turn' : ''} ${info.dropped ? 'seat-dropped' : ''}`}>
                  {emote && (
                    <div className={`emote-bubble ${emote.emote.length > 3 ? 'whisper-pill' : ''}`}>
                      {emote.emote}
                    </div>
                  )}
                  <div className="seat-name">{info.name}</div>
                  <div className="seat-meta-row">
                    {info.dropped ? (
                      <span style={{ color: '#fca5a5', fontWeight: 700 }}>Dropped</span>
                    ) : (
                      <span>{info.cardCount} cards</span>
                    )}
                    <span>• {info.totalPoints}p</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Center Rummy Piles: Wild Joker + Closed Deck + Open Discard + Finish Slot */}
        <div className="rummy-center-piles">
          {/* Wild Joker + Closed Stock */}
          <div className="rummy-pile-col">
            <button
              type="button"
              className={`rummy-pile-btn ${canDraw ? 'is-actionable' : ''}`}
              disabled={!canDraw}
              onClick={() => {
                soundEngine.playCardSnap();
                onAction({ type: 'draw_closed' });
              }}
              aria-label={`Draw from Closed Deck (${view.stockCount} cards remaining)`}
            >
              <div className="rummy-wild-under" aria-hidden="true">
                <PlayingCard
                  card={view.wildJokerCard}
                  size="xs"
                  showPoints={false}
                  isPrintedJoker={Boolean(view.wildJokerCard.isPrintedJoker)}
                  isWildJoker
                />
              </div>
              <PlayingCard faceDown size="sm" />
            </button>
            <div className="rummy-pile-caption">
              <strong>Closed</strong> ({view.stockCount})
            </div>
          </div>

          {/* Open Discard Pile */}
          <div className="rummy-pile-col">
            <button
              type="button"
              className={`rummy-pile-btn ${canDraw && view.topDiscard ? 'is-actionable' : ''}`}
              disabled={!canDraw || !view.topDiscard}
              onClick={() => {
                soundEngine.playCardSnap();
                onAction({ type: 'draw_open' });
              }}
              aria-label="Pick top card from Open Discard Pile"
            >
              {view.topDiscard ? (
                <PlayingCard
                  card={view.topDiscard}
                  size="sm"
                  showPoints={false}
                  isPrintedJoker={Boolean(view.topDiscard.isPrintedJoker)}
                  isWildJoker={
                    !view.topDiscard.isPrintedJoker && view.topDiscard.rank === view.wildJokerRank
                  }
                />
              ) : (
                <div className="rummy-empty-slot">Empty</div>
              )}
            </button>
            <div className="rummy-pile-caption">
              <strong>Open Pile</strong> ({view.discardCount})
            </div>
          </div>

          {/* Finish / Declare Slot */}
          <div className="rummy-pile-col">
            <button
              type="button"
              className={`rummy-finish-slot ${canDiscard && view.winningDiscardIds.length > 0 ? 'can-declare' : ''}`}
              disabled={!canDiscard || view.winningDiscardIds.length === 0}
              onClick={() => {
                const targetId =
                  selectedCard && winningSet.has(selectedCard.id)
                    ? selectedCard.id
                    : view.winningDiscardIds[0];
                if (targetId) {
                  soundEngine.playTrumpReveal();
                  onAction({ type: 'declare', cardId: targetId });
                }
              }}
            >
              <span>🏆</span>
              <span style={{ fontSize: '0.68rem', fontWeight: 800 }}>
                {canDiscard && view.winningDiscardIds.length > 0 ? 'DECLARE!' : 'FINISH'}
              </span>
            </button>
            <div className="rummy-pile-caption">
              <strong>Show Slot</strong>
            </div>
          </div>
        </div>
      </main>

      {/* Action & Live Hand Validation Strip */}
      <section className="action-strip">
        <div className={`status-banner ${isMyTurn ? 'my-turn' : ''}`}>{view.statusMessage}</div>

        {/* Live Indian Rummy Meld Progress Badges */}
        <div className="rummy-status-pills">
          <span className={`rummy-check-pill ${ev.hasPureSequence ? 'ok' : ''}`}>
            {ev.hasPureSequence ? '✓' : '○'} Pure Seq
          </span>
          <span className={`rummy-check-pill ${ev.sequenceCount >= 2 ? 'ok' : ''}`}>
            {ev.sequenceCount >= 2 ? '✓' : '○'} 2nd Seq
          </span>
          <span className={`rummy-check-pill ${ev.points === 0 ? 'ok' : ''}`}>
            Hand: {ev.points} pts
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ padding: '4px 10px', fontSize: '0.72rem' }}
            onClick={() => setGroupMode((m) => (m === 'grouped' ? 'suit' : 'grouped'))}
          >
            {groupMode === 'grouped' ? 'Auto-Grouped' : 'Sorted by Suit'}
          </button>
          {view.canDrop && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ padding: '4px 10px', fontSize: '0.72rem', color: '#fca5a5' }}
              onClick={() => setShowDropConfirm(true)}
            >
              Drop ({view.dropCost}p)
            </button>
          )}
        </div>

        {/* Contextual Discard / Declare Bar */}
        {canDiscard && selectedCard && (
          <div className="confirm-play-bar">
            {canDeclareSelected && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  soundEngine.playTrumpReveal();
                  onAction({ type: 'declare', cardId: selectedCard.id });
                  setSelectedCardId(null);
                }}
              >
                🏆 Declare Show (Discard {selectedCard.isPrintedJoker ? 'JK' : `${selectedCard.rank}${SUIT_SYMBOL[selectedCard.suit]}`})
              </button>
            )}
            <button
              type="button"
              className={canDeclareSelected ? 'btn btn-secondary btn-sm' : 'btn btn-primary'}
              disabled={isBlockedOpenDiscard}
              onClick={() => {
                soundEngine.playCardSnap();
                onAction({ type: 'discard', cardId: selectedCard.id });
                setSelectedCardId(null);
              }}
            >
              {isBlockedOpenDiscard
                ? 'Pick another card to discard'
                : `Discard ${selectedCard.isPrintedJoker ? 'JK' : `${selectedCard.rank}${SUIT_SYMBOL[selectedCard.suit]}`}`}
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

      {/* Player Hand Dock (Auto-Grouped Melds or Sorted by Suit) */}
      <footer className="hand-dock rummy-hand-dock">
        <div className="hand-meta-row">
          <span style={{ fontWeight: 700, fontSize: '0.82rem' }}>
            {mySeat?.name ?? 'You'} ({view.myHand.length} cards)
            {myEmote ? <span style={{ marginLeft: 8 }}>{myEmote.emote}</span> : null}
          </span>
          {onSendEmote && (
            <div className="emote-bar">
              {TABLE_EMOTES.slice(0, 4).map((em) => (
                <button key={em} type="button" className="emote-btn" onClick={() => onSendEmote(em)}>
                  {em}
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

        {showWhispers && onSendEmote && (
          <div className="whisper-picker-tray">
            {regionProfile.whispers.map((line) => (
              <button
                key={line}
                type="button"
                className="whisper-chip-btn"
                onClick={() => {
                  onSendEmote(line);
                  setShowWhispers(false);
                }}
              >
                {line}
              </button>
            ))}
          </div>
        )}

        {groupMode === 'grouped' ? (
          <div className="rummy-meld-scroller">
            {ev.melds.map((meld, idx) => (
              <div key={`meld-${idx}`} className={`rummy-meld-group kind-${meld.kind}`}>
                <span className="rummy-meld-tag">{meldBadgeLabel(meld.kind)}</span>
                <div className="rummy-meld-cards">{meld.cards.map(renderCardButton)}</div>
              </div>
            ))}
            {ev.deadwood.length > 0 && (
              <div className="rummy-meld-group kind-deadwood">
                <span className="rummy-meld-tag">Ungrouped</span>
                <div className="rummy-meld-cards">{ev.deadwood.map(renderCardButton)}</div>
              </div>
            )}
          </div>
        ) : (
          <div className="rummy-meld-scroller">
            <div className="rummy-meld-cards">{view.myHand.map(renderCardButton)}</div>
          </div>
        )}
      </footer>

      {/* Round-Over Meld Breakdown & Cumulative Scoreboard */}
      {view.phase === 'round_over' && (
        <div className="modal-backdrop">
          <div className="modal-card stack" style={{ maxWidth: 540 }}>
            <h2 style={{ margin: 0, fontFamily: 'Georgia, serif', color: 'var(--kasavu-gold-bright)' }}>
              🏆 Round {view.roundNumber} Complete
            </h2>
            <p className="muted" style={{ margin: 0 }}>{view.statusMessage}</p>

            <div className="stack" style={{ gap: 8, maxHeight: '44vh', overflowY: 'auto' }}>
              {[...view.roundBreakdown]
                .sort((a, b) => a.totalPoints - b.totalPoints)
                .map((row) => (
                  <div key={row.seat} className="rummy-score-row">
                    <div className="row-inline" style={{ justifyContent: 'space-between', width: '100%' }}>
                      <strong>
                        {row.isWinner ? '👑 ' : ''}
                        {row.name}
                      </strong>
                      <span>
                        <strong style={{ color: row.isWinner ? '#6ee7b7' : 'var(--kasavu-gold-bright)' }}>
                          +{row.deltaPoints}p
                        </strong>{' '}
                        <span className="muted">(Total: {row.totalPoints}p)</span>
                      </span>
                    </div>
                    <div className="muted" style={{ fontSize: '0.74rem' }}>
                      {row.dropped
                        ? 'Dropped early'
                        : `${row.evaluation.melds.length} meld${row.evaluation.melds.length === 1 ? '' : 's'} • ${row.evaluation.hasPureSequence ? 'Pure Seq ✓' : 'No Pure Seq'}`}
                    </div>
                  </div>
                ))}
            </div>

            <AdSlot placement="roundSummary" compact />

            <div className="row-inline" style={{ flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={() => showBetweenMatchAd(() => onAction({ type: 'next_round' }))}
              >
                Deal Next Round
              </button>
              {isHost && onReturnToLobby && (
                <button type="button" className="btn btn-secondary" onClick={onReturnToLobby}>
                  Lobby
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={() => setShowLeaveConfirm(true)}>
                Home
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drop Confirmation */}
      {showDropConfirm && (
        <div className="modal-backdrop" onClick={() => setShowDropConfirm(false)}>
          <div className="modal-card stack" style={{ maxWidth: 360 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: 0, color: 'var(--kasavu-gold-bright)', fontFamily: 'Georgia, serif' }}>
              Drop This Round?
            </h3>
            <p className="muted" style={{ margin: 0, fontSize: '0.86rem' }}>
              Dropping now adds <strong>{view.dropCost} penalty points</strong> instead of risking up to 80 points.
            </p>
            <div className="row-inline">
              <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setShowDropConfirm(false)}>
                Keep Playing
              </button>
              <button
                type="button"
                className="btn btn-danger"
                style={{ flex: 1 }}
                onClick={() => {
                  setShowDropConfirm(false);
                  onAction({ type: 'drop' });
                }}
              >
                Drop ({view.dropCost}p)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table Menu */}
      {showTableMenu && (
        <div className="modal-backdrop" onClick={() => setShowTableMenu(false)}>
          <div className="modal-card stack" style={{ maxWidth: 400 }} onClick={(e) => e.stopPropagation()}>
            <div className="row-inline" style={{ justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, color: 'var(--kasavu-gold-bright)', fontFamily: 'Georgia, serif' }}>
                Rummy Table Menu
              </h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowTableMenu(false)}>
                Close
              </button>
            </div>

            {roomCode && joinUrl && (
              <div className="stack" style={{ alignItems: 'center', textAlign: 'center', padding: 12, borderRadius: 12, background: 'rgba(14,61,43,0.45)', border: '1px solid rgba(232,190,87,0.3)' }}>
                <div className="room-code-badge" style={{ fontSize: '1.1rem' }}>{savedTableName ?? `Room ${roomCode}`}</div>
                <QrCodeBox value={joinUrl} label="Rummy Room QR" />
                <button
                  type="button"
                  className="btn btn-whatsapp btn-sm"
                  style={{ width: '100%' }}
                  onClick={() => openWhatsAppShare(savedTableName
                    ? buildSavedTableInviteText(savedTableName, '13-Card Indian Rummy', joinUrl)
                    : `🃏 Join my 13-Card Indian Rummy table on Turup! Code: ${roomCode}\n${joinUrl}`)}
                >
                  Share on WhatsApp
                </button>
              </div>
            )}

            <div className="stack" style={{ gap: 6 }}>
              <span className="field-label" style={{ margin: 0 }}>Idle Turn Flash Alert</span>
              <div className="row-inline" style={{ flexWrap: 'wrap', gap: 6 }}>
                {IDLE_ALERT_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    className={`btn btn-sm ${idleAlertSec === sec ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => {
                      setIdleAlertSec(sec);
                      try {
                        localStorage.setItem(IDLE_ALERT_SEC_KEY, String(sec));
                      } catch {
                        // ignore
                      }
                    }}
                  >
                    {sec === 0 ? 'Off' : `${sec}s`}
                  </button>
                ))}
              </div>
            </div>

            <button type="button" className="btn btn-secondary" onClick={() => { setShowTableMenu(false); onShowRules(); }}>
              Rummy Rules &amp; Scoring
            </button>
            <button type="button" className="btn btn-danger" onClick={() => { setShowTableMenu(false); setShowLeaveConfirm(true); }}>
              Leave Table
            </button>
          </div>
        </div>
      )}

      {showLeaveConfirm && (
        <div className="modal-backdrop" onClick={() => setShowLeaveConfirm(false)}>
          <div className="modal-card stack" style={{ maxWidth: 360 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: 0, color: 'var(--kasavu-gold-bright)', fontFamily: 'Georgia, serif' }}>Leave Rummy Table?</h3>
            <p className="muted" style={{ margin: 0, fontSize: '0.86rem' }}>
              {roomCode
                ? `Your seat stays reserved — rejoin anytime with Room Code ${roomCode}.`
                : 'Your current offline round will end.'}
            </p>
            <div className="row-inline">
              <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setShowLeaveConfirm(false)}>
                Stay
              </button>
              <button type="button" className="btn btn-danger" style={{ flex: 1 }} onClick={() => { setShowLeaveConfirm(false); onLeave(); }}>
                Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
