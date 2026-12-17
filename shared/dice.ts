// Reject the incomplete final group of six to avoid modulo bias.
export function fairRoll() {
  const sample = new Uint8Array(1);
  do {
    crypto.getRandomValues(sample);
  } while (sample[0] >= 252);
  return (sample[0] % 6) + 1;
}
