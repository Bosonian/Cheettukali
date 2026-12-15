# Product audit at 4ec967f

| Capability | Evidence and limitations |
|---|---|
| Six games | Registry, reducers, bot tests and five UI renderers. Tests pass. Rummy is missing from RulesModal and displays 28 rules. |
| Solo and pass | Same local runner. Variable size games default to four. Privacy curtain separates turns. No local match persistence. |
| Rooms | Two isolated mobile Chromium contexts on Express created, joined, started 28 and reloaded a guest. Normal LAN tables are listed. Public Worker always returns an empty list. Recovery accepted a new token based on nickname or sole empty seat. |
| Invites | QR encoded locally via qrcode. WhatsApp opens a draft, Web Share returns OS handoff, clipboard is a fallback. Delivery unknown. Initial code sits in query. Saved Tables use a fragment. |
| Saved Tables | Three Worker harness tests. Rotatable guest link, host recovery hash, lineup labels, no verified member identity. Not available on LAN. |
| Install/offline | Manifest, icons, beforeinstallprompt, appinstalled and browser help exist. v22 precached shell HTML without its hashed JS/CSS, risking a broken first offline return. OS installation not verified. |
| Languages | en, ml, hi, bn, ta, te, kn profiles. Geo reads CF country/region. No full translation guarantee or native review. |
| Guides | 14 static game HTML files including directory. Live sample accessible with curl. Unknown URLs returned the homepage with 200. |
| Preferences | Local consent flags exist but three Google scripts were requested immediately on a clean profile. Analytics captured some attempts as successes. Provider receipt unverified. |

See TEST_RESULTS.md for measurements. The owner's request counts include bots and repeated visits. Two discovery calls on startup plus a five-second timer even in background and solo explain amplification. A socket opens on every landing. A 20-second heartbeat and retry ceiling of five seconds can compound outages. The aggregate 470 upgrades alone cannot establish reconnect frequency. Python HTTP requests here received 403 where curl returned 200. No WAF attribution or crawler identity can be inferred. Keep protections and compare Cloudflare security events by route and verified bot before any policy change.
