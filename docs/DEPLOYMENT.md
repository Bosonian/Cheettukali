# Preview and release checklist

This branch is for private testing. A local Worker dry run does not publish a version. A GitHub push can trigger Workers Builds. Keep changes local until the owner is ready for public source review.

## Reproduce the preview

Use Node 22.12+ or 24, npm and the checked-in lockfile. Start in the repository root. No private credentials or new infrastructure are necessary for the local tests.

```sh
npm ci
npm audit
npm run typecheck
npm test
npm run build
npm run build:worker
npx wrangler@4.169.1 deploy --dry-run --outdir /tmp/turup-dry
npx wrangler@4.169.1 dev --local --ip 127.0.0.1 --port 3000
```

Open http://127.0.0.1:3000/ in two different browser profiles. Use a fresh local Wrangler state directory for disposable rooms. Do not copy real tables into previews. Restart Wrangler after a rebuild so asset hashes match. For ordinary LAN development use npm run dev instead, with Vite at 5173 proxying to Express at 3000. That server has discoverable rooms and no permanent tables. It is for trusted LANs only.

Run scripts/check_routes.py with Python 3 and the other scripts/check_*.py with Python Playwright, Linux Chromium at /usr/bin/chromium, Firefox and WebKit. Prepare a writable /workspace/shared/turup for screenshots. See TEST_RESULTS.md. Exercise /, /?game=bluff, /?game=ludo, /?game=quick-ludo, /learn/28/, /daily/, /games/, /about and /privacy. Local links only work inside the local environment. A private Cloud preview is limited to its owner. Do not use it as an unrestricted invitation.

## Configuration

- shared/features.ts holds reviewed build switches. Keep ads, audioReactions and support off. Private voice and WhatsNew are enabled. Keep the optional microphone strictly opt-in. See VOICE_CHAT_FEASIBILITY.md. Use the same commit for UI and Worker. Drain rooms before disabling a game. For a permanent retirement also update static editorial links and sitemap. Feature flags do not replace server validation.
- No required new environment variables. Optional public build values in .env.example are VITE_GA_MEASUREMENT_ID (absent uses existing meta ID, empty disables), VITE_CHAYA_3, VITE_CHAYA_5, VITE_CHAYA_10, VITE_ADSENSE_CLIENT, VITE_ADSENSE_SLOT_GUIDE. Never put secrets into Vite values. PORT and CLIENT_PORT apply to LAN. Wrangler binds ASSETS and the existing GAME_HUB. Keep the v1 SQLite migration intact.
- No credentials, account changes, separate database, paid plan or payment integration are required for the proposed preview.

## Before an authorised release

1. Confirm the base is still current, compare the complete diff, record the current production version ID, build settings and recovery contact. Reconcile upstream changes in a branch. Check that the release and rollback support all active games.
2. Run the clean checks above. Confirm GitHub CI on a PR once source publication is authorised. In Cloudflare verify the production branch, asset path dist, build command npm run build:worker, separate preview command npx wrangler preview and isolated GAME_HUB preview binding. Check actual remote preview logs. Never substitute production deploy for preview.
3. Verify on physical iOS and Android phones, a slow connection and WhatsApp. Check join, background return, two tabs, reconnect, removal, every original game, Ludo, Bluff, privacy shield, rematch, switching, offline save and PWA update from the last public build. Run a longer four- and six-person session. Verify no private fields in network metrics or exported results.
4. Obtain owner legal/contact review, regional language and game rule review, and explicit production approval. Check account limits and protections, log redaction, GA4 settings per ANALYTICS.md and lack of external script injection. Keep advertising and payments off. Recheck all dependencies.
5. Schedule a quiet window. Notify testers that existing sockets may reconnect. Only with explicit authorisation merge the reviewed SHA to the production branch and allow the configured Workers Builds production job to run once. Verify the configured production command is npx wrangler deploy. Do not run a second manual deployment.
6. Verify the active version in Cloudflare. Check home, manifest, SW update, guides, sitemap, 404, APIs, WebSocket upgrade, two-device game and saved-table restoration. Confirm analytics silence on refusal and validate opted-in Realtime counts separately. Watch errors, reconnect failures, persistence failures and DO writes. Follow ROLLBACK.md for regressions. Record the actual release date only after verification. AdSense resubmission is a separate owner decision.

## Release notes

Change the release string in src/utils/updates.ts and update the reviewed English and Malayalam highlights in src/components/WhatsNew.tsx together for a meaningful update. Keep that ID stable during build-only changes. Test clean storage, an existing player, standalone mode, direct links and recovery. No push permissions, notification service, forced reload or deployment date inference. Each browser remembers the last note it saw. Existing installs see it on a normal home visit after loading the new build. The footer reopens it. Clear the feature via shared/features.ts if needed.

## Production voice

Production uses a dedicated TURN key and encrypted Worker bindings TURN_ENABLED (true), TURN_KEY_ID and TURN_KEY_API_TOKEN. Retain all three on release. No values belong in wrangler.jsonc or Vite. Verify two fresh muted seats receive separate temporary credentials after the hub refreshes. Allow for several minutes of Durable Object propagation. Confirm joining, count, mic toggle, shared phone exit, rejoin and audio with actual phones. No additional setup is required for this release.

## Optional Cloudflare TURN trial in a separate environment

1. Keep the relay disabled unless the owner approves provider use, cost exposure and privacy terms. No Cloudflare settings are needed for direct calls or local QA. Verify the isolated test Worker and Durable Object namespace, HTTPS, microphone permissions and voice flag. Do not expose a test key to untrusted preview builds.
2. After approval, create a dedicated **Realtime → TURN Server** key for that environment. In its Worker secrets set `TURN_KEY_ID` to the 32-character key ID and `TURN_KEY_API_TOKEN` to that key’s secret. Use only a TURN key secret here. Keep both out of source, browser variables, build logs, screenshots and chat. See [Cloudflare’s instructions](https://developers.cloudflare.com/realtime/turn/generate-credentials/).
3. Set the Worker runtime variable `TURN_ENABLED` to the string `true` for that environment only. Leave it absent elsewhere. Verify account pricing and configure usage alerts. Publish only to the approved test environment.
4. Use two real devices, iOS Safari and Android Chrome, on different networks. Check both direct audio and a restricted network where WebRTC stats confirm a selected candidate of type `relay`. Verify two-way speech, mute, removal, background return, microphone teardown and continued gameplay with a failed call. Repeat with four and six participants. Verify aggregate TURN usage in Cloudflare. Do not share full WebRTC diagnostics.
5. Turn the flag off and verify fresh calls still work directly where networks permit. Extended calls can require a voice rejoin as credentials expire. Resolve any device or privacy issues before requesting a separate public release.

## TV shortcuts and optional Google Cast

1. For QR, Copy TV link and Remember this TV, leave VITE_CAST_APP_ID empty. Enable party and rememberTv in shared/features.ts. Ship client and room server together. Use HTTPS for clipboard support. Try the phone and TV in different browser profiles on the same origin. On a local server at port 3000 run the following.

```sh
TURUP_LOCAL_URL=http://127.0.0.1:3000 BROWSERS="chromium firefox webkit" python scripts/check_tv_shortcuts.py
TURUP_LOCAL_URL=http://127.0.0.1:3000 BROWSERS=chromium python scripts/check_party.py
```

2. For a simulated Cast test only, create a separate disposable working copy and run `VITE_CAST_APP_ID=ABC12345 npm run build`, then `PORT=3027 npm start`. In another terminal run `TURUP_LOCAL_URL=http://127.0.0.1:3027 python scripts/check_tv_shortcuts.py --cast`. The fixture intercepts Google SDK requests. Never ship this test ID.
3. Before live device testing obtain owner approval for registration, any Google fee and externally accessible hosting. In the [Cast SDK Developer Console](https://cast.google.com/publish/) register a **Custom Web Receiver** and the test hardware following [Google’s registration guide](https://developers.google.com/cast/docs/registration). Use an approved HTTPS test origin with /tv/cast/ as its receiver URL. Both phone and receiver must reach the same origin without a workspace login. The private development preview cannot serve as that receiver.
4. Put the **public** application ID in VITE_CAST_APP_ID at build time for that environment. Keep googleCast enabled. Rebuild, check /tv/cast/ and /ws, and use Chrome on Android or desktop with the registered TV on the same Wi-Fi. Test Play on TV → Enable Google Cast → Choose TV, cancellation, private cards, board games, ending the session, reconnecting, blocked SDK and QR fallback. Verify the TV actually returns control after the host stops sharing. Use browser pairing for iPhone or unsupported TVs.
5. The proposed production receiver is https://turup.app/tv/cast/ after a separately approved release. Confirm Google publication, the correct origin, privacy disclosures and physical tests before enabling the production sender. Keep the ID absent from ordinary builds until ready. No registration, Google publication or production deployment is part of local verification.

See the official [Web Sender](https://developers.google.com/cast/docs/web_sender) and [Web Receiver](https://developers.google.com/cast/docs/web_receiver/basic) guides.
