# Resume Turup

Branch **feat/snakes-and-ladders** from 157f344 on main. The owner wants Turup to focus on card and board games. Snakes & Ladders, Four in a Row and the numbered boards for Ludo and Quick Ludo are implemented locally. No PR, push or release for these changes. The earlier voice changes are on main through PR #8.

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
- Optional browser values are VITE_GA_MEASUREMENT_ID, VITE_CHAYA_1, VITE_CHAYA_3, VITE_CHAYA_5, VITE_ADSENSE_CLIENT, VITE_ADSENSE_SLOT_GUIDE. LAN uses PORT and CLIENT_PORT. No new required variables. Keep credentials and personal information out of code and reports.
- Review shared/features.ts, shared/protocol.ts, shared/games/, shared/tableSettings.ts, src/hooks/, src/components/, src/Study.tsx, shared/reactions.ts, server/roomManager.ts, worker/index.ts and vite.config.ts together. Preserve per-seat projections, authoritative revisions and server randomness. Club records are opt-in, limited to 50 finishes on the host device by label or seat. Never present these as verified individual identities.
- Known limits include a single non-hibernating hub, 250 rooms including retained ones, a socket per landing, missing complete version negotiation, asynchronous storage and hard reset risk, session deduplication scoped to a tab, no offline match restoration after reload, and invitation query strings in potential infrastructure logs. Review MULTIPLAYER_ARCHITECTURE.md, ANALYTICS.md and INFRASTRUCTURE_COSTS.md.

The separate voiceFeedbackGuard switch controls local automatic mic shutoff for sustained narrow tones. See src/utils/feedback.ts, tests/feedback.test.ts and VOICE_CHAT_FEASIBILITY.md. Check phones for speech false positives and feedback misses at modest volume. Do not generate loud feedback on hardware.
