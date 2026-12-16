// Look for a single loud tone that dominates the rest of the speech band.
// This is a conservative warning heuristic, not a way to locate other phones.
export class FeedbackDetector {
  private frequency = 0;
  private frames = 0;
  private firstDb = 0;

  reset() {
    this.frames = 0;
  }

  update(db: Float32Array, binHz: number) {
    const end = Math.min(db.length, Math.ceil(9000 / binHz));
    let peak = -Infinity,
      bin = 0;
    for (let i = Math.ceil(150 / binHz); i < end; i++) {
      if (db[i] > peak) {
        peak = db[i];
        bin = i;
      }
    }
    const hz = bin * binHz;
    // Ignore quiet sounds and most voice fundamentals. Ignore the main
    // lobe of the window when comparing against other notes and harmonics.
    let other = -Infinity;
    for (let i = Math.ceil(150 / binHz); i < end; i++) {
      if (Math.abs(i - bin) > 3) other = Math.max(other, db[i]);
    }
    if (hz < 650 || peak < -36 || peak - other < 16 || !Number.isFinite(peak)) {
      this.reset();
      return false;
    }
    if (!this.frames || Math.abs(hz - this.frequency) > Math.max(binHz, hz * 0.015)) {
      this.frequency = hz;
      this.firstDb = peak;
      this.frames = 0;
    }
    this.frames++;
    // A competing syllable can break dominance even during continuous
    // feedback. Five successive peaks allow a trip between syllables.
    return peak >= -26 && (this.frames >= 5 || (this.frames >= 4 && peak - this.firstDb >= 9));
  }
}

// A side branch of the existing mic only. Never route it to a speaker or
// replace the WebRTC sender. No samples or spectra leave this device.
export function prepareFeedbackGuard(active: () => boolean, trip: () => void) {
  if (typeof AudioContext === 'undefined') return;
  let ctx: AudioContext;
  try {
    ctx = new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  } catch {
    return;
  }

  let source: MediaStreamAudioSourceNode | undefined;
  let timer: number | undefined;
  let closed = false;
  function stop() {
    if (closed) return;
    closed = true;
    window.clearInterval(timer);
    source?.disconnect();
    void ctx.close().catch(() => {});
  }
  function attach(stream: MediaStream) {
    if (closed) return;
    try {
      source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0;
      source.connect(analyser);
      const bins = new Float32Array(analyser.frequencyBinCount);
      const detector = new FeedbackDetector();
      let previous = 0;
      timer = window.setInterval(() => {
        if (closed) return;
        const now = ctx.currentTime;
        if (ctx.state !== 'running' || !active() || now - previous > 0.2) detector.reset();
        if (ctx.state !== 'running' || !active() || now - previous < 0.03) return;
        previous = now;
        analyser.getFloatFrequencyData(bins);
        if (detector.update(bins, ctx.sampleRate / analyser.fftSize)) {
          stop();
          trip();
        }
      }, 50);
    } catch {
      stop();
    }
  }
  return { attach, stop };
}
