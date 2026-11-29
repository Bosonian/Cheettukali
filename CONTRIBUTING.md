# Contributing to Cheettukali (ചീട്ടുകളി)

Thank you for helping build an ad-free, open-source Kerala card game table for families and cousins everywhere!

## Great Ways to Contribute

- **Add a new classic card game**: **56 (Fifty-Six)**, **Kazhutha (Donkey)**, **29**, **40**, **13-Card Rummy**, or **Spades** — see [`docs/ADDING_A_GAME.md`](docs/ADDING_A_GAME.md).
- **House rules & variants**: 6-player 28, marriage/honours bonuses, or custom bid ranges.
- **UI/UX & Accessibility**: Better tablet/landscape ergonomics, Malayalam language toggle, or theme refinements.
- **Bot AI improvements**: Smarter trump counting and partner signaling in `shared/games/twentyEight.ts`.

## Local Development

```bash
git clone https://github.com/Bosonian/Cheettukali.git
cd Cheettukali
npm install
npm run dev
```

- Frontend runs on `http://localhost:5173` (proxying `/ws` and `/api` to the local server on `:3000`).
- For a production-like local Wi-Fi server: `npm run build && npm start`.

## Before Opening a Pull Request

Please verify all checks pass:

```bash
npm run typecheck
npm test
npm run build:worker
```

Keep game logic pure inside `shared/games/` (zero browser or Node.js imports) so the exact same engine runs seamlessly on Cloudflare Workers Durable Objects, the local LAN server, and offline PWA mode!
