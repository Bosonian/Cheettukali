# Turup architecture

Baseline 4ec967f, 15 December 2026. This review supersedes the older operations guide for tracking and rollout. Production returned the same JS hash as the clean local build.

- Vite 6, React 18 and TypeScript. App chooses home, saved tables, lobby or table from hooks. Shared felt CSS, PlayingCard, regional profiles, sound, QR, install, rules and privacy components. 28 and 29 use one table and related engines. No client router. The public directory has standalone HTML guides, a manifest and SW.
- shared/engine.ts defines createMatch, applyAction, getPlayerView, getActiveSeat, computeBotAction and timed transitions. shared/games/index.ts owns the registry. Offline hooks run the same reducers in memory with delayed bots and a handoff curtain. Refresh loses local matches. Bot heuristics vary per game and receive state, so information boundaries need specific tests.
- Worker serves geo suggestions and network capabilities. /ws upgrades to one global GameHub. SQLite-backed Durable Object storage holds serialized rooms indexed by code and Saved Tables indexed by random ID. No external database. See MULTIPLAYER_ARCHITECTURE.md. Express + ws is a second in-memory LAN implementation with discovery and no Saved Tables.
- Browser storage includes nickname, locale, audio, install, consent, client token, last room and saved host credentials. Session storage holds a pending table invite and active room. Recovery secrets are sensitive. Language order and labels come from shared/regions.ts with a browser default and optional edge suggestion. Much of the UI remains English.
- Baseline gtag, GTM and AdSense in HTML coexist with a React event utility, optional CF beacon and ad slots. The consent UI was regional. See ANALYTICS.md and PRIVACY_REVIEW.md for changes. The homepage initially had empty root markup. Static guides have canonical links and structured data.
- GitHub CI uses Node 22, npm ci, typecheck, Vitest and build:worker. Cloudflare Workers Builds handles deploy/preview separately using wrangler.jsonc, dist assets and the v1 SQLite migration. PR previews have isolated GameHub bindings. No access to billing, real visitor reports, WAF rules or dashboard build settings was assumed.

## Development branch

The browser reads game metadata from shared/games/catalog.ts and lazy-loads game engines for local play, table renderers for online play and separate study and QR chunks. Server registration stays in shared/games/index.ts. The service worker caches the hashed entry at install, caches chunks on demand and supports explicit offline download through the generated offline.json. Online games use server revisions, start and finish timestamps, seat-specific views and a server acknowledgement for gameplay analytics. New settings and fixed reaction IDs live in shared modules. See the multiplayer guide and game rule documents for specifics.

The lobby retains local favourites and last-played ID. Static HTML is served for guides and Vite writes route-specific study entry documents. Optional analytics runs inside /metrics with a constant page location, subject to opt-in and production checks. Match images are generated on the device. Saved-table history is an optional browser-only list of up to 50 finishes. No cross-device statistics, accounts or new service. The database migration list is unchanged. Vitest is now 4.1.12 in the lockfile. Runtime dependencies are unchanged.

## Voice and update preview

A session managed alongside useWifiClient shares the authenticated lobby socket for transient voice setup. Audio moves directly between consenting browsers. No gameplay action, score or persisted roster is involved. See VOICE_CHAT_FEASIBILITY.md. The optional update notice reads the presence of the existing device token before first-run initialization and stores a separate release marker. Fresh installs skip the modal. Deep links, rejoin prompts, active rooms and study routes do not open it automatically.
