# Cheettukali (ചീട്ടുകളി) 🪔♠️

> **Ad-free, open-source Kerala veranda card game PWA** for playing **28 (ഇരുപത്തിയെട്ട്)** and classic card games with cousins and friends—zero downloads, zero sign-ups, private hands on every phone.

**Live Table:** [cheettukali.bosdeepak.workers.dev](https://cheettukali.bosdeepak.workers.dev) • **License:** [MIT](LICENSE) • **Contributions Welcome:** [Contributing Guide](CONTRIBUTING.md)

---

## Why Cheettukali?

Most mobile card games force every cousin to install a 100 MB app, create accounts, and sit through loud casino popups. **Cheettukali** is built for real family gatherings:

- **5-Second Join on Any Phone**: Share a **WhatsApp invite** or scan the **QR code**—works across iPhone & Android over **Wi-Fi or 4G/5G**, or **100% offline** (Solo vs AI & 1-Device Pass-and-Play).
- **Strictly Private Hands**: Authoritative server-side redaction ensures no device ever receives another player's hand or the hidden trump card (`തുറുപ്പ്`).
- **Kerala Tharavadu Veranda Craft**:
  - Banana-leaf emerald *kora paaya* mat, teakwood rails, and Kasavu cream-and-gold borders.
  - Switchable **Veranda Atmospheres**: 🪔 *Nilavilakku* Lamp Glow, 🌧️ *Monsoon Rain* (with optional soft synthesized rain hush), or 🌿 Classic.
  - **Kanakku (`കണക്ക്`) Score Ledger**: Round-by-round veranda notebook with real partner names (e.g., *Achu & Meenu*).
  - **Cousin Whispers (`💬`)**: Toss classic reactions (`Poli! 🔥`, `Kidu! 👏`, `Sookshicho 👀`, `Chaya break ☕`, `Ente ponno 😅`).
  - **Mobile-First Touch Safety**: Curved card-fan arc, tap-to-select confirmation, synthesized zero-asset Web Audio card snaps, haptic taps, and automatic screen wake lock.

---

## Authentic 28 (Twenty-Eight) Rules Included

- **32-card deck** (`J=3, 9=2, A=1, 10=1, K/Q/8/7=0` = 28 points), counter-clockwise play, 2 partnerships (South+North vs East+West).
- **Two-stage deal**: 4 cards → bidding (14–28, automatic redeal on 4 passes) → hidden face-down trump (`തുറുപ്പ്`) → 4 more cards.
- **Hidden Trump & Reveal Timing**: Void players choose between silent discard or revealing trump (returning the face-down card to the bidder, enforcing mandatory trump play, and counting only post-reveal trumps).
- **Big-Moment Callouts**: `"Cut the Jack! 👑"`, Exact Bid Made, Clean Sweep (All 8 Tricks), and Perfect 28/28.
- **Smart AI Bots**: Automatically fill empty seats when playing with 1–3 humans.

---

## Architecture (Extensible Multi-Game Engine)

```
shared/
  cards.ts            # Universal deck, shuffle & sort primitives
  engine.ts           # CardGameDefinition plugin interface
  protocol.ts         # Typed WebSocket room & reaction protocol
  games/
    twentyEight.ts    # Pure-TS 28 rules engine + AI bot
    index.ts          # Game registry & roadmap (56, Spades, Rummy...)
worker/
  index.ts            # Cloudflare Workers + Free-tier SQLite Durable Object (GameHub)
server/
  index.ts            # Self-hostable local Wi-Fi Node + WebSocket server
src/                  # Mobile-first React + Vite PWA frontend
```

Want to add **56**, **Kazhutha (Donkey)**, **29**, or **13-Card Rummy**? Read [`docs/ADDING_A_GAME.md`](docs/ADDING_A_GAME.md)!

---

## Quick Start

### Local Development
```bash
npm install
npm run dev
```

### Run Local Wi-Fi Server (Zero Internet Needed)
```bash
npm install
npm run build
npm start
```

### Deploy Your Own Instance on Cloudflare Workers (Free Tier)
```bash
npm install
npm run build:worker
npx wrangler@latest login
npx wrangler@latest deploy
```

Or connect your fork directly in **Cloudflare Dashboard → Workers & Pages → Import a repository** with:
- **Build command**: `npm run build:worker`
- **Deploy command**: `npx wrangler@latest deploy`

### Enable Your Patreon Link
Set the build environment variable in Cloudflare (or `.env`):
```
VITE_PATREON_URL=https://www.patreon.com/yourhandle
```
And uncomment your handle in [`.github/FUNDING.yml`](.github/FUNDING.yml) to display the GitHub **Sponsor** button.

---

## Support & Community

Cheettukali is **100% free, open-source (MIT), and ad-free**. If you and your cousins enjoyed a rainy afternoon of 28 on the veranda, consider starring the repo, contributing a new card game, or supporting hosting via Patreon! ☕
