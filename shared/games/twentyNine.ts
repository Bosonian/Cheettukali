import {TWENTY_NINE_META} from './catalog.js';
export {TWENTY_NINE_META};
import { CardGameDefinition } from '../engine.js';
import {
  TwentyEightAction,
  TwentyEightPlayerView,
  TwentyEightState,
  getTeamForSeat,
  twentyEightGame,
} from './twentyEight.js';

export const TWENTY_NINE_MIN_BID = 16;
export const TWENTY_NINE_MAX_BID = 29;



function getTwentyNineStake(bid: number): number {
  if (bid >= 26) return 3;
  if (bid >= 22) return 2;
  return 1;
}

/**
 * 29 (Twenty-Nine) game plugin built on the same rock-solid trick-taking engine as 28,
 * enforcing the authentic 29 bidding range (16–29) and +1 Last Trick bonus!
 */
export const twentyNineGame: CardGameDefinition<
  TwentyEightState,
  TwentyEightAction,
  TwentyEightPlayerView
> = {
  meta: TWENTY_NINE_META,

  createMatch(players, options) {
    const base = twentyEightGame.createMatch(players, options);
    return {
      ...base,
      gameId: 'twenty-nine',
      statusMessage: `${base.players[base.currentSeat].name} starts bidding (minimum ${TWENTY_NINE_MIN_BID}).`,
    };
  },

  getActiveSeat(state) {
    return twentyEightGame.getActiveSeat(state);
  },

  hasPendingTransition(state) {
    return twentyEightGame.hasPendingTransition?.(state) ?? false;
  },

  advanceTransition(state) {
    // On Trick 8 (final trick), award +1 Last Trick bonus before finalizing the round!
    if (state.pendingTrickResolution && state.trickNumber >= 8) {
      const completed = state.pendingTrickResolution;
      const winnerTeam = getTeamForSeat(completed.winnerSeat);
      const nextPoints: [number, number] = [...state.teamCardPoints] as [number, number];
      const nextTricks: [number, number] = [...state.teamTricksWon] as [number, number];
      nextPoints[winnerTeam] += completed.points + 1; // +1 Last Trick bonus -> 29 total!
      nextTricks[winnerTeam] += 1;

      const bidderSeat = state.bidderSeat ?? 0;
      const biddingTeam = getTeamForSeat(bidderSeat);
      const bid = state.highestBid ?? TWENTY_NINE_MIN_BID;
      const bidMade = nextPoints[biddingTeam] >= bid;
      const stake = getTwentyNineStake(bid);
      const roundWinnerTeam: 0 | 1 = bidMade ? biddingTeam : ((1 - biddingTeam) as 0 | 1);

      const nextMatchScores: [number, number] = [...state.matchScores] as [number, number];
      nextMatchScores[roundWinnerTeam] += stake;

      const trumpCard = state.revealedTrumpCard ?? state.hiddenTrumpCard!;
      const trumpSuit = state.trumpSuit ?? trumpCard.suit;

      const summary = {
        roundNumber: state.roundNumber,
        bidderSeat,
        biddingTeam,
        bid,
        trumpSuit,
        trumpCard,
        teamCardPoints: nextPoints,
        teamTricksWon: nextTricks,
        bidMade,
        roundWinnerTeam,
        stake,
        matchScoresAfter: nextMatchScores,
      };

      const matchWinner: 0 | 1 | null =
        nextMatchScores[0] >= state.targetScore
          ? 0
          : nextMatchScores[1] >= state.targetScore
            ? 1
            : null;

      return {
        ...state,
        gameId: 'twenty-nine',
        phase: matchWinner !== null ? 'match_over' : 'round_over',
        currentTrick: [],
        pendingTrickResolution: null,
        lastCompletedTrick: { ...completed, points: completed.points + 1 },
        teamCardPoints: nextPoints,
        teamTricksWon: nextTricks,
        matchScores: nextMatchScores,
        lastRoundSummary: summary,
        roundHistory: [...state.roundHistory, summary],
        winnerTeam: matchWinner,
        statusMessage: bidMade
          ? `Bid of ${bid} made with ${nextPoints[biddingTeam]}/29 pts (+${stake}, incl. +1 last trick)!`
          : `Bid of ${bid} set (${nextPoints[biddingTeam]}/29 pts). Defenders score +${stake}!`,
      };
    }

    const next = twentyEightGame.advanceTransition!(state);
    return { ...next, gameId: 'twenty-nine' };
  },

  getPlayerView(state, viewerSeat) {
    const view = twentyEightGame.getPlayerView(state, viewerSeat);
    const minAllowedBid =
      state.highestBid === null ? TWENTY_NINE_MIN_BID : state.highestBid + 1;
    const isMyTurn = state.currentSeat === viewerSeat && !state.pendingTrickResolution;
    return {
      ...view,
      gameId: 'twenty-nine',
      minAllowedBid,
      canBid: isMyTurn && state.phase === 'bidding' && minAllowedBid <= TWENTY_NINE_MAX_BID,
    };
  },

  applyAction(state, seat, action) {
    if (state.phase === 'bidding' && action.type === 'bid') {
      const minAllowed =
        state.highestBid === null ? TWENTY_NINE_MIN_BID : state.highestBid + 1;
      if (
        !Number.isInteger(action.amount) ||
        action.amount < minAllowed ||
        action.amount > TWENTY_NINE_MAX_BID
      ) {
        return {
          ok: false,
          state,
          error: `In 29, bids must be between ${minAllowed} and ${TWENTY_NINE_MAX_BID}.`,
        };
      }
      // Handle max bid 29 directly (28 engine caps at 28)
      if (action.amount === TWENTY_NINE_MAX_BID) {
        const seatBids = [...state.seatBids];
        seatBids[seat] = 29;
        return {
          ok: true,
          state: {
            ...state,
            gameId: 'twenty-nine',
            phase: 'select_trump',
            highestBid: 29,
            bidderSeat: seat,
            seatBids,
            currentSeat: seat,
            statusMessage: `${state.players[seat].name} bid full 29! Choosing hidden Turup...`,
          },
        };
      }
    }

    const res = twentyEightGame.applyAction(state, seat, action);
    if (!res.ok) return res;
    const patchedState: TwentyEightState = {
      ...res.state,
      gameId: 'twenty-nine',
      statusMessage:
        action.type === 'next_round' || action.type === 'new_match'
          ? `${res.state.players[res.state.currentSeat].name} starts bidding (minimum ${TWENTY_NINE_MIN_BID}).`
          : res.state.statusMessage,
    };
    return { ...res, state: patchedState };
  },

  computeBotAction(state, seat) {
    if (state.phase === 'bidding') {
      const raw = twentyEightGame.computeBotAction(state, seat);
      if (!raw) return null;
      if (raw.type === 'bid') {
        const minNeeded =
          state.highestBid === null ? TWENTY_NINE_MIN_BID : state.highestBid + 1;
        // Translate 28 bot estimate (+2 buffer for 29's 16-floor & +1 last trick)
        const bumped = Math.min(TWENTY_NINE_MAX_BID, Math.max(minNeeded, raw.amount + 2));
        if (bumped < minNeeded || bumped > 22) return { type: 'pass' };
        return { type: 'bid', amount: minNeeded };
      }
      return raw;
    }
    return twentyEightGame.computeBotAction(state, seat);
  },
};
