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

## Combined development build

- Node 24.22.3, Vitest 4.1.12. Clean npm ci, npm audit, npm test (46/46, 13 suites), npm run typecheck, npm run build and npm run build:worker passed. The earlier full audit's 3 moderate, 1 high and 2 critical development findings cleared after upgrading only the Vitest dependency and its lockfile graph. No production dependency was added. Local Wrangler 4.169.1 dry-run resolved GAME_HUB and ASSETS. No publish, GitHub CI or account operations.
- Entry JS 259.06 kB (84.40 kB gzip, down 36% compressed from baseline). CSS 92.84 kB (19.40 gzip). Additional engines, table renderers and offline saves are separate. One 390px cold Chromium run observed first contentful paint 244 ms, one network-info, one geo, zero room-list and zero Google requests over 11.1 s, plus one socket. Different local servers and shared hardware make timing illustrative.
- scripts/check_browser.py passed on Chromium, Firefox and WebKit. All seven languages at eight viewport sizes with no page overflow. Favourites, Rummy rules, QR URL, independent host and guest joining 28, refresh and all nine solo starts. Chromium also transferred a seat to a second tab without the old tab taking it back on reload, and saved games then launched Rummy offline. The initial duplicate-tab test used Playwright’s single-page shortcut and failed in the harness. It now creates explicit contexts. Headless checks do not replace physical touch, device sleep, iOS standalone, assistive technology or WhatsApp testing.
- scripts/check_analytics.py passed using local files with the production hostname intercepted and all outgoing traffic blocked. It checked the consent barrier, single tag, QR entry, private fields, opt-out and local exclusion via the event queue. No Google receipt or historic traffic inferred. scripts/check_games.py, check_social.py, check_learning.py and check_club.py passed in Chromium against the combined Worker. No real invites or payments.
- scripts/check_routes.py passed 23/23 after missing metadata fixes. A temporary axe-core scan at 390×844 reported an invalid dialog role on an aside. Changed the host element and reran on /, /daily/, /learn/28/ and /games/ludo with zero reported violations. This was an initial-page sample, not a full accessibility evaluation.
- Remaining coverage includes full human games, every combination of lobby options, cross-version clients, storage failure, prolonged offline/background recovery, realistic load and physical phones. Ludo simulations exercise movement switches, not the live 60-second timeout under each mask. No claim of production reliability, engagement, AdSense approval or revenue.

The final Rummy export run verified both seat penalties, hidden names by default, Malayalam opt-in and font availability. A failure-injection test rejected two room snapshot writes and verified the connected host warning and last persisted state after a simulated restart. A failed older snapshot did not overwrite a successful return to the lobby. The final Worker passed typecheck and local packaging (46.80 KiB gzip). A hard platform reset remains a separate failure mode.
