#!/usr/bin/env bash
# Linux QA only. Local Worker on 3000, coturn in PATH, Playwright and optional wrtc in NODE_PATH.
set -euo pipefail
cd "$(dirname "$0")/.."
command -v turnserver >/dev/null
fixture=$(mktemp -d)
cleanup() {
  if [[ -n "${pid:-}" ]]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  rm -f "$fixture/turn.pid" "$fixture/turn.db" "$fixture/turn.db-shm" "$fixture/turn.db-wal"
  rmdir "$fixture"
}
trap cleanup EXIT
VOICE_TEST_PASSWORD=$(openssl rand -hex 18)
export VOICE_TEST_PASSWORD VOICE_TEST_RELAY=1
# Restrict both the listener and all relay destinations to this machine.
turnserver -n --no-cli --no-tls --no-dtls --no-tcp-relay --no-multicast-peers \
  --listening-ip=127.0.0.1 --relay-ip=127.0.0.1 --listening-port=34789 \
  --min-port=51500 --max-port=51650 --allow-loopback-peers \
  --denied-peer-ip=0.0.0.0-255.255.255.255 --allowed-peer-ip=127.0.0.1 \
  --user="local-qa:$VOICE_TEST_PASSWORD" --lt-cred-mech --realm=localhost \
  --pidfile="$fixture/turn.pid" --userdb="$fixture/turn.db" --relay-threads=1 \
  --log-file=stdout >/dev/null &
pid=$!
sleep 1
kill -0 "$pid"
for count in 2 4 6; do
  VOICE_PLAYERS=$count node --import tsx scripts/check_voice_audio.mjs
done
# This last check needs an environment where a direct browser path is unavailable.
if [[ "${VOICE_CHECK_AUTO:-0}" == 1 ]]; then
  python -u scripts/check_voice.py
fi
