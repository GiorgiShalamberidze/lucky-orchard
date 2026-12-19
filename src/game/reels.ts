/**
 * Reel strips: the long lists of symbols on each reel.
 *
 * We build them from REEL_WEIGHTS and shuffle them with a FIXED seed, so the
 * strips are identical every time the game loads (real games ship fixed strips).
 */
import { REEL_WEIGHTS } from './config.ts';
import { seededRandom } from './rng.ts';
import { SYMBOLS, type SymbolId } from './symbols.ts';

function buildStrip(weights: Record<SymbolId, number>, seed: number): SymbolId[] {
  const strip: SymbolId[] = [];
  for (const symbol of SYMBOLS) {
    for (let i = 0; i < weights[symbol]; i++) strip.push(symbol);
  }
  // Fisher–Yates shuffle using the seeded generator.
  const random = seededRandom(seed);
  for (let i = strip.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [strip[i], strip[j]] = [strip[j], strip[i]];
  }
  return strip;
}

export const REEL_STRIPS: SymbolId[][] = REEL_WEIGHTS.map((weights, reel) => buildStrip(weights, 1000 + reel));

/** Symbol on a strip at any index, wrapping around (the strip is a loop). */
export function symbolAt(strip: SymbolId[], index: number): SymbolId {
  const n = strip.length;
  return strip[((index % n) + n) % n];
}
