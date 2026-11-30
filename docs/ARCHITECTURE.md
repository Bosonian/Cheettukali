# Turup (`turup.app`) — Architecture, Operations & Continuation Guide

> Complete technical and operational reference for **Turup** — India's Pan-India, geo-adaptive, 6-game multiplayer card PWA running on Cloudflare Workers + Free-tier SQLite Durable Objects.

---

## 1. Production Infrastructure & Live Identifiers

| Component | Value / Notes |
| :--- | :--- |
| **Production URL** | `https://turup.app` (Cloudflare Registrar custom domain on Worker `cheettukali`) |
| **Fallback Worker URL** | `https://cheettukali.bosdeepak.workers.dev` |
| **Git Repository** | `https://github.com/Bosonian/Cheettukali.git` (branch `main`) |
| **Deployment** | Cloudflare Workers Git Integration (auto-deploys on push to `main` via `npm run build:worker && npx wrangler@latest deploy`) |
| **Durable Object** | `GameHub` (`new_sqlite_classes: ["GameHub"]` in `wrangler.jsonc` — required for Workers Free Plan) |
| **Google Analytics 4** | `G-C26T6C0717` (wired directly in `index.html`, `src/utils/analytics.ts`, and all 16 static SEO/legal HTML pages) |
| **Google Tag Manager** | `GTM-KLTX5DZF` (loaded behind Google Consent Mode v2) |
| **Google AdSense** | `ca-pub-5991349975228396` (`public/ads.txt`: `google.com, pub-5991349975228396, DIRECT, f08c47fec0942fa0`) |
| **Service Worker Cache** | `turup-pwa-v22` (`public/sw.js` — always bump version on major `index.html`/manifest/icon changes) |

> **Important Worker Naming Constraint**: Keep `"name": "cheettukali"` and `"new_sqlite_classes": ["GameHub"]` in `wrangler.jsonc` so deploys update the live Worker in place without breaking SQLite Durable Object migrations.

---

## 2. Repository Directory Map

```text
shared/                         # Pure TypeScript, zero DOM/Node dependencies (shared by Client, Worker & LAN Server)
  cards.ts                      # Card, Suit, Rank, deck builder, shuffle & sort helpers
  engine.ts                     # Generic CardGameDefinition<TState, TAction, TPlayerView> plugin interface
  protocol.ts                   # Typed ClientMessage / ServerMessage WebSocket protocol & ALLOWED_TABLE_REACTIONS
  regions.ts                    # 7 Indian regional language packs (en, ml, hi, bn, ta, te, kn) + IP/browser inference
  games/
    index.ts                    # GAME_REGISTRY, GAME_CATALOG, AnyGameState / AnyGameAction / AnyPlayerView unions
    twentyEight.ts              # 28 (4P 2v2, 32 cards, J=3 9=2 A=1 10=1, hidden Turup, bids 14–28)
    twentyNine.ts               # 29 (4P 2v2, min bid 16, +1 Last Trick bonus = 29 pts; reuses TwentyEightTable)
    rummy.ts                    # 13-Card Indian Points Rummy (2–6P, 1–2 decks + Printed/Wild Jokers, exact bitmask meld solver)
    donkey.ts                   # Bhabhi / Thulla / Kazhutha / Gadha (3–6P FFA, A♠ lead, instant Vettu/Thulla cut)
    callbreak.ts                # Callbreak / Lakdi (4P FFA, 52 cards, ♠ always trump, forced beat & over-trump, 5 rounds)
    fiftySix.ts                 # 56 (6P 3v3, 48-card double deck, 56 pts, bids 28–56, first-played wins ties)

worker/
  index.ts                      # Cloudflare Worker entry + GameHub Durable Object (SQLite persistence, WS, /api/geo, security headers)

server/
  index.ts                      # Optional self-hosted Node/Express + WebSocket LAN server (local Wi-Fi zero-internet play)
  roomManager.ts                # Node LAN RoomManager mirroring GameHub logic (keeps LAN open-table discovery)

src/                            # React 18 + TypeScript + Vite PWA frontend
  App.tsx                       # Root state orchestrator (Offline, Wi-Fi/4G Lobby, Tables, GA4, Fullscreen, PWA, EU Consent)
  main.tsx                      # React mount + Service Worker registration
  vite-env.d.ts                 # Typed ImportMetaEnv for GA4 / Cloudflare Analytics / AdSense vars
  components/
    HomeScreen.tsx              # Decluttered 2-step mobile-first Home (1. Select Game -> 2. Start Playing)
    LobbyScreen.tsx             # Seat claiming, host Swap Seats / Shuffle Teams, AI Bots, QR & WhatsApp invite
    PlayingCard.tsx             # Clean classic playing cards (suit pips, Joker badges, NO court character art)
    TwentyEightTable.tsx        # Shared 4-player table for 28 & 29 (Kanakku ledger, Veranda atmospheres, idle flash, cut-ins)
    RummyTable.tsx              # 13-Card Rummy table (Closed/Open/Wild Joker/Finish piles, Auto-Group vs Suit view)
    DonkeyTable.tsx             # 3–6P Bhabhi / Kazhutha table
    CallbreakTable.tsx          # 4P Callbreak table
    FiftySixTable.tsx           # 6P 3v3 56 table
    HeroicCutIn.tsx             # Non-repetitive, non-blocking anime cut-in banner (2.9s readable display)
    InstallAppModal.tsx         # Compact 2-line Web App explainer + 1-click / 2-tap iOS & Android install guide
    ConsentBanner.tsx           # EU/EEA/UK/CH GDPR cookie banner (equal-prominence Essential Only / Customize / Accept All)
    AdSlot.tsx                  # Manual responsive Google AdSense slot (dormant until slot IDs are configured)
    RulesModal.tsx              # In-app rules reference modal for all 6 games
    QrCodeBox.tsx               # Client-side QR generator using `qrcode`
  hooks/
    useWifiClient.ts            # WebSocket lifecycle, 20s ping/pong heartbeat, visibility/focus wakeup, auto-rejoin
    useOfflineMatch.ts          # Local Solo vs AI and 1-Device Pass-and-Play runner with privacy curtain
    useRegionLocale.ts          # Auto-locale from /api/geo + navigator.language + localStorage persistence
    useFullscreen.ts            # Fullscreen API wrapper with iPhone Safari Home Screen fallback
    usePwaInstall.ts            # Early-captured beforeinstallprompt (from index.html <head>) + iOS/Android detection
    useHeroicCutIn.ts           # Per-round deduplication + 7.5s cooldown + 2.95s timer for heroic cut-ins
    useWakeLock.ts              # Screen Wake Lock API during active matches
  utils/
    analytics.ts                # GA4 + GTM + optional Cloudflare Web Analytics event & screen-view tracker
    consent.ts                  # EEA/UK/CH detection + Google Consent Mode v2 default/update manager
    sound.ts                    # Zero-asset Web Audio API synthesizer (card snaps, trump reveal, monsoon rain hush, alerts)
    share.ts                    # WhatsApp deep-link & Web Share API helper
  config/
    ads.ts                      # AdSense publisher config + H5 Games `adBreak` between-match interstitial bridge
    community.ts                # GitHub & community links
  styles/
    app.css                     # Full responsive design system (Kerala emerald/kasavu theme, safe-area insets, tables)

public/
  manifest.webmanifest          # PWA manifest (standalone + fullscreen display_override, 4 app shortcuts)
  sw.js                         # Network-first navigation + stale-while-revalidate assets (bypasses /api, /ws, /games/*, SEO files)
  _headers                      # Cloudflare Static Assets security & immutable cache headers
  robots.txt                    # Crawler directives pointing to https://turup.app/sitemap.xml
  sitemap.xml                   # 17 clean extensionless URLs
  ads.txt                       # Authorized Google AdSense seller line
  about.html                    # About Turup + Web App explainer (/about)
  privacy.html                  # Privacy Policy covering LocalStorage, Durable Objects, GA4 & AdSense (/privacy)
  icons/                        # icon-512.png, icon-192.png, apple-touch-icon.png (180), favicon-64.png, og-turup.jpg (1200x630)
  games/                        # 14-page Pan-India & regional SEO hub (/games/, 6 English, 2 Malayalam, 2 Hindi, 1 Bengali, 2 Guides)

tests/                          # Vitest unit & multi-round bot simulation suite (6 files, 19 tests)
  twentyEight.test.ts
  twentyNine.test.ts
  rummy.test.ts
  donkey.test.ts
  callbreak.test.ts
  fiftySix.test.ts
```

---

## 3. Multiplayer Architecture, Persistence & Security

### Authoritative Server & Private Hands
- All game states live exclusively on the server (`GameHub` Durable Object or Node `RoomManager`).
- Every client only receives `game.getPlayerView(state, seat)` — opponent hands and concealed trump cards are strictly redacted server-side.
- Host-only mutations (`start_game`, `swap_seats`, `shuffle_teams`, `toggle_bot`, `update_settings`, `return_to_lobby`) verify `room.hostPlayerId === player.playerId`.

### SQLite Durable Object Persistence (Preventing Lost Tables)
- `GameHub` persists every room under `room:<ROOMCODE>` in `this.state.storage` (Cloudflare SQLite Durable Object storage) whenever a room is created or updated (`broadcastRoomUpdate`, `broadcastGameState`).
- On isolate cold start or deploy restart, `constructor` runs `state.blockConcurrencyWhile(() => this.restoreRoomsFromStorage())` to rehydrate all non-expired rooms (2-hour idle TTL).
- On player reconnect (`attachExistingPlayer`), if a match is active and `pendingTimer === null`, `scheduleNextStep(room)` resumes any pending trick sweep or bot turn automatically.
- `useWifiClient.ts` sends a `ping` every 20s, closes stale half-open sockets if no `pong` arrives within 8s, and triggers instant reconnection on `visibilitychange`, `focus`, and `online` (e.g., returning from WhatsApp).

### Public Internet Privacy & Abuse Protections
- **`/api/rooms` returns `{ rooms: [] }` on Cloudflare Workers**: Rooms are strictly private by 4-character Room Code / QR / WhatsApp link so strangers browsing `turup.app` cannot list or join private family lobbies. (The local Node LAN server `server/index.ts` still lists local Wi-Fi rooms.)
- **WebSocket Limits**: Max frame size `4096` bytes, sliding-window rate limit (`50 messages / 10 seconds` per socket), global cap (`250` active rooms, evicting oldest idle room if reached), token length cap (`64` chars).
- **Security Headers** (`worker/index.ts` & `public/_headers`):
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin` (prevents leaking `?room=ABCD` to third parties)
  - `X-Frame-Options: SAMEORIGIN`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`

---

## 4. How to Add a New Card Game (7-Step Checklist)

1. **Create Pure Engine (`shared/games/<myGame>.ts`)**:
   - Export `<MY_GAME>_META: CardGameCatalogEntry`, state/action/view types (make sure `TState` includes `players: SeatMeta[]` for `useOfflineMatch` compatibility!), and `CardGameDefinition<TState, TAction, TPlayerView>`.
   - Ensure `getPlayerView(state, seat)` redacts all hidden opponent cards.
   - Implement `computeBotAction` so Solo vs AI and empty multiplayer seats work seamlessly.
2. **Register in `shared/games/index.ts`**:
   - Add to `AnyGameState`, `AnyGameAction`, `AnyPlayerView`, `GAME_REGISTRY`, and `GAME_CATALOG`.
3. **Localize in `shared/regions.ts`**:
   - Add the new game ID to `featuredOrder` and `gameLabels` across all 7 locales (`en`, `ml`, `hi`, `bn`, `ta`, `te`, `kn`).
4. **Build Table UI (`src/components/<MyGame>Table.tsx`)**:
   - Accept `regionProfile`, `roomCode`, `joinUrl`, `isHost`, `isFullscreen`, `onToggleFullscreen`, `emotesBySeat`, `onAction`, `onSendEmote`, `onReturnToLobby`, `onLeave`, `onShowRules`.
   - Wire `useWakeLock`, `useHeroicCutIn`, `soundEngine`, `<AdSlot placement="roundSummary" compact />`, and `showBetweenMatchAd(...)` before starting the next round/match.
   - Render in `src/App.tsx` (`renderActiveGameTable`) and add URL alias in `getInitialParamsFromUrl()` + `PREVIEW_CARDS` / `GAME_SUIT` in `src/components/HomeScreen.tsx`.
   - If variable-player count (`minPlayers..maxPlayers`), update `LobbyScreen.tsx` table size selector.
5. **Write Unit & Bot Simulation Tests (`tests/<myGame>.test.ts`)**:
   - Test core rules, edge cases, privacy redaction, and multi-round bot simulations.
6. **Add Crawlable SEO Landing Page (`public/games/<slug>.html`)**:
   - Use clean extensionless canonical `https://turup.app/games/<slug>`, include `Article` + `FAQPage` + `BreadcrumbList` JSON-LD, GA4 (`G-C26T6C0717`), GTM (`GTM-KLTX5DZF`), AdSense (`ca-pub-5991349975228396`), link from `public/games/index.html`, and add to `public/sitemap.xml`.
7. **Verify**:
   - Run `npm run typecheck && npm test && npm run build` and push to `main`.

---

## 5. Analytics, Consent & Monetization Guide

### Google Analytics 4 (`G-C26T6C0717`) & GTM (`GTM-KLTX5DZF`)
- **Custom Events Tracked (`src/utils/analytics.ts`)**:
  - `page_view` (virtual SPA views: `/home`, `/lobby/<game>`, `/table/<game>`)
  - `turup_geo_detected`, `turup_locale_changed`, `turup_game_selected`
  - `turup_room_created`, `turup_room_joined`, `turup_solo_started`, `turup_pass_play_started`
  - `turup_match_started`, `turup_round_completed`, `turup_match_completed`
  - `turup_invite_shared`, `turup_rules_opened`, `turup_fullscreen_toggled`
  - `turup_install_guide_opened`, `turup_pwa_install_prompted`, `turup_pwa_installed`, `turup_ad_impression`
- **User Properties**: `turup_locale`, `turup_region`, `turup_platform` (`android_pwa` / `ios_pwa` / `android_web` / `ios_web` / `desktop_web`).

### EU / GDPR Consent Mode v2 (`src/utils/consent.ts`, `src/components/ConsentBanner.tsx`)
- `/api/geo` returns Cloudflare's `request.cf.country`.
- Visitors in EEA / UK / Switzerland see the bottom Consent Banner with equal-prominence **Essential Only**, **Customize**, and **Accept All**, defaulting Google Consent Mode v2 to `denied` until accepted.
- Non-EU visitors (e.g., India) receive granted defaults automatically and can adjust preferences anytime via the footer **🍪 Privacy & Cookies** button.

### Google AdSense (`ca-pub-5991349975228396`)
- **Recommended AdSense Configuration**:
  - Keep **Auto Ads OFF on `/`** (or exclude `https://turup.app/` exact URL) so Auto Ads never injects large rectangles between Step 1 & Step 2 or bottom anchors over the card fan.
  - Auto Ads works cleanly on `/games/*` & `/about` guide pages.
  - Once approved, create 3 **Horizontal** Display Ad Units in AdSense and plug their numeric slot IDs into `VITE_ADSENSE_SLOT_HOME`, `VITE_ADSENSE_SLOT_LOBBY`, and `VITE_ADSENSE_SLOT_ROUND` (or default them in `src/config/ads.ts`) to activate `<AdSlot />` on Home bottom, Lobby bottom, and Round-Over modal.
  - Never show ads mid-hand; `showBetweenMatchAd()` in `src/config/ads.ts` is pre-wired for Google AdSense H5 Games (`adBreak`) interstitials once eligible.

---

## 6. Build, Testing & Environment Quirks

### Standard Commands
```bash
npm run typecheck          # Checks client (tsconfig.json), server (tsconfig.server.json), worker (tsconfig.worker.json)
npm test                   # Runs all 6 Vitest suites (19 tests)
npm run build              # Builds Vite frontend (dist/) + Node LAN server (dist-server/)
npm run build:worker       # Builds Vite frontend (dist/) for Cloudflare Workers Static Assets
npm run dev                # Starts Vite dev server + local Node WS server concurrently
```

### Environment Notes
- **Android / Termux ARM64**: `package.json` includes `"overrides": { "rollup": "npm:@rollup/wasm-node@^4.30.1" }` so Vite/Rollup builds cleanly on ARM64 environments without native `.node` addon errors.
- **Cloudflare Static Assets Clean URLs**: Cloudflare automatically redirects `/games/foo.html` → `/games/foo` (`307`) and serves directory indexes at `/games/` (`200`). Always use extensionless URLs (`/games/foo`, `/about`, `/privacy`, `/games/`) in `sitemap.xml`, canonicals, and internal links.
- **Android Early Install Prompt**: `index.html` captures `beforeinstallprompt` into `window.__TURUP_DEFERRED_INSTALL__` inside `<head>` before React mounts so `usePwaInstall.ts` never misses the event on fast loads.

---

## 7. Design Guardrails & Next Roadmap

### Guardrails to Preserve
- Keep in-game playing cards (`PlayingCard.tsx`) **clean & classic** (crisp suit pips & dual corner indices — no illustrated character art inside cards).
- Keep the Home Screen decluttered: 1 top bar, **1. Select Game** (gold) → **2. Start Playing** (teal), single crimson-red animated **Install App** pill in top-right (hidden once installed).
- Keep 100% free social framing (zero real-money gambling language) for Google AdSense compliance.

### Next High-ROI Roadmap Items
1. **New Games (AdSense-Safe)**:
   - **Mendikot / Dehla Pakad** (4P 2v2 — huge Gujarat/Maharashtra/West India demand)
   - **3-2-5 / Teen Do Paanch** (3P — fills the 3-player gap across North/Central India)
   - **Bluff / Cheat** (3–6P — high viral college/family shareability)
2. **UX & Growth Upgrades**:
   - Manual drag/reorder card groups in 13-Card Rummy.
   - Shareable PNG Match Scorecard image for WhatsApp groups.
   - Additional regional SEO guides in Tamil (`ta`), Telugu (`te`), and Kannada (`kn`) once Search Console impressions show regional momentum.
