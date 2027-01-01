# Monetisation Preparation & Rollout Plan

Context: Google AdSense rejected `turup.app` for **Low value content**, and current organic traffic is small. Monetising too early adds compliance and UX overhead for negligible return.

**Correct sequence:**
1. **Content, SEO, and retention quality first** — make every indexed page complete, consistent, and worth landing on.
2. **Optional "Buy me a chaya" tips second** — one-time €3 / €5 / €10 hosted links after legal/tax clearance.
3. **Editorial ads later** — only after organic guide traffic is meaningful and a Google-certified CMP is in place.

Both `features.ads` and `features.support` remain **`false`** in `shared/features.ts`.

---

## 1. What Changed in This Pass

### SEO & Content Consistency
- **`public/games/bluff.html`**, **`public/games/ludo.html`**, **`public/games/family-boards.html`**: Added `og:type`, `og:site_name`, `twitter:card`, `google-adsense-account` meta, valid JSON-LD (`FAQPage`, `BreadcrumbList`, `Article`), and visible FAQ sections matching the `FAQPage` JSON-LD verbatim (consistent with sibling guides). Added the standard `<footer>` (`About`, `Privacy`, `Contact`) to `family-boards.html`.
- **`public/games/index.html`**: Updated `<title>`, `<h1>`, intro copy, meta `description`, and `og:description` to include board games (Bluff, Ludo, Snakes & Ladders, and Four in a Row), added `og:site_name` and `twitter:card`, and added the `/contact` footer link.
- **13 older guides** (`indian-rummy`, `indian-rummy-rules`, `28-card-game`, `29-card-game`, `bhabhi-donkey`, `callbreak`, `56-card-game`, `28-rules-malayalam`, `kazhutha-malayalam`, `bhabhi-thulla-hindi`, `callbreak-hindi`, `29-tash-bengali`, `28-vs-29-card-game`): Replaced stale `"Explore All 6 Free Games"` CTA copy with `"Explore All Free Games"`, updated `/games` nav/breadcrumb links to `/games/`, and updated `<footer class="seo-foot">` to include `/games/`, `/games/bluff`, `/games/ludo`, `/games/family-boards`, and `/contact`.
- **`public/about.html`**: Added Snakes & Ladders and Four in a Row to the games grid and added `/contact` to the footer.
- **`public/manifest.webmanifest`**: Updated `name` and `description` to reflect the current card and board game roster.
- **`index.html`**: Expanded `<meta name="keywords">` and `<noscript>`/fallback copy to cover Bluff, Ludo, Quick Ludo, Snakes & Ladders, and Four in a Row.
- **`src/components/HomeScreen.tsx`**: Added footer navigation links to Bluff, Ludo, and Snakes & Four in a Row guides, and updated the footer tagline to `"Card & Board Games"`.

### Chaya Support Readiness (Flag Still `false`)
- **`src/components/Support.tsx`**: Updated support tiers from €1 / €3 / €5 to **€3 / €5 / €10** (reducing relative fixed payment-processor fees on small tips) using `VITE_CHAYA_3`, `VITE_CHAYA_5`, and `VITE_CHAYA_10`. Preserved `approvedCheckout` allowlist (`buy.stripe.com`, `www.paypal.com`), tightened it to require no custom port and a non-root checkout path (`pathname.length > 1`), and preserved the `features.support` gate.
- **`.env.example`**, **`src/vite-env.d.ts`**, **`docs/DEPLOYMENT.md`**, **`docs/NEXT_SESSION.md`**: Synced variable names to `VITE_CHAYA_3`, `VITE_CHAYA_5`, `VITE_CHAYA_10` (and typed `VITE_ADSENSE_SLOT_GUIDE`).
- **`src/config/community.ts`**: Removed stale `VITE_PATREON_URL` / `patreon` hook and comments.
- **Post-match & Daily 28 placements**: Replaced stale Patreon links in `TwentyEightTable.tsx`, `FiftySixTable.tsx`, and `DonkeyTable.tsx` with `<Support />`, and added `<Support />` cleanly to post-match overlays in `CallbreakTable.tsx`, `RummyTable.tsx`, `SocialTable.tsx`, `FamilyBoards.tsx`, and the Daily 28 completion section in `src/Study.tsx` (plus layout/spacing rules in `src/styles/app.css`, `src/styles/family.css`, and `src/styles/study.css`). With `features.support === false`, `<Support />` renders `null` everywhere.

### Privacy Truthfulness
- **`public/privacy.html`**: Updated the effective date to January 2027, updated the game list to include Snakes & Ladders and Four in a Row, and clarified that advertising and optional support links are currently disabled and Turup does not collect payment details.

---

## 2. Guide Funnel Measurement Gap (Intentionally Not Hacked)

Static guide pages under `/games/*.html` were **not** given a client-side tracking script in this pass.

**Why:**
- Turup's consent banner (`ConsentBanner.tsx`) lives in the React SPA on `/`, not on static HTML guides.
- Reading `localStorage.turup_cookie_consent_v1` silently on static guide pages would only measure **returning players who already opted in on `/`**, missing 100% of first-time organic search visitors landing on a guide — the exact cohort needed to evaluate a guide funnel.
- Injecting a custom consent banner into 17 static HTML pages would duplicate UI, degrade Core Web Vitals on static pages, and still not satisfy Google's certified TCF CMP requirement later.

**What works today with zero new trackers or fingerprinting:**
1. **Search → Guide landing:** Use **Google Search Console** (impressions, clicks, CTR, average position per `/games/*` URL).
2. **Guide pageviews:** Use **Cloudflare Dashboard / Workers & Assets route analytics** (server-side HTTP request counts by path, no cookies or JS).
3. **Guide → App → Gameplay:** Clicking any `/?game=...` CTA from `/games/*` passes same-origin `document.referrer` (via `Referrer-Policy: strict-origin-when-cross-origin` in `public/_headers`), so `src/utils/analytics.ts` already tags opted-in sessions with `entry_source: 'guide'` on `landing_viewed`, `game_started`, and `game_completed`.

**Future option:** If a lightweight site-wide consent surface or certified CMP is added later, static guides can post allowlisted `guide_viewed` / `guide_play_clicked` events through the existing isolated `/metrics` iframe (`public/metrics.html`) after consent.

---

## 3. Remaining Blockers Before Enabling Support or Ads

See `docs/PRIVACY_REVIEW.md` for legal references. Do not enable `features.support` or `features.ads` until the relevant blockers are cleared.

| Blocker | Blocks | Action Required |
| :--- | :--- | :--- |
| **Impressum (DDG §5 / MStV §18)** | Chaya tips & Ads | Publish a lawful German Impressum page (`/impressum`, linked from Home, About, Privacy, and guides) with responsible name, serviceable address, direct contact, and any required register/tax details after legal review. A GitHub link is not sufficient. |
| **German Tax & Gewerbe Check** | Chaya tips & Ads | Voluntary support tips and ad income are not charitable donations. Confirm *Gewerbeanmeldung*, income tax treatment, bookkeeping, and VAT / *Kleinunternehmerregelung* (UStG §19) with a German tax adviser (*Steuerberater*). |
| **Hosted Payment Links** | Chaya tips | Create 3 one-time payment links (€3, €5, €10) on Stripe Payment Links (preferred for lower EEA fees) or PayPal. Verify test checkout, currency display for India/UAE/US/EU, receipt wording, and refund terms. Set `VITE_CHAYA_3`, `VITE_CHAYA_5`, `VITE_CHAYA_10` in Cloudflare build env, update `public/privacy.html` to name the processor, then set `features.support = true`. |
| **Certified TCF v2.2 CMP** | Ads (EEA/UK/CH) | Turup's custom `ConsentBanner.tsx` is not a Google-certified CMP. Integrate a Google-certified CMP that drives `window.turupPublisherConsent()` and dispatches `turup-publisher-consent` (used by `public/editorial.js`), test denial and withdrawal, and confirm zero ad requests before consent. |

---

## 4. AdSense Re-Review Checklist

Do **not** request AdSense re-review until every item below is complete:

- [ ] **Substantial original editorial content on all indexed guides:** Expand newer, shorter guides (`public/games/bluff.html`, `ludo.html`, `family-boards.html`) with structured rules tables, strategy sections, and deeper worked examples comparable in depth to `28-card-game.html` and `indian-rummy.html`.
- [ ] **Metadata & crawl hygiene:** Run `python scripts/check_routes.py` against a local Worker build to confirm all 24 `sitemap.xml` URLs return HTTP 200 (no redirects), valid canonicals, unique titles/descriptions, and valid JSON-LD.
- [ ] **Trust & legal pages:** Verify `/about`, `/contact`, `/privacy`, and `/impressum` are live, linked from every page footer, and consistent with actual features (no claims of live ads before approval).
- [ ] **Meaningful organic traffic:** Wait until Google Search Console shows steady indexing and real search impressions/clicks across guide pages; re-applying with near-zero traffic risks another "Low value content" rejection.
- [ ] **AdSense account hygiene:** Verify `public/ads.txt` (`pub-5991349975228396`) is reachable at `https://turup.app/ads.txt`, and **disable Auto Ads** in AdSense so ads never inject onto gameplay tables, lobbies, or modals.
- [ ] **Consent & placement discipline:** Keep `features.ads = false` until a certified CMP is wired into `public/editorial.js` and verified on desktop and mobile. Start with a single editorial guide slot (`VITE_ADSENSE_CLIENT` + `VITE_ADSENSE_SLOT_GUIDE` on `28-card-game.html`), never inside active gameplay.

---

## 5. Growth & Content Next Steps

1. **Deepen high-intent guides first:** Expand `bluff.html`, `ludo.html`, and `family-boards.html` (and add a dedicated `snakes-and-ladders` or `four-in-a-row` breakdown if search queries split), plus high-demand regional-language guides (e.g., Malayalam/Hindi/Tamil guides for Rummy, 56, Ludo, and Bluff).
2. **Search Console indexing pass:** Submit `https://turup.app/sitemap.xml` in Google Search Console, inspect newly updated URLs (`bluff`, `ludo`, `family-boards`, `/games/`), and monitor query CTR and impressions monthly.
3. **Organic sharing & retention loops:** Focus on what naturally brings groups back — WhatsApp room links, `ResultShare` victory cards, `Daily 28` shareable 5-puzzle grids, `Saved Tables` for regular family groups, and TV screen mode for gatherings.
4. **Activate Chaya tips before ads:** Once Impressum and German tax questions are resolved, enable `features.support` with €3 / €5 / €10 Stripe Payment Links and track `support_button_clicked` in GA4 (for opted-in sessions) alongside actual Stripe conversions.
5. **Revisit AdSense only at scale:** Re-evaluate editorial ads once monthly organic guide pageviews are large enough to justify CMP friction and maintenance overhead.
