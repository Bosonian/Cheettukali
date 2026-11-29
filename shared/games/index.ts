import { CardGameCatalogEntry, CardGameDefinition } from '../engine.js';
import {
  TWENTY_EIGHT_META,
  TwentyEightAction,
  TwentyEightPlayerView,
  TwentyEightState,
  twentyEightGame,
} from './twentyEight.js';

export type AnyGameState = TwentyEightState;
export type AnyGameAction = TwentyEightAction;
export type AnyPlayerView = TwentyEightPlayerView;

export const GAME_REGISTRY: Record<string, CardGameDefinition<AnyGameState, AnyGameAction, AnyPlayerView>> = {
  'twenty-eight': twentyEightGame,
};

export const GAME_CATALOG: CardGameCatalogEntry[] = [
  TWENTY_EIGHT_META,
  {
    id: 'fifty-six',
    name: '56 (Fifty-Six)',
    shortName: '56',
    tagline: '6-player double-deck Kerala partnership trick-taker',
    description: 'High-stakes cousin of 28 played with two 24-card decks and 3v3 partnerships.',
    minPlayers: 6,
    maxPlayers: 6,
    exactPlayers: 6,
    teamBased: true,
    playable: false,
    badge: 'Coming Next',
    rules: [],
  },
  {
    id: 'spades',
    name: 'Spades',
    shortName: 'Spades',
    tagline: '4-player partnership bidding where Spades are always trump',
    description: 'Predict exact tricks, watch out for bags, and risk Nil bids with your partner.',
    minPlayers: 4,
    maxPlayers: 4,
    exactPlayers: 4,
    teamBased: true,
    playable: false,
    badge: 'Planned',
    rules: [],
  },
  {
    id: 'indian-rummy',
    name: '13-Card Rummy',
    shortName: 'Rummy',
    tagline: 'Classic draw-and-discard melds for 2–6 players on local Wi-Fi',
    description: 'Form pure sequences and sets before your friends can declare.',
    minPlayers: 2,
    maxPlayers: 6,
    teamBased: false,
    playable: false,
    badge: 'Planned',
    rules: [],
  },
];

export function getGameDefinition(gameId: string) {
  return GAME_REGISTRY[gameId] ?? null;
}
