import { CardGameCatalogEntry, CardGameDefinition } from '../engine.js';
import {
  DONKEY_META,
  DonkeyAction,
  DonkeyPlayerView,
  DonkeyState,
  donkeyGame,
} from './donkey.js';
import {
  FIFTY_SIX_META,
  FiftySixAction,
  FiftySixPlayerView,
  FiftySixState,
  fiftySixGame,
} from './fiftySix.js';
import {
  TWENTY_EIGHT_META,
  TwentyEightAction,
  TwentyEightPlayerView,
  TwentyEightState,
  twentyEightGame,
} from './twentyEight.js';

export type AnyGameState = TwentyEightState | DonkeyState | FiftySixState;
export type AnyGameAction = TwentyEightAction | DonkeyAction | FiftySixAction;
export type AnyPlayerView = TwentyEightPlayerView | DonkeyPlayerView | FiftySixPlayerView;

export const GAME_REGISTRY: Record<
  string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  CardGameDefinition<any, any, any>
> = {
  'twenty-eight': twentyEightGame,
  donkey: donkeyGame,
  'fifty-six': fiftySixGame,
};

export const GAME_CATALOG: CardGameCatalogEntry[] = [
  TWENTY_EIGHT_META,
  DONKEY_META,
  FIFTY_SIX_META,
  {
    id: 'indian-rummy',
    name: '13-Card Rummy',
    shortName: 'Rummy',
    tagline: 'Classic draw-and-discard melds for 2–6 players',
    description: 'Form pure sequences and sets before your cousins can declare.',
    minPlayers: 2,
    maxPlayers: 6,
    teamBased: false,
    playable: false,
    badge: 'Open-Source Roadmap',
    rules: [],
  },
];

export function getGameDefinition(
  gameId: string
): CardGameDefinition<AnyGameState, AnyGameAction, AnyPlayerView> | null {
  return GAME_REGISTRY[gameId] ?? null;
}
