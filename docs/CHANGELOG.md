# Game night development record

15 December 2026 · dev/game-night · unreleased. The public changelog lists only dated main-branch changes. This is the engineering record. Use git show --stat with a revision below for its exact files. TEST_RESULTS.md covers failures, fixes and test limits. DEPLOYMENT.md covers local preview, variables and approval gates. All work used the existing stack with no new recurring cost or required secret.

| Step | Key files and implementation | Checks and preview | Limits and decisions |
|---|---|---|---|
| 0 · 1a41b24 | docs/CURRENT_ARCHITECTURE.md, PRODUCT_AUDIT.md, IMPLEMENTATION_ROADMAP.md and baseline | 26 tests, Express 28, mobile homepage | No private account data |
| 1 · 1754f41, 02abe32 | src/utils/analytics.ts, hooks, App, HomeScreen, shared catalogue, public/metrics.html, sw.js, vite.config.ts, both servers | 30 tests, lobby, offline, invitation and reconnect | GA4 configuration documented. Verify owner account and field performance |
| 2 · ff434b4 | shared/reactions.ts, ReactionTray, ResultShare, tables, public/fonts and audio instructions | 33 tests, two-player Rummy, two PNG shapes and rematch | Review translations. No recordings supplied. OS handoff cannot prove delivery |
| 3 · c2ce32d | shared/games/bluff.ts, ludo.ts, settings, SocialTable, server and Worker | 39 tests plus simulations and multiplayer switch. Choose either game on home | House rules documented. Hosting writes grow with play. Validate device sleep |
| 4 · c7e3eec | Study, lessons, public/games, guides, About and changelog | 41 tests. /learn/28/ and /daily/ | Decision lessons and small rotating puzzle set. Review with native speakers |
| 5 · 2464882 | Support, publishing tests, editorial.js, policies, cost model | 43 tests. Review gated UI in source | Owner decisions required before any paid or publisher activity |
| 6 · ca47dcb | ClubHistory, club.ts, SavedTableControls, Worker and voice feasibility | 45 tests. Saved Tables → private history | Device-local stats. No server identities or microphone |
| Integration · 53a7039 onward | Vitest lockfile, release metadata, recovery, timing, Rummy penalty display, storage retry and QA scripts | All 46 tests and browser checks passed on combined code | No push, merge, production deployment, fee or approval request |

## Follow-up · private preview

45dded7 adds direct table voice, opt-in and moderation controls, ephemeral signalling, privacy changes and native audio tests. 615c2de adds the English and Malayalam release dialog, migration of returning browsers and replay via the lobby footer. See TEST_RESULTS.md for the audio validation boundary and DEPLOYMENT.md for release note maintenance. No new required environment variables, paid relay or infrastructure purchases. Public rollout remains subject to device testing and owner approval.

## Optional TURN · unreleased

Private voice can use Cloudflare TURN when configured. The Worker issues short-lived credentials for opted-in players and keeps the key server-side. The feature is off by default. Local tests include direct and relay-only audio meshes plus Chromium automatic route selection. No provider account or production changes.

## Returning players · unreleased

The What’s new dialog thanks players in English and Malayalam. A regular lobby visit can greet a saved nickname once per tab session. The greeting adds a local yes/no flag and no analytics. The welcome checks in scripts/check_updates.py cover fresh and returning browsers, invitation and game links, dismissal, manual replay and narrow or landscape screens.

## Private table voice · 16 December 2026

Production TURN enabled and a working phone call confirmed by the owner. The release adds a live table count, separate one-tap mic control, interruption recovery, an optional local echo check and shared-phone guidance. The English and Malayalam release note appears on the next eligible home visit. There are no new environment settings, paid services or push notifications.

## 16 December 2026 · family boards · unreleased

- Added Snakes & Ladders for two to four players and Four in a Row for two. Use the Board filter, a private room, solo or pass-and-play. Public boards stay visible between local turns.
- Reused the Ludo die generator and the room revision check. Four in a Row alternates the opening player on a rematch. Optional local table history records draws separately.
- Added a family board guide with worked examples and links to play. See shared/games/catalog.ts for house rules, shared/games/snakes.ts and fourInRow.ts for validation, and src/components/FamilyBoards.tsx for rendering.
- No new dependencies, storage services, secrets or paid features. Existing room and WebSocket traffic still applies. Roll back with the previous build after active rooms have finished, or turn off the snakes and fourInRow flags in shared/features.ts and rebuild both sides. Remove disabled play links from the static guide when doing so.

## 17 December 2026 · Ludo board labels · unreleased

Standard and Quick Ludo show a number on each piece and mark every fifth square along the viewer’s route. The move buttons use the same numbers. Shared squares group pieces side by side and the yard keeps its reading order when the board rotates. No changes to dice, storage or game rules. The changes use the existing Ludo view and require no new configuration.

## 18 December 2026 · Shared table display · Development branch

Added /tv/ for host-paired displays, a separate optional player QR, read-only views across all eleven existing variants, and one visible vote per person in ordinary lobbies. Reused the original boards and room servers. See MULTIPLAYER_ARCHITECTURE.md for controls, private data boundaries and limits. The new interface is in English. No production release.

### Phone controller for Turup TV · Development branch

Players get a hand with private actions, a flickable die with optional haptics, or a numbered column picker while a shared screen is visible. Added a per-player Show table switch, recovery after screen loss and wake-lock requests on supported browsers. Added shared/features.ts tvController so controller mode can be turned off separately from TV pairing. No schema, pricing or environment changes.

### TV shortcuts · Development branch

Hosts can copy the TV address for a remote app, bookmark the page and save one trusted screen for 30 days after confirming on both devices. A later lobby can connect to the waiting screen with one tap. Added a Google Cast sender and custom receiver behind an optional application ID. Live Cast awaits registration and hardware tests.
