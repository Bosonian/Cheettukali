import React, { useEffect, useState } from 'react';
import { SUIT_COLOR, SUIT_LABEL, SUIT_SYMBOL } from '../../shared/cards.js';
import {
  MAX_BID,
  PublicSeatInfo,
  TwentyEightAction,
  TwentyEightPlayerView,
  getTeamForSeat,
} from '../../shared/games/twentyEight.js';
import { EmoteEvent } from '../hooks/useWifiClient.js';
import { PlayingCard } from './PlayingCard.js';

interface TwentyEightTableProps {
  view: TwentyEightPlayerView;
  roomCode?: string;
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

export const TwentyEightTable: React.FC<TwentyEightTableProps> = ({
  view,
  roomCode,
  isHost = false,
  emotesBySeat = {},
  onAction,
  onSendEmote,
  onReturnToLobby,
  onLeave,
  onShowRules,
}) => {
  const [bidValue, setBidValue] = useState<number>(view.minAllowedBid);
  const [showLastTrick, setShowLastTrick] = useState(false);

  useEffect(() => {
    setBidValue((prev) => Math.max(view.minAllowedBid, Math.min(MAX_BID, prev)));
  }, [view.minAllowedBid, view.roundNumber]);

  const getRelPos = (seat: number): RelativePos => {
    const offset = (seat - view.viewerSeat + 4) % 4;
    return REL_POS_MAP[offset];
  };

  const myTeam = getTeamForSeat(view.viewerSeat);
  const oppTeam = (1 - myTeam) as 0 | 1;
  const isMyTurn = view.currentSeat === view.viewerSeat && !view.pendingTrickResolution;
  const legalSet = new Set(view.legalCardIds);

  const seatAtRel = (rel: RelativePos): PublicSeatInfo => {
    const offset = REL_POS_MAP.indexOf(rel);
    const absSeat = (view.viewerSeat + offset) % 4;
    return view.seats[absSeat];
  };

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
              <span style={{ color: 'var(--gold)', fontWeight: 800 }}>Bid {view.highestBid}</span>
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
              style={{ marginLeft: 4, fontSize: '0.72rem', color: 'var(--gold)' }}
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

  return (
    <div className="table-screen">
      {/* Top Bar */}
      <header className="table-topbar">
        <div className="score-strip">
          <span className={`team-pill team-${myTeam}`}>
            Us: {view.matchScores[myTeam]}/{view.targetScore}
          </span>
          <span className={`team-pill team-${oppTeam}`}>
            Them: {view.matchScores[oppTeam]}/{view.targetScore}
          </span>

          <span className="contract-pill">
            R{view.roundNumber}
            {view.highestBid !== null ? ` • Bid ${view.highestBid}` : ' • Bidding'}
            {view.trumpRevealed && view.trumpSuit
              ? ` • ${SUIT_SYMBOL[view.trumpSuit]}`
              : view.phase === 'playing'
                ? ' • 🔒'
                : ''}
          </span>

          {view.phase === 'playing' && (
            <span className="status-pill" style={{ padding: '4px 9px' }}>
              Trick {view.trickNumber}/8
            </span>
          )}
        </div>

        <div className="header-actions" style={{ gap: 6 }}>
          {roomCode && <span className="room-code-badge" style={{ fontSize: '0.78rem' }}>{roomCode}</span>}
          {view.lastCompletedTrick && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowLastTrick(true)}
            >
              Last Trick
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={onShowRules}>
            ?
          </button>
          {isHost && onReturnToLobby && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onReturnToLobby}>
              Lobby
            </button>
          )}
          <button type="button" className="btn btn-danger btn-sm" onClick={onLeave}>
            Exit
          </button>
        </div>
      </header>

      {/* Main Felt Arena */}
      <main className="felt-arena">
        {renderOpponentSeat('top')}
        {renderOpponentSeat('left')}
        {renderOpponentSeat('right')}

        <div className="center-felt">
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

          {/* Round Card Points Counter */}
          {view.phase === 'playing' && (
            <div className="round-pts-dock">
              Pts: <strong style={{ color: '#fff' }}>{view.teamCardPoints[myTeam]}</strong> –{' '}
              <strong>{view.teamCardPoints[oppTeam]}</strong>
            </div>
          )}

          {/* 4-Card Trick Diamond */}
          <div className="trick-diamond">
            {view.currentTrick.map((play) => {
              const rel = getRelPos(play.seat);
              return (
                <div key={`${play.seat}-${play.card.id}`} className={`trick-slot rel-${rel}`}>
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

        {/* Bidding Controls */}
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
          </div>
        )}

        {/* Select Trump Prompt */}
        {view.phase === 'select_trump' && isMyTurn && (
          <div className="muted" style={{ color: '#fef08a', fontWeight: 700, fontSize: '0.86rem' }}>
            Tap one of your 4 cards below to place face-down as the Hidden Trump!
          </div>
        )}

        {/* Reveal Trump Prompt when void */}
        {view.phase === 'playing' && view.canRevealTrump && (
          <div className="row-inline" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              className="btn reveal-trump-btn"
              onClick={() => onAction({ type: 'reveal_trump' })}
            >
              Reveal Hidden Trump
            </button>
            <span className="muted" style={{ fontSize: '0.78rem' }}>
              or tap any card below to discard silently
            </span>
          </div>
        )}

        {view.phase === 'playing' && view.mustPlayTrump && view.trumpSuit && (
          <div style={{ color: '#fde68a', fontWeight: 700, fontSize: '0.84rem' }}>
            Trump is {SUIT_LABEL[view.trumpSuit]} {SUIT_SYMBOL[view.trumpSuit]} — play a trump card if you have one!
          </div>
        )}
      </section>

      {/* Player Hand Dock */}
      <footer className="hand-dock">
        <div className="hand-header-row">
          <div className="row-inline" style={{ gap: 6 }}>
            <strong style={{ color: '#fff' }}>{mySeatInfo.name}</strong>
            {view.dealerSeat === view.viewerSeat && <span className="dealer-chip">D</span>}
            {myEmote && <span>{myEmote.emote}</span>}
            {view.myHiddenTrumpCard && !view.trumpRevealed && (
              <span
                className="badge"
                style={{
                  background: 'rgba(242, 201, 76, 0.16)',
                  color: SUIT_COLOR[view.myHiddenTrumpCard.suit] === 'red' ? '#fda4af' : '#fef08a',
                  border: '1px solid rgba(242,201,76,0.4)',
                }}
              >
                Your Hidden Trump: {view.myHiddenTrumpCard.rank}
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
          {view.myHand.map((card) => {
            const isLegal = legalSet.has(card.id);
            const canTap =
              isMyTurn &&
              (view.phase === 'select_trump' || view.phase === 'playing') &&
              isLegal;
            const dimmed =
              isMyTurn && view.phase === 'playing' && !isLegal;

            return (
              <div key={card.id} className="hand-card-wrap">
                <PlayingCard
                  card={card}
                  playable={canTap}
                  disabled={dimmed}
                  isTrump={Boolean(view.trumpSuit && card.suit === view.trumpSuit)}
                  onClick={() => {
                    if (view.phase === 'select_trump') {
                      onAction({ type: 'select_trump', cardId: card.id });
                    } else if (view.phase === 'playing') {
                      onAction({ type: 'play_card', cardId: card.id });
                    }
                  }}
                />
              </div>
            );
          })}
        </div>
      </footer>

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
          <div className="modal-card" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--gold)', letterSpacing: '0.08em' }}>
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
              Bidder: <strong>{view.seats[view.lastRoundSummary.bidderSeat].name}</strong> • Trump:{' '}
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
