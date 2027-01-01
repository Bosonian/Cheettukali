# Resume Turup

Branch **feat/table-screen** from ee475a7 on origin/main. PR #9 brought the two family games and numbered Ludo boards to main. The owner wants Turup to focus on card and board games. The new TV and voting work is committed locally only.

## TV shortcuts handoff

The last completed local milestone is TV shortcuts (d0e43e7). Remember this TV, Copy TV link and the optional Cast sender/receiver are on feat/table-screen. No push or live release. Use docs/DEPLOYMENT.md for commands. Check docs/TEST_RESULTS.md for the browser matrix and harness fixes. No outstanding local failures. The private preview runs the regular Express build without a Cast app ID.

1. Next test the bookmark on real TV hardware. Open /tv/ in the TV browser, scan its QR, host, choose Remember this TV, pair and confirm on the TV. In a new lobby use Connect saved TV. Test both Forget buttons. Browser storage must persist, and the TV page must be open. The shortcut cannot launch a TV.
2. Live Google Cast remains unverified. Obtain owner approval before any fee, receiver registration, external hosting, publishing or production change. Register a Custom Web Receiver on the same HTTPS origin as the sender and set the public VITE_CAST_APP_ID for an approved device build. No secrets are needed for QR or saved screen pairing. Keep Cast disabled for ordinary users until tested. iOS browsers use standard browser pairing.
3. Review shared/partyHub.ts, shared/tvLink.ts, src/hooks/useTvLink.ts, src/components/PartyControls.tsx, PartyScreen.tsx, CastButton.tsx, src/utils/tvCast.ts and scripts/check_tv_shortcuts.py. Shortcut keys are separate from room credentials. No server persistence, new paid service or schema change.

## Phone controller handoff

The same local branch now includes controller mode. Review src/components/PhoneController.tsx, DiceController.tsx, PartyScreen.tsx, shared/partyHub.ts, src/styles/controller.css and scripts/check_party.py. Next verify one real Android phone for vibration, iOS Safari for the visual fallback, and a TV in another home. Flick at the edge, try two quick taps, switch to Show table, hide the last TV and check recovery. Test microphone and reaction access during play. The preview uses Express, with no voice. For Cloudflare use local Wrangler. Controllers are English-only. Disable features.tvController and rebuild to retain TV pairing without the controller. No new configuration, paid services or deployment permissions needed for local tests.

## TV preview handoff

1. Next, try a physical TV or mirrored laptop plus a phone camera. Open /tv/ in the display browser and scan with the host phone. Choose Play with friends and Pair TV. Test a guest vote, display privacy, a game switch, reconnection, a screen at another home and revocation. Check English wording with regional users and exercise older smart TV browsers before release. Obtain release approval. No production changes.
2. See shared/party.ts and partyHub.ts, shared/protocol.ts, src/components/PartyScreen.tsx and PartyControls.tsx, server/roomManager.ts and worker/index.ts. The party switch in shared/features.ts disables both servers and the UI on rebuild. No credentials, storage migration or paid service added. See MULTIPLAYER_ARCHITECTURE.md for authority, voting, pairing, limits and recovery.
3. npm run build then npm start serves the basic preview on 3000. Use the Worker commands below to include Saved Tables and voice. Run python scripts/check_party.py against the local server. BROWSERS, TURUP_LOCAL_URL and TURUP_SHOTS are optional test overrides. Tests passed locally, see TEST_RESULTS.md. Display pairing and lobby votes reset on a server restart. This is a separate browser display. For casting, mirror only its tab. No native receiver app or automatic casting.
4. Before proposing a release, review the branch diff, repeat the normal CI checks, verify the Worker preview with real devices and check /tv/ loads after a PWA refresh. Roll back via the party flag with a clean build or revert the branch. Existing live rooms do not need a data conversion.

## Board game handoff

1. Next, review the four board options on physical phones, including small landscape viewports, screen readers and in-app browsers. Try the new guide at /games/family-boards and games at /?game=snakes, /?game=four-in-a-row, /?game=ludo and /?game=quick-ludo on the local Worker. Seek approval before production release. The new rules and controls are in English.
2. See shared/games/snakes.ts and fourInRow.ts, shared/dice.ts, shared/features.ts, src/components/FamilyBoards.tsx, src/styles/family.css and the two server action handlers. Public boards share a phone without a handoff curtain. Room revisions prevent stale replays. New games use the existing storage and optional local history. No new environment variables.
3. Run the commands below, including python scripts/check_boards.py and python scripts/check_ludo_numbers.py after starting local Wrangler. See TEST_RESULTS.md for simulation, browser and multiplayer coverage. Test mixed old and new clients before rollout. Existing clients may need a refresh to open a newly added game.

## Prior release context

Milestone 6 and the original voice, TURN and welcome changes are on main. Production TURN was enabled on 16 December 2026 with a dedicated key. The owner confirmed a working phone call. PR #7 added in-game mic controls, event-driven table voice count, bounded recovery, local echo checks, nearby phone mode and a returning-player notice. See TEST_RESULTS.md. No adjustments to ads or payments.

## Outstanding voice and operational checks

1. Confirm voice release through GitHub CI, Workers Builds and a new private table at turup.app. Verify table count and per-seat TURN delivery without logging credentials. Try two phones together and a third remote friend. Exercise a Wi-Fi to cellular transition, sleep, rejoin, headphones and iOS Safari. Echo classification is a hint, not proof of co-location. Keep an eye on relay usage. No additional services are required.
2. Keep TURN_ENABLED, TURN_KEY_ID and TURN_KEY_API_TOKEN as encrypted production Worker bindings. Never copy production settings into branch previews. Review the separate temporary test Worker and test key with the owner before retiring them. See DEPLOYMENT.md and ROLLBACK.md.
3. Continue the Saved Tables alarm and storage retry tests, update rehearsal from cached PWAs, privacy and contact review, and regional language review. No new legal, paid service or advertising decisions were made.

## Commands and design constraints

- Use npm ci, npm audit, npm test, npm run typecheck, npm run build and npm run build:worker. For LAN use npm run dev. For full Saved Tables run npx wrangler@4.169.1 dev --local --port 3000 after building, then Python scripts/check_routes.py, check_browser.py, check_analytics.py, check_games.py, check_social.py, check_learning.py and check_club.py under scripts/. See DEPLOYMENT.md for prerequisites. Restart Wrangler on asset changes. The private development preview depends on the running machine.
- Node 24 was tested here, CI uses Node 22. In this container the optional test tools and browser binaries were installed in temporary directories. Firefox and WebKit needed local runner fixes. Do not disable sandboxing for real browsing. No outstanding failed checks from the final local run. Remote CI and physical tests remain unverified.
- Optional browser values are VITE_GA_MEASUREMENT_ID, VITE_CHAYA_3, VITE_CHAYA_5, VITE_CHAYA_10, VITE_ADSENSE_CLIENT, VITE_ADSENSE_SLOT_GUIDE. LAN uses PORT and CLIENT_PORT. No new required variables. Keep credentials and personal information out of code and reports.
- Review shared/features.ts, shared/protocol.ts, shared/games/, shared/tableSettings.ts, src/hooks/, src/components/, src/Study.tsx, shared/reactions.ts, server/roomManager.ts, worker/index.ts and vite.config.ts together. Preserve per-seat projections, authoritative revisions and server randomness. Club records are opt-in, limited to 50 finishes on the host device by label or seat. Never present these as verified individual identities.
- Known limits include a single non-hibernating hub, 250 rooms including retained ones, a socket per landing, missing complete version negotiation, asynchronous storage and hard reset risk, session deduplication scoped to a tab, no offline match restoration after reload, and invitation query strings in potential infrastructure logs. Review MULTIPLAYER_ARCHITECTURE.md, ANALYTICS.md and INFRASTRUCTURE_COSTS.md.

The separate voiceFeedbackGuard switch controls local automatic mic shutoff for sustained narrow tones. See src/utils/feedback.ts, tests/feedback.test.ts and VOICE_CHAT_FEASIBILITY.md. Check phones for speech false positives and feedback misses at modest volume. Do not generate loud feedback on hardware.
