/**
 * RNG — the random number generator.
 *
 * Every spin result comes from here. We use the browser/Node crypto API
 * (cryptographically secure) instead of Math.random(), which is predictable.
 *
 * Real casino games use an RNG certified by a testing lab and run it on the
 * SERVER, so the player can't tamper with it. In this learning project it runs
 * in the browser.
 */
export interface Rng {
  /** Returns a whole number from 0 up to (but not including) maxExclusive. */
  int(maxExclusive: number): number;
}

export class CryptoRng implements Rng {
  // Asking crypto for one number at a time is slow, so we fetch 1024 at once.
  private buffer = new Uint32Array(1024);
  private index = this.buffer.length;

  private nextUint32(): number {
    if (this.index >= this.buffer.length) {
      crypto.getRandomValues(this.buffer);
      this.index = 0;
    }
    return this.buffer[this.index++];
  }

  int(maxExclusive: number): number {
    // "Rejection sampling": a plain `x % n` makes small numbers slightly more
    // likely (modulo bias). We throw away the few values that cause the bias.
    const limit = Math.floor(0x1_0000_0000 / maxExclusive) * maxExclusive;
    let x: number;
    do {
      x = this.nextUint32();
    } while (x >= limit);
    return x % maxExclusive;
  }
}

/**
 * A small *seeded* generator (mulberry32). Same seed => same numbers every time.
 * NOT used for spins. We only use it to shuffle the reel strips once, so the
 * strips are fixed data, exactly like in a real game.
 */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
