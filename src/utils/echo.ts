// A short, user-initiated check of WebRTC volume levels only. No audio samples,
// device identifiers, network addresses, recording or calls to the server.
export type EchoResult = 'possible' | 'unclear' | 'quiet' | 'unsupported';
type Level = { incoming: number; mic: number };

export function assessEcho(levels: Level[]): EchoResult {
  // Look for repeated changes in incoming speech followed by similar changes
  // at the mic within ~400 ms. Shared speech can also match. Never auto-mute.
  if (levels.length < 40 || levels.filter((x) => x.incoming > 0.02).length < 10) return 'unclear';
  const mean = levels.reduce((sum, x) => sum + x.incoming, 0) / levels.length;
  const variation = levels.reduce((sum, x) => sum + (x.incoming - mean) ** 2, 0);
  if (variation / levels.length < 0.0001) return 'unclear';
  if (levels.filter((x) => x.mic > 0.008).length < 6) return 'quiet';
  for (let delay = 0; delay <= 4; delay++) {
    const n = levels.length - delay;
    let x = 0,
      y = 0,
      xx = 0,
      yy = 0,
      xy = 0;
    for (let i = 0; i < n; i++) {
      const a = levels[i].incoming;
      const b = levels[i + delay].mic;
      x += a;
      y += b;
      xx += a * a;
      yy += b * b;
      xy += a * b;
    }
    const scale = Math.sqrt((n * xx - x * x) * (n * yy - y * y));
    if (scale > 0 && (n * xy - x * y) / scale > 0.75) return 'possible';
  }
  return 'unclear';
}

export async function checkEcho(connections: RTCPeerConnection[], signal: AbortSignal): Promise<EchoResult> {
  const levels: Level[] = [];
  try {
    for (let i = 0; i < 60; i++) {
      if (signal.aborted || document.hidden) return 'unclear';
      // Each connection shares the same microphone. Read one full report,
      // and use the audio receiver levels for any additional talkers.
      const [first, ...others] = connections;
      const stats = await first.getStats();
      let incoming = -1,
        mic = -1;
      stats.forEach((row) => {
        if (row.kind !== 'audio' || !Number.isFinite(row.audioLevel)) return;
        if (row.type === 'media-source') mic = row.audioLevel;
        if (row.type === 'inbound-rtp') incoming = row.audioLevel;
      });
      for (const pc of others) {
        for (const receiver of pc.getReceivers()) {
          for (const source of receiver.getSynchronizationSources?.() ?? []) {
            if (source.audioLevel !== undefined) incoming = Math.max(incoming, source.audioLevel);
          }
        }
      }
      if (mic >= 0 && incoming >= 0) levels.push({ mic, incoming });
      if (i === 9 && !levels.length) return 'unsupported';
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return assessEcho(levels);
  } catch {
    return 'unsupported';
  }
}
