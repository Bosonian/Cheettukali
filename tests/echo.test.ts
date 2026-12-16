import { afterEach, expect, it, vi } from 'vitest';
import { assessEcho, checkEcho } from '../src/utils/echo.js';

const speech = Array.from({ length: 60 }, (_, i) => (i % 7 < 3 ? 0.02 + (i % 5) * 0.06 : 0));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('flags a possible delayed echo while distinguishing a quiet mic and unrelated talk', () => {
  expect(assessEcho(speech.map((incoming, i) => ({ incoming, mic: (speech[i - 2] ?? 0) * 0.3 })))).toBe(
    'possible',
  );
  expect(assessEcho(speech.map((incoming) => ({ incoming, mic: 0.002 })))).toBe('quiet');
  expect(assessEcho(speech.map((incoming, i) => ({ incoming, mic: i % 2 ? 0.15 : 0 })))).toBe('unclear');
  for (const incoming of [0, 0.15]) {
    expect(assessEcho(speech.map((mic) => ({ incoming, mic })))).toBe('unclear');
  }
});

it('stops sampling when cancelled, hidden, or audio levels are unavailable', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', { hidden: false });
  const control = new AbortController();
  const getStats = vi.fn(async () => new Map());
  const peer = { getStats } as unknown as RTCPeerConnection;
  const check = checkEcho([peer], control.signal);
  await vi.advanceTimersByTimeAsync(1200);
  expect(await check).toBe('unsupported');
  expect(getStats).toHaveBeenCalledTimes(10);
  vi.stubGlobal('document', { hidden: true });
  expect(await checkEcho([peer], control.signal)).toBe('unclear');
  vi.stubGlobal('document', { hidden: false });
  control.abort();
  expect(await checkEcho([peer], control.signal)).toBe('unclear');
  expect(getStats).toHaveBeenCalledTimes(10);
});
