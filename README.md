# Cheettukali — Multiplayer Card Game PWA

A Progressive Web App (PWA) for playing classic card games with friends on your phones—starting with **28 (Twenty-Eight)** and built on a modular card game engine (`shared/engine.ts`) so more games (56, Spades, 13-Card Rummy, etc.) plug right into the same lobby and multiplayer transport.

Works in **two ways**:
1. **Cloudflare Workers + Durable Objects (Recommended)**: Free automatic HTTPS so every phone can install Cheettukali as a PWA, scan a QR code, and play with strictly private hands—no laptop/server needed.
2. **Local Wi-Fi Node Server**: Run locally on a laptop for 100% offline LAN play (plus offline Solo vs AI and 1-device Pass & Play built right into the PWA).

---

## Features

- **Real-Time Multi-Device Rooms**:
  - 4-letter room codes, instant QR code invite links, and live table discovery (`/api/rooms`).
  - Interactive 4-seat lobby so partners sit across from each other (South+North vs East+West).
  - Auto-reconnect on refresh or phone screen lock; AI bots fill any empty seats.
- **Authentic 28 (Twenty-Eight) Rules**:
  - 32-card deck (`J=3, 9=2, A=1, 10=1, K/Q/8/7=0` = 28 points), counter-clockwise turn order.
  - Two-stage deal (4 cards → bidding 14–28 → hidden face-down trump → 4 more cards), automatic redeal on 4 passes.
  - Void-suit **Discard** vs **Reveal Trump** with mandatory trump play, exact reveal-timing trick precedence, and strict server-side hand redaction.
  - Tiered match stakes (`14–19 = 1 pt`, `20–23 = 2 pts`, `24–28 = 3 pts`) and Last Trick viewer.
- **Installable PWA**:
  - `manifest.webmanifest`, PNG/SVG icons, and `sw.js` service worker.

---

## Deploying to Cloudflare (Free Tier, ~2 Minutes)

This repository is pre-configured with [`wrangler.jsonc`](wrangler.jsonc) using **Cloudflare Workers Static Assets + Free-Tier SQLite Durable Objects (`GameHub`)**.

### Option A: Connect Directly from Cloudflare Dashboard (Easiest — Auto-Deploys on Every Push)

1. Push this repository to GitHub (`https://github.com/Bosonian/Cheettukali.git`).
2. Sign in to the [Cloudflare Dashboard](https://dash.cloudflare.com/) (free account).
3. In the left sidebar, go to **Compute (Workers) → Workers & Pages** → click **Create**.
4. Choose **Import a repository** (Connect to Git) → authorize GitHub → select **`Bosonian/Cheettukali`**.
5. Configure the build settings:
   - **Project name**: `cheettukali`
   - **Production branch**: `main`
   - **Build command**: `npm run build:worker`
   - **Deploy command**: `npx wrangler deploy`
6. Click **Save and Deploy**.
7. In ~1 minute, Cloudflare gives you a live HTTPS URL like `https://cheettukali.<your-subdomain>.workers.dev`!
   - Open it on your phones → tap **Add to Home Screen** (installs as a full-screen PWA!) → Host a 28 table → friends scan the QR code and play.

> **Free Tier Note**: `wrangler.jsonc` uses `new_sqlite_classes: ["GameHub"]`, which is supported on Cloudflare's **Workers Free plan** (no credit card required).

### Option B: Deploy from Your Terminal with Wrangler CLI

```bash
npm install
npm run build:worker
npx wrangler login
npx wrangler deploy
```

---

## Local Wi-Fi Development / Offline LAN Mode

```bash
npm install
npm run build
npm start
```

Starts the local Express + WebSocket server on port `3000` and prints your local Wi-Fi URL (`http://192.168.x.x:3000`). For hot-reload development:

```bash
npm run dev
```

---

## Adding More Card Games

1. Implement `CardGameDefinition` in `shared/games/<yourGame>.ts`.
2. Register it in `GAME_REGISTRY` and `GAME_CATALOG` in `shared/games/index.ts`.
3. Add a table renderer component in `src/components/` for that `gameId`.

---

## Monetization (Google AdSense on Your Custom Domain)

Cheettukali includes graceful, non-gameplay `<AdSlot />` placements (Home footer, Lobby footer, and Round Summary) plus crawlable [`/about.html`](public/about.html), [`/privacy.html`](public/privacy.html), and [`/ads.txt`](public/ads.txt). Ads stay completely hidden until configured:

1. Attach your custom domain (e.g. `cheettukali.in` / `cheettukali.com`) to your Cloudflare Worker under **Workers & Pages → cheettukali → Settings → Domains & Routes**.
2. Submit your domain in [Google AdSense](https://www.google.com/adsense/).
3. Once approved, uncomment and update your Publisher ID in `public/ads.txt`, then add these build environment variables in **Cloudflare Dashboard → cheettukali → Settings → Build → Variables and secrets**:
   - `VITE_ADSENSE_CLIENT=ca-pub-xxxxxxxxxxxxxxxx`
   - `VITE_ADSENSE_SLOT_HOME=<display-slot-id>`
   - `VITE_ADSENSE_SLOT_LOBBY=<display-slot-id>`
   - `VITE_ADSENSE_SLOT_ROUND=<horizontal-slot-id>`
4. Trigger a redeploy—ads automatically appear only in the non-intrusive slots and stay hidden while offline.
