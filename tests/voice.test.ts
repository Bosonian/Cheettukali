import { expect, it, vi } from 'vitest';
import { VoiceSession } from '../src/utils/voice.js';

it('stops late microphone grants after a player has already left', async () => {
  const stop = vi.fn();
  const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop }] }));
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.stubGlobal('window', globalThis);
  try {
    const send = vi.fn(() => true);
    const call = new VoiceSession('p', send, () => {});
    call.join();
    call.receive({ type: 'voice_roster', members: [{ id: 'one', playerId: 'p', muted: true }] });
    expect(getUserMedia).not.toHaveBeenCalled();
    const pending = call.toggleMic();
    call.leave();
    await pending;
    expect(stop).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalledWith({ type: 'voice_mute', muted: false });
  } finally {
    vi.unstubAllGlobals();
  }
});
