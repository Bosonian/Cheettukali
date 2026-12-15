# Turup (`turup.app`) ♠️👑

India’s Game Night. Anywhere.

Free browser games for friends and families. No registration, downloads or money stakes. This development branch includes Bluff, Ludo, Quick Ludo, daily 28 puzzles and bilingual practice. See [the handoff](docs/NEXT_SESSION.md) for what has been tested and what remains private.

**Live App:** [turup.app](https://turup.app) • **Game Guides:** [turup.app/games/](https://turup.app/games/) • **Developer Handbook:** [docs/CURRENT_ARCHITECTURE.md](docs/CURRENT_ARCHITECTURE.md) • **License:** [MIT](LICENSE)

---

## Games in this branch

| Game | Players | Highlights |
| :--- | :--- | :--- |
| **28 (Twenty-Eight / ഇരുപത്തിയെട്ട്)** | 4P (2v2) | 32-card deck (`J=3, 9=2, A=1, 10=1`), hidden Turup, bids 14–28, Kanakku ledger |
| **13-Card Indian Rummy** | 2–6P FFA | Pure Sequence, Wild & Printed Jokers, Auto-Group hand analyzer, 80-pt cap, First/Middle Drop |
| **29 (Twenty-Nine / ২৯ তাস)** | 4P (2v2) | Bengal/East classic with 16–29 bidding & +1 Last Trick bonus |
| **Bhabhi / Thulla / Kazhutha (Donkey)** | 3–6P FFA | 52-card getaway chaos, `A♠` lead, instant `Vettu! / Thulla!` pile pickup |
| **Callbreak (Lakdi / कॉल ब्रेक)** | 4P FFA | Spades always trump, forced beat & over-trump rules, 5-round scoreboard |
| **56 (Fifty-Six / അമ്പത്തിയാറ്)** | 6P (3v3) | 48-card double deck, 56 points, bids 28–56, first-played duplicate tiebreaker |
| [Bluff](docs/GAME_RULES_BLUFF.md) | 3–6 | Face-down declarations, challenges and three bot levels |
| [Ludo](docs/GAME_RULES_LUDO.md) | 2–4 | Four tokens, configurable house rules and server dice online |
| Turup Quick Ludo | 2–4 | Two tokens with any-roll entry by default |

---

## Key Features

- Play solo, pass a shared phone or invite friends to a table. Use Save games offline before going offline.
- Switch games as a group in a temporary lobby. On the Worker, Saved Tables support repeat invites and optional host-device history.
- Choose one of seven regional profiles. Some controls are still English. The interactive 28 lessons support English and Malayalam.
- Share a result with names hidden by default. Optional direct voice is in private testing. Recorded reactions, ads and checkout are disabled. Returning browsers can reopen What’s new in the lobby footer.

---

## Quick Start

```bash
# Install dependencies
npm ci

# Run typecheck (client + server + worker) and unit tests
npm run typecheck
npm test

# Local development (Vite + local WebSocket server)
npm run dev

# Build for Cloudflare Workers
npm run build:worker
npx wrangler@4.169.1 dev --local --port 3000
```

See [preview and deployment](docs/DEPLOYMENT.md), [test results](docs/TEST_RESULTS.md), [privacy](docs/PRIVACY_REVIEW.md) and [analytics](docs/ANALYTICS.md). Do not use the historic handbook for deployment or tracking settings.
