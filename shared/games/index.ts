import { snakesGame, SnakesAction, SnakesState, SnakesView } from './snakes.js';
import { fourGame, FourAction, FourState, FourView } from './fourInRow.js';
import { bluffGame, BluffState, BluffAction, BluffView } from './bluff.js';
import { ludoGame, quickGame, LudoState, LudoAction, LudoView } from './ludo.js';
import { features } from '../features.js';
import { CardGameDefinition } from '../engine.js';
import { CallbreakAction, CallbreakPlayerView, CallbreakState, callbreakGame } from './callbreak.js';
import { DonkeyAction, DonkeyPlayerView, DonkeyState, donkeyGame } from './donkey.js';
import { FiftySixAction, FiftySixPlayerView, FiftySixState, fiftySixGame } from './fiftySix.js';
import { RummyAction, RummyPlayerView, RummyState, rummyGame } from './rummy.js';
import {
  TwentyEightAction,
  TwentyEightPlayerView,
  TwentyEightState,
  twentyEightGame,
} from './twentyEight.js';
import { twentyNineGame } from './twentyNine.js';

export type AnyGameState =
  | SnakesState
  | FourState
  | BluffState
  | LudoState
  | TwentyEightState
  | DonkeyState
  | FiftySixState
  | CallbreakState
  | RummyState;
export type AnyGameAction =
  | SnakesAction
  | FourAction
  | BluffAction
  | LudoAction
  | TwentyEightAction
  | DonkeyAction
  | FiftySixAction
  | CallbreakAction
  | RummyAction;
export type AnyPlayerView =
  | SnakesView
  | FourView
  | BluffView
  | LudoView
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
  ...(features.snakes ? { snakes: snakesGame } : {}),
  ...(features.fourInRow ? { 'four-in-a-row': fourGame } : {}),
  ...(features.bluff ? { bluff: bluffGame } : {}),
  ...(features.ludo ? { ludo: ludoGame } : {}),
  ...(features.quickLudo ? { 'quick-ludo': quickGame } : {}),
  'twenty-eight': twentyEightGame,
  rummy: rummyGame,
  'twenty-nine': twentyNineGame,
  donkey: donkeyGame,
  callbreak: callbreakGame,
  'fifty-six': fiftySixGame,
};

export { GAME_CATALOG } from './catalog.js';
export function getGameDefinition(
  gameId: string,
): CardGameDefinition<AnyGameState, AnyGameAction, AnyPlayerView> | null {
  return Object.hasOwn(GAME_REGISTRY, gameId) ? GAME_REGISTRY[gameId] : null;
}
