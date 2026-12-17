export type Difficulty = 'easy'|'normal'|'hard';
/**
 * Generic extensible card game plugin architecture.
 * Any card game (28, 56, Spades, Hearts, Rummy, Bluff, etc.) implements
 * CardGameDefinition so the LAN room server, Pass-and-Play runner, and PWA UI
 * can host multiple games over the same multiplayer platform.
 */

export interface SeatMeta {
  seat: number;
  name: string;
  isBot: boolean;
  connected: boolean;
  team: number; // 0 or 1 for partnership games, or seat index for FFA
}

export interface GameRuleSection {
  title: string;
  bullets: string[];
}

export interface CardGameCatalogEntry {
  id: string;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  exactPlayers?: number;
  teamBased: boolean;
  board?: boolean;
  playable: boolean;
  badge?: string;
  rules: GameRuleSection[];
}

export interface ActionResult<TState> {
  ok: boolean;
  state: TState;
  error?: string;
  /** Optional hint to UI/server for pacing (e.g. pause after completing a trick) */
  pauseMs?: number;
}

export interface CardGameDefinition<
  TState = unknown,
  TAction = unknown,
  TPlayerView = unknown,
> {
  meta: CardGameCatalogEntry;
  createMatch(players: SeatMeta[], options?: { rules?: import('./ludoRules.js').LudoRules; difficulty?: Difficulty; handoff?: boolean; targetScore?: number; rng?: () => number }): TState;
  getPlayerView(state: TState, seat: number): TPlayerView;
  applyAction(state: TState, seat: number, action: TAction): ActionResult<TState>;
  /** Returns the seat currently expected to act, or null if waiting on round transition/match over */
  getActiveSeat(state: TState): number | null;
  /** Computes an AI move for a bot sitting in `seat` */
  computeBotAction(state: TState, seat: number): TAction | null;
  /** Advances any timed/staged transition (such as sweeping a completed trick) */
  advanceTransition?(state: TState): TState;
  /** Whether the state currently holds a completed trick awaiting a short visual pause */
  hasPendingTransition?(state: TState): boolean;
}
