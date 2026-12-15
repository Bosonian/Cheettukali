# Verification log

## Baseline 4ec967f

Node 24.22.3. npm ci using a writable temporary cache, npm test (26/26, seven suites), npm run typecheck, npm run build and npm run build:worker passed. Vite JS 434.71 kB (131.88 gzip), CSS 86.17 (17.84 gzip). Built app served locally on Express. One cold headless Chromium 390×844 mobile sample with external scripts blocked at request time had FCP 428 ms, 390px document, solo button bottom 734px and 7/16 buttons below 44px tall. Four network-info, four rooms, one geo call in 11.1 seconds. Two isolated browsers joined and started 28, guest refresh restored the table. These are local observations, not field Core Web Vitals.

## Milestone 1

Typecheck, Worker build, 30 tests passed. Vite entry JS 231.84 kB (74.60 gzip). Chromium on local Wrangler after 11.1 s saw one network-info, zero rooms, one geo, no Google requests and 204 ms FCP in one run. Local backend differs from baseline. Chromium saved the bundle and opened Rummy after going offline. scripts/check_browser.py tested 320/360/390/412/430/768/1280 and landscape 844 in all seven selector languages, favourites, Rummy rules, isolated host/guest QR route and reload, six solo starts. Firefox required a local runner workaround for sandboxed process startup. WebKit needed additional Debian libraries in the temporary runner. Physical device install, actual WhatsApp delivery, GA reports and field performance remain unverified.

## Milestone 2

Typecheck, Worker build and 33 tests passed. scripts/check_social.py used two Chromium contexts on Wrangler to join two-seat Rummy, exchange a Malayalam reaction, drop, export both PNG sizes without a code, and rematch. The first run saw a transient 404 during dist replacement. Reloading Wrangler after build fixed the asset map. Always start preview after building. Audio off. No messages sent.

## Milestone 3

39 tests and type checking passed after removing an unused destructuring binding. Worker build passed. Seeded simulations covered 12 Bluff runs (seat counts 3–6, all bot levels), card conservation, final claims, competing calls, 256 Ludo/Quick runs across 128 movement rule masks, and path uniqueness. Seat counts and bot levels varied across masks, not every Cartesian product. Dedicated Worker tests include full/invalid joins, private hands, simultaneous calls, forged die, stale roll, storage restoration and switch. scripts/check_games.py exercised two isolated Chromium contexts for a Quick Ludo roll, refresh, moving, group switch into Bluff and calling, plus local Ludo handoff and a solo Bluff turn. No duration estimates. Network outages, physical phone sleep and every configurable combination are not fully tested.

## Milestone 4

41 tests passed, including UTC boundary and arithmetic checks. Typecheck and Worker build passed. scripts/check_learning.py exercised hint, undo, Malayalam, tutorial resume, five daily answers and read-only reload in Chromium. Local Wrangler returned 404 for an unknown URL. The lesson path consists of decision scenes with worked examples, not a fully simulated eight-trick deal. Daily puzzles rotate from the same 12 reviewed-by-code prompts, with no streak counter or account.

## Milestone 5

43 tests passed including disabled flags, checkout allowlist, canonical links and JSON-LD parse checks. Typecheck and Worker build passed. npm audit --omit=dev reported zero production advisories in this environment. No payments, external analytics ingestion, CMP or ad traffic tested. The earlier full-install warning included development tooling, which still needs independent review.

## Milestone 6

45 tests passed, including revocation and statistics. Typecheck and both builds passed. scripts/check_club.py joined a saved table from a second browser context, finished a two-seat Rummy game, verified the local result, erased history and removed the guest. The design keeps the history on the observing host device. Voice feasibility only, with no microphone access or relay added.
