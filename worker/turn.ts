import type { TurnServer } from '../shared/voice.js';

export interface TurnEnv {
  TURN_ENABLED?: string;
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
}

const ttlSeconds = 7200;
const reuseMs = (ttlSeconds / 2) * 1000;
const allowedUrls = new Set([
  'turn:turn.cloudflare.com:3478?transport=udp',
  'turn:turn.cloudflare.com:3478?transport=tcp',
  'turns:turn.cloudflare.com:5349?transport=tcp',
  'turn:turn.cloudflare.com:443?transport=udp',
  'turn:turn.cloudflare.com:80?transport=tcp',
  'turns:turn.cloudflare.com:443?transport=tcp',
]);

// Extract only the temporary credentials and documented relay endpoints.
// Never forward an upstream error, response body or the long-lived key.
function parseServer(data: unknown): TurnServer | undefined {
  if (!data || typeof data !== 'object' || !('iceServers' in data) || !Array.isArray(data.iceServers)) return;
  for (const server of data.iceServers) {
    if (!server || !Array.isArray(server.urls)) continue;
    const { username, credential } = server;
    if (![username, credential].every((v) => typeof v === 'string' && v.length > 0 && v.length <= 512))
      continue;
    const urls = [...allowedUrls].filter((url) => server.urls.includes(url));
    if (urls.length) return { urls, username, credential };
  }
}

export function createTurnIssuer(env: TurnEnv) {
  const { TURN_ENABLED, TURN_KEY_ID, TURN_KEY_API_TOKEN } = env;
  if (TURN_ENABLED !== 'true' || !TURN_KEY_ID || !/^[a-f0-9]{32}$/i.test(TURN_KEY_ID) || !TURN_KEY_API_TOKEN)
    return;
  const endpoint = `https://rtc.live.cloudflare.com/v1/turn/keys/${TURN_KEY_ID}/credentials/generate-ice-servers`;

  async function issue() {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        // Older Workers reject 'error'. Never forward the bearer token through a redirect.
        redirect: 'manual',
        headers: { Authorization: `Bearer ${TURN_KEY_API_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl: ttlSeconds }),
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) return parseServer(await response.json());
    } catch {
      // Direct voice remains available on provider errors, including timeout.
    }
  }

  // Deduplicate simultaneous joins. Neither the cache nor its keys survive a hub restart.
  const cache = new WeakMap<WebSocket, { until: number; result: ReturnType<typeof issue> }>();
  let windowStart = Date.now();
  let requests = 0;
  return (socket: WebSocket) => {
    const now = Date.now();
    const cached = cache.get(socket);
    if (cached && cached.until > now) return cached.result;
    if (now - windowStart >= 60_000) {
      windowStart = now;
      requests = 0;
    }
    // A guest can open more than one socket. Also bound issuance across the hub.
    if (++requests > 60) return Promise.resolve(undefined);
    const entry = { until: now + 30_000, result: issue() };
    cache.set(socket, entry);
    void entry.result.then((server) => {
      if (server) entry.until = now + reuseMs;
    });
    return entry.result;
  };
}
