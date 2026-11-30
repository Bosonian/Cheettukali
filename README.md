# Turup (`turup.app`) ♠️👑

> **India's free, geo-adaptive multiplayer card room Web App (PWA)** — play **28, 13-Card Indian Rummy, 29, Bhabhi / Kazhutha (Donkey), Callbreak (Lakdi), and 56** with friends across iPhone & Android, or solo vs smart AI bots. Zero app-store downloads, zero real money, strictly private hands on every phone.

**Live App:** [turup.app](https://turup.app) • **Game Guides:** [turup.app/games/](https://turup.app/games/) • **Developer Handbook:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) • **License:** [MIT](LICENSE)

---

## Included Games (6 Playable Classics)

| Game | Players | Highlights |
| :--- | :--- | :--- |
| **28 (Twenty-Eight / ഇരുപത്തിയെട്ട്)** | 4P (2v2) | 32-card deck (`J=3, 9=2, A=1, 10=1`), hidden Turup, bids 14–28, Kanakku ledger |
| **13-Card Indian Rummy** | 2–6P FFA | Pure Sequence, Wild & Printed Jokers, Auto-Group hand analyzer, 80-pt cap, First/Middle Drop |
| **29 (Twenty-Nine / ২৯ তাস)** | 4P (2v2) | Bengal/East classic with 16–29 bidding & +1 Last Trick bonus |
| **Bhabhi / Thulla / Kazhutha (Donkey)** | 3–6P FFA | 52-card getaway chaos, `A♠` lead, instant `Vettu! / Thulla!` pile pickup |
| **Callbreak (Lakdi / कॉल ब्रेक)** | 4P FFA | Spades always trump, forced beat & over-trump rules, 5-round scoreboard |
| **56 (Fifty-Six / അമ്പത്തിയാറ്)** | 6P (3v3) | 48-card double deck, 56 points, bids 28–56, first-played duplicate tiebreaker |

---

## Key Features

- **Bridges iPhone & Android Without App Stores**: Lightweight Progressive Web App (`Install App` 1-tap on Android, 2-tap on iPhone Safari) with edge-to-edge full-screen play and offline AI support.
- **Pan-India Geo-Adaptive Experience**: Auto-adapts game order, local aliases (*Kazhutha / Bhabhi / Gadha / Kazhudhai / Gadidha / Kathe*), UI labels, and regional table whispers across **7 languages** (`English, മലയാളം, हिन्दी, বাংলা, தமிழ், తెలుగు, ಕನ್ನಡ`).
- **Rock-Solid Multiplayer Rooms**: Hosted on Cloudflare Workers + SQLite Durable Objects (`GameHub`) with SQLite room persistence, 20s mobile WebSocket heartbeats, private-by-code rooms, QR & WhatsApp invite links, and mid-hand reconnect failsafe.
- **Table Craft**: Synthesized zero-asset Web Audio sounds, switchable Veranda Atmospheres (Lamps / Monsoon Rain / Classic), configurable idle-turn screen flash alert, and readable non-repetitive anime heroic cut-ins.

---

## Quick Start

```bash
# Install dependencies
npm install

# Run typecheck (client + server + worker) and unit tests (6 suites, 19 tests)
npm run typecheck
npm test

# Local development (Vite + local WebSocket server)
npm run dev

# Build for Cloudflare Workers
npm run build:worker
npx wrangler@latest deploy
```

For the full architecture map, how to add new games, Durable Object persistence details, Analytics/Consent Mode v2/AdSense setup, and roadmap, see **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.
