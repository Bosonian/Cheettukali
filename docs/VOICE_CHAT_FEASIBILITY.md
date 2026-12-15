# Private voice feasibility

Recommendation for now: keep gameplay usable beside a separate call. No audio capture, signalling, service registration or change to the microphone Permissions-Policy. Costs and risks need a separate owner decision.

| Approach | Experience | Limits |
|---|---|---|
| External call | Familiar WhatsApp or phone call independent of the game | No Turup microphone access or relay cost. Switching apps can suspend the browser. Use web reconnect and keep the original browser. |
| WebRTC mesh | One peer connection per remote participant. Four players need 6 connections, six need 15. | Low central media cost, more uploads, CPU, radio use and battery load. ICE candidates can expose network addresses to peers. |
| Managed SFU | One audio upload per player, subscription to remote tracks | More efficient phone uplink, provider sees transport metadata, processing agreement and regional controls required. Usage-dependent cost. |

[MDN protocols](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Protocols) describes ICE, STUN and TURN. Modern Chrome, Firefox and Safari support WebRTC, but test iOS Safari, installed PWAs, Android, Bluetooth, embedded WhatsApp browsers and low-power mode. Microphone requires secure context, user action and permission. Network changes, background timer suspension and device locking can interrupt audio. No real device or packet-loss measurements yet.

An optional future implementation could relay bounded offer, answer and ICE frames through authenticated room sockets with seat checks and rate limits. Never store SDP, candidates or audio. Send only to private opted-in peers, expire credentials on departure, rotate on kick and verify session replacement. STUN helps discover addresses. Symmetric NAT, restrictive corporate networks and firewalls may need TURN and TCP/TLS fallback. Consider relay-only ICE to prevent peer address exposure. Do not promise anonymity or end-to-end privacy through an SFU without independent verification.

Illustrative 40 kb/s per stream including overhead gives 120 kb/s each direction per player in a four-way mesh or 200 kb/s in a six-way mesh. Fifteen minutes with all streams relayed uses about 54 MB or 135 MB of provider egress per table. [Cloudflare Realtime rates](https://developers.cloudflare.com/realtime/sfu/pricing/) checked 15 Dec 2026 list a shared first 1,000 GB monthly then $0.05/GB egress across TURN and SFU. [TURN](https://developers.cloudflare.com/realtime/turn/) has specific exceptions for SFU traffic. Verify availability, credentials and billing per account. At 10k fully relayed six-person matches/month the illustration is ~1,350 GB, about $17.50 beyond the shared allowance. Core cost model assumes zero use.

Before any build require a visible join and mic indicator, mute, deafen, per-peer mute and block, host removal, abuse reporting, easy exit, no recording and a consent/privacy review. Stop all tracks and close connections on leave, navigation, kick or permission revocation. Test denied permissions and voice failure without blocking game actions. Keep voice independent of game reducers and default off even on a rematch.
