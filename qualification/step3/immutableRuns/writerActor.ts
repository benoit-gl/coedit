/**
 * Generate a private Automerge writer ID from the number of registered actors.
 * The fixed-width count favours appending on sequential opens. Concurrent peers
 * can see the same count, so identity relies on the independent 128 random bits.
 * The prefix has no semantic or causal significance.
 */
export function freshWriterActor(knownActors: number): string {
  if (!Number.isSafeInteger(knownActors) || knownActors < 0)
    throw new RangeError("Expected a nonnegative actor count.");
  const suffix = crypto.getRandomValues(new Uint8Array(16));
  return (
    knownActors.toString(16).padStart(14, "0") +
    Array.from(suffix, (byte) => byte.toString(16).padStart(2, "0")).join("")
  );
}
