# Operating model in USD

15 December 2026. Verified published rates using Cloudflare’s [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) and the [SQLite pricing source](https://github.com/cloudflare/cloudflare-docs/blob/production/src/content/partials/durable-objects/durable-objects-pricing.mdx). The plan, account-wide usage, actual CPU time, logging volume, negotiated rates and allowances remaining are unknown.

| Dimension | Free | Standard paid, $5 monthly base |
|---|---|---|
| Worker requests | 100k/day | 10M/month then $0.30/M |
| CPU | 10ms/invocation | 30M ms/month then $0.02/M ms |
| DO requests | 100k/day | 1M/month then $0.15/M |
| DO duration | 13k GB-s/day | 400k GB-s/month then $12.50/M GB-s |
| SQLite reads | 5M/day | 25B/month then $0.001/M |
| SQLite writes | 100k/day | 50M/month then $1/M |
| Storage | 5 GB | 5 GB-month then $0.20/GB-month |

Static asset requests are free on the assets-first route. An upgrade is a request. Outbound WS messages are free. Inbound application messages count 20:1 for DO billing. SQLite KV puts and deletes count as writes. The global GameHub uses accept() and is ineligible for WebSocket hibernation. At 128 MB continuously resident this is about 10,800 GB-s/day or 324,000 per 30 days irrespective of user count, before additional instances, previews or deployments. A connection per landing is still an expense. Converting to hibernation requires restoring socket bindings, connection flags and game timers safely.

## Assumptions for planning, not measured behaviour

One visit per player daily, two 15-minute games per player, one local and one four-human online. Thus D/4 hosted matches daily for D daily players. Assume four Worker requests per player including geo, capability detection, socket and one retry or other request. Assume 2 ms Worker CPU each, a second upgrade for 10%, 40 incoming actions and 45 heartbeat messages per online player. That is approximately 5.35 DO requests/player plus alarms. Assume 140 state writes including cleanup per hosted match, 20 reads/match on average, 24 KiB per snapshot overwritten in place, two hours of idle retention plus time to cleanup, up to 1000 small saved records. Cache hit ratio 87% of bytes as in the owner sample. No voice, no paid logs, no additional analytics subscription. Model active connections as D/96 average and 4× peak before spectators, idle tabs and automation. Add separate headroom for same-device reconnects, bot-heavy matches, long Ludo sessions and nonplayers.

| Daily players | Avg / peak active sockets | Worker req/day | DO req/day | Writes/day | Free plan under these assumptions | Paid monthly estimate |
|---:|---:|---:|---:|---:|---|---:|
|100|1 / 4|400|535|3,500|Within|$5|
|500|5 / 21|2,000|2,675|17,500|Within|$5|
|1,000|10 / 42|4,000|5,350|35,000|Within|$5|
|5,000|52 / 208|20,000|26,750|175,000|Write cap exceeded|$5|
|10,000|104 / 417|40,000|53,500|350,000|Write cap exceeded|about $5.15|

Rounded overages, excludes tax, domain, account traffic and unmodelled costs. Free limits can fail requests instead of adding fees. **Capacity is a separate constraint.** A single hub caps rooms at 250 including retained rooms. At 10k users, 2,500 rooms/day × 2.25 hours / 24 ≈ 234 rooms on average before peaks. Test hub CPU, memory, restore fan-out and admission failures well before then. No load or availability guarantee.

Track daily Worker invocations by route, CPU p95, WAF events, DO duration, rows written and failures, socket opens per match, concurrent rooms and idle ages. Set alerts at 70% of daily caps. Avoid payload logging, including invite URLs. Check build minutes and Workers Logs sampling separately. If writes dominate, coalesce redundant snapshots before buying capacity. Never defer a confirmed move without recovery. No service purchased.

The direct voice preview adds signalling to the same sockets, with no media bandwidth on the Worker or additional storage operations. Six participants generate up to 30 SDP messages per initial full mesh, plus joins, roster events, mute updates and reconnections. Existing scenarios exclude these additional requests and participants’ mobile data. See VOICE_CHAT_FEASIBILITY.md. No paid relay activated.

Optional TURN is disabled. [Cloudflare pricing](https://developers.cloudflare.com/realtime/sfu/pricing/) lists a shared first 1,000 GB per month for TURN and SFU, then $0.05 per GB of billable egress. Confirm actual account availability and billing before use. Credential requests are outbound Worker fetches. The server limits issuance, but guest identities are replaceable, temporary credentials can be copied until expiry, and request throttling cannot cap bandwidth or spending. Use a separate key per environment and monitor provider usage. See VOICE_CHAT_FEASIBILITY.md for illustrative bandwidth.
