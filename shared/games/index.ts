import { CardGameCatalogEntry, CardGameDefinition } from '../engine.js';
import {
  CALLBREAK_META,
  CallbreakAction,
  CallbreakPlayerView,
  CallbreakState,
  callbreakGame,
} from './callbreak.js';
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
  RUMMY_META,
  RummyAction,
  RummyPlayerView,
  RummyState,
  rummyGame,
} from './rummy.js';
import {
  TWENTY_EIGHT_META,
  TwentyEightAction,
  TwentyEightPlayerView,
  TwentyEightState,
  twentyEightGame,
} from './twentyEight.js';
import { TWENTY_NINE_META, twentyNineGame } from './twentyNine.js';

export type AnyGameState =
  | TwentyEightState
  | DonkeyState
  | FiftySixState
  | CallbreakState
  | RummyState;
export type AnyGameAction =
  | TwentyEightAction
  | DonkeyAction
  | FiftySixAction
  | CallbreakAction
  | RummyAction;
export type AnyPlayerView =
  | TwentyEightPlayerView
  | DonkeyPlayerView
  | FiftySixPlayerView
  | CallbreakPlayerView
  | RummyPlayerView;

export const GAME_REGISTRY: Record<
  string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  CardGameDefinition<any, any, any>
> = {
  'twenty-eight': twentyEightGame,
  rummy: rummyGame,
  'twenty-nine': twentyNineGame,
  donkey: donkeyGame,
  callbreak: callbreakGame,
  'fifty-six': fiftySixGame,
};

export const GAME_CATALOG: CardGameCatalogEntry[] = [
  TWENTY_EIGHT_META,
  RUMMY_META,
  TWENTY_NINE_META,
  DONKEY_META,
  CALLBREAK_META,
  FIFTY_SIX_META,
];

export function getGameDefinition(
  gameId: string
): CardGameDefinition<AnyGameState, AnyGameAction, AnyPlayerView> | null {
  return GAME_REGISTRY[gameId] ?? null;
}
