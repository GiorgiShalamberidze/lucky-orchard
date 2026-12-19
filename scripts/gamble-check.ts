/**
 * Is the gamble fair? Draws cards with the real gamble code and counts colours.
 *   node scripts/gamble-check.ts
 */
import { colorOf, gamble } from '../src/game/gamble.ts';
import { CryptoRng } from '../src/game/rng.ts';

// 1. Many draws from one generator (like a long-running server).
const rng = new CryptoRng();
const counts = { red: 0, black: 0 };
for (let i = 0; i < 1_000_000; i++) counts[colorOf(gamble(rng, 'red', 10).suit)]++;
console.log('1,000,000 draws:', counts, `red ${(counts.red / 10_000).toFixed(2)}%`);

// 2. The FIRST draw of a brand-new generator (like the first gamble after a server start).
const first = { red: 0, black: 0 };
for (let i = 0; i < 100_000; i++) first[colorOf(gamble(new CryptoRng(), 'red', 10).suit)]++;
console.log('first draw of 100,000 new generators:', first, `red ${(first.red / 1000).toFixed(2)}%`);
