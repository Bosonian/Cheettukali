import { useEffect, useRef, useState } from 'react';
import { canOfferCast, chooseDisplay, enableCast } from '../utils/tvCast.js';

export function CastButton({ pair }: { pair: (code: string) => void }) {
  const [context, ready] = useState<Awaited<ReturnType<typeof enableCast>>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<AbortController>();
  useEffect(() => () => pending.current?.abort(), []);
  if (!canOfferCast) return null;
  async function connect() {
    pending.current?.abort();
    const operation = new AbortController();
    pending.current = operation;
    setError('');
    setBusy(true);
    try {
      if (!context) {
        const sender = await enableCast();
        if (!operation.signal.aborted) ready(sender);
      } else {
        const code = await chooseDisplay(context, operation.signal);
        if (!operation.signal.aborted) pair(code);
      }
    } catch {
      if (!operation.signal.aborted)
        setError('Couldn’t connect. Check that the TV and phone are on the same Wi-Fi, or use the QR code.');
    } finally {
      if (!operation.signal.aborted) setBusy(false);
    }
  }
  return (
    <div className="cast-choice">
      <button className="btn btn-primary" type="button" disabled={busy} onClick={connect}>
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="M2 8V5a1 1 0 0 1 1-1h18a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6M2 11a9 9 0 0 1 9 9M2 15a5 5 0 0 1 5 5M2 19h1v1H2z" />
        </svg>
        {busy ? (context ? 'Connecting…' : 'Loading…') : context ? 'Choose TV' : 'Enable Google Cast'}
      </button>
      <small role="status">
        {error ||
          (context
            ? 'Select a nearby TV to share the public board.'
            : 'Loads Google Cast on this device. Choose a TV on your Wi-Fi.')}
      </small>
    </div>
  );
}
