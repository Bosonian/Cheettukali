import { CardGameDefinition } from '../engine.js';
import {
  CallbreakAction,
  CallbreakPlayerView,
  CallbreakState,
  callbreakGame,
} from './callbreak.js';
import {
  DonkeyAction,
  DonkeyPlayerView,
  DonkeyState,
  donkeyGame,
} from './donkey.js';
import {
  FiftySixAction,
  FiftySixPlayerView,
  FiftySixState,
  fiftySixGame,
} from './fiftySix.js';
import {
  RummyAction,
  RummyPlayerView,
  RummyState,
  rummyGame,
} from './rummy.js';
import {
  TwentyEightAction,
  TwentyEightPlayerView,
  TwentyEightState,
  twentyEightGame,
} from './twentyEight.js';
import { twentyNineGame } from './twentyNine.js';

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

export {GAME_CATALOG} from './catalog.js';
export function getGameDefinition(
  gameId: string
): CardGameDefinition<AnyGameState, AnyGameAction, AnyPlayerView> | null {
  return Object.hasOwn(GAME_REGISTRY,gameId)?GAME_REGISTRY[gameId]:null;
}
