import { expect, it } from 'vitest';
import { FeedbackDetector } from '../src/utils/feedback.js';

function spectrum(bin: number, peak: number, harmonic = -70) {
  const values = new Float32Array(512).fill(-80);
  values[bin] = peak;
  values[bin + 1] = peak - 4;
  values[bin * 2] = harmonic;
  return values;
}

it('reacts to a loud stable narrow tone or an escalating squeal', () => {
  for (const rate of [44100, 48000]) {
    const d = new FeedbackDetector();
    const update = (peak: number) => d.update(spectrum(42, peak), rate / 1024);
    for (let i = 0; i < 6; i++) expect(update(-20)).toBe(false);
    expect(update(-20)).toBe(true);
    d.reset();
    expect([-35, -31, -28, -24].map(update)).toEqual([false, false, false, true]);
  }
});

it('ignores quiet, short, harmonic, moving and low tones and resets on silence', () => {
  for (const tone of [
    () => spectrum(40, -34),
    () => spectrum(32, -20, -27),
    () => spectrum(5, -12),
    (i: number) => spectrum(i % 2 ? 31 : 48, -22),
    (i: number) => spectrum(36, i % 5 ? -16 : -Infinity),
  ]) {
    const d = new FeedbackDetector();
    for (let i = 0; i < 30; i++) expect(d.update(tone(i), 48000 / 1024)).toBe(false);
  }
});
