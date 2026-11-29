# Adding a New Card Game to Cheettukali

Cheettukali uses a **shared pure-TypeScript plugin architecture** (`shared/engine.ts`). Every card game implements one `CardGameDefinition` object, which automatically powers:

1. **Cloudflare Workers Durable Objects** (`worker/index.ts`) — live 4G/5G/Wi-Fi multiplayer
2. **Local LAN Node Server** (`server/roomManager.ts`) — offline-Wi-Fi self-hosting
3. **Browser Offline Mode** — Solo vs AI & 1-Device Pass & Play

## Step-by-Step Guide

### 1. Create `shared/games/<yourGame>.ts`
Implement `CardGameDefinition<TState, TAction, TPlayerView>` from `shared/engine.ts`:

- `meta`: Game catalog metadata (`id`, `name`, `minPlayers`, `maxPlayers`, `exactPlayers`, `teamBased`, `playable: true`, `rules`).
- `createMatch(players, options)`: Returns the initial full authoritative game state (use `createDeck` and `shuffleCards` from `shared/cards.ts`).
- `getPlayerView(state, seat)`: **Critical for fairness!** Return a sanitized view containing ONLY `seat`'s own cards and public table state—never leak other players' hands or hidden cards.
- `applyAction(state, seat, action)`: Pure reducer returning `{ ok, state, error?, pauseMs? }`.
- `getActiveSeat(state)`: Returns the seat currently expected to act, or `null`.
- `computeBotAction(state, seat)`: Returns a legal AI move so open seats can be filled with bots.
- `hasPendingTransition(state)` & `advanceTransition(state)` *(optional)*: Used for short visual pauses (like letting players see a completed 4-card trick before sweeping it).

> **Important**: Keep `shared/games/*.ts` 100% pure TypeScript with **no Node.js (`fs`, `crypto`) or browser (`window`, `document`) imports** so it bundles cleanly into Cloudflare Workers.

### 2. Register in `shared/games/index.ts`
Add your game definition to `GAME_REGISTRY` and mark its catalog entry `playable: true` in `GAME_CATALOG`.

### 3. Add a Table UI Component in `src/components/`
Create `<YourGame>Table.tsx` consuming your `TPlayerView` and dispatching `TAction` via `onAction`, and render it in `src/App.tsx` based on `view.gameId`.

### 4. Add Unit Tests in `tests/`
Look at `tests/twentyEight.test.ts` for an example:
- Verify deck integrity & scoring totals.
- Verify private-hand redaction in `getPlayerView`.
- Simulate 50+ full bot rounds to guarantee zero deadlocks or illegal states!
