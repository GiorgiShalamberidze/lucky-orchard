/**
 * RTP SIMULATOR — plays millions of rounds with the real round logic
 * (playRound: base spin + free spins + jackpot) and measures how the game pays.
 *
 *   npm run simulate             (1,000,000 rounds at line bet 1)
 *   npm run simulate 10000000
 *
 * RTP = total won / total bet. The jackpots are progressive, so their values
 * grow during the simulation exactly as they would in the game.
 */
import { LINE_PAYTABLE } from '../src/game/config.ts';
import { JACKPOT_LEVELS, JackpotPools, type JackpotLevel } from '../src/game/jackpot.ts';
import { CryptoRng } from '../src/game/rng.ts';
import { playRound } from '../src/game/round.ts';
import type { SpinResult } from '../src/game/engine.ts';

const rounds = Number(process.argv[2] ?? 1_000_000);
const rng = new CryptoRng();
const pools = new JackpotPools();
const lineBet = 1;

let bet = 0;
let baseWon = 0;
let freeWon = 0;
let jackpotWon = 0;
let scatterWon = 0;
let hits = 0;
let triggers = 0;
let freeSpinsPlayed = 0;
let maxWin = 0;
let sumSquares = 0;
const bySymbol: Record<string, number> = {};
const jackpotHits: Record<JackpotLevel, number> = { MINI: 0, MAJOR: 0, GRAND: 0 };
const jackpotPaid: Record<JackpotLevel, number> = { MINI: 0, MAJOR: 0, GRAND: 0 };

function record(r: SpinResult) {
  if (r.scatterWin) scatterWon += r.scatterWin.win;
  for (const w of r.lineWins) bySymbol[w.symbol] = (bySymbol[w.symbol] ?? 0) + w.win;
}

const started = performance.now();
for (let i = 0; i < rounds; i++) {
  const round = playRound(rng, lineBet, pools);
  bet = round.bet;
  record(round.base);
  baseWon += round.base.totalWin;
  if (round.freeSpins.length > 0) triggers++;
  for (const f of round.freeSpins) {
    record(f);
    freeWon += f.totalWin;
  }
  freeSpinsPlayed += round.freeSpins.length;
  if (round.jackpot) {
    jackpotWon += round.jackpot.amount;
    jackpotHits[round.jackpot.level]++;
    jackpotPaid[round.jackpot.level] += round.jackpot.amount;
  }
  sumSquares += (round.totalWin / bet) ** 2;
  if (round.totalWin > 0) hits++;
  if (round.totalWin > maxWin) maxWin = round.totalWin;
}
const seconds = (performance.now() - started) / 1000;

const totalBetAll = rounds * bet;
const rtp = (baseWon + freeWon + jackpotWon) / totalBetAll;
const sd = Math.sqrt(sumSquares / rounds - rtp ** 2);
const margin = (1.96 * sd) / Math.sqrt(rounds);
const pct = (x: number) => (x * 100).toFixed(2) + '%';

console.log(`Rounds:           ${rounds.toLocaleString()} (+${freeSpinsPlayed.toLocaleString()} free spins) in ${seconds.toFixed(1)}s, bet ${bet}`);
console.log(`RTP:              ${pct(rtp)}  (±${pct(margin)})`);
console.log(`  base game:      ${pct(baseWon / totalBetAll)}`);
console.log(`  free spins:     ${pct(freeWon / totalBetAll)}`);
console.log(`  jackpots:       ${pct(jackpotWon / totalBetAll)}`);
console.log(`Hit frequency:    ${pct(hits / rounds)}  (1 win every ${(rounds / hits).toFixed(1)} spins)`);
console.log(`Free spins:       triggered 1 in ${(rounds / triggers).toFixed(0)} spins, avg ${(freeSpinsPlayed / triggers).toFixed(1)} spins, avg win ${(freeWon / triggers / bet).toFixed(1)}x bet`);
for (const level of JACKPOT_LEVELS) {
  const n = jackpotHits[level];
  console.log(`  ${level.padEnd(6)} jackpot: ${n} hits${n ? `, 1 in ${Math.round(rounds / n).toLocaleString()} spins, avg ${Math.round(jackpotPaid[level] / n)}` : ''}`);
}
console.log(`Volatility (SD):  ${sd.toFixed(2)}`);
console.log(`Biggest round:    ${(maxWin / bet).toFixed(0)}x total bet`);
console.log('RTP by symbol (base + free):');
for (const symbol of Object.keys(LINE_PAYTABLE)) console.log(`  ${symbol.padEnd(8)} ${pct((bySymbol[symbol] ?? 0) / totalBetAll)}`);
console.log(`  STAR     ${pct(scatterWon / totalBetAll)}  (scatter pays)`);
