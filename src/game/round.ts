/**
 * A ROUND = one paid spin and everything it leads to: the free spins it
 * triggers (and retriggers) and the jackpot bonus. The server plays the whole
 * round at once and sends it to the browser, which then animates it step by step.
 * The simulator uses exactly the same function, so the RTP it measures is the
 * RTP of the real game.
 */
import { FREE_SPINS_EXPANDING_WILDS, FREE_SPINS_MULTIPLIER } from './config.ts';
import { spin, totalBet, type SpinResult } from './engine.ts';
import { JackpotPools, pickSequence, rollJackpot, type JackpotLevel } from './jackpot.ts';
import type { Rng } from './rng.ts';

export interface JackpotWin {
  level: JackpotLevel;
  amount: number;
  /** What each pick reveals, in order (the winner comes up a 3rd time last). */
  picks: JackpotLevel[];
}

export interface RoundResult {
  lineBet: number;
  bet: number;
  base: SpinResult;
  /** Every free spin, in the order they are played (retriggers included). */
  freeSpins: SpinResult[];
  jackpot: JackpotWin | null;
  /** Base win + all free spin wins + jackpot. */
  totalWin: number;
}

/** TESTING ONLY: outcomes the dev cheats can force. */
export interface ForcedOutcome {
  stops?: number[];
  firstFreeSpinStops?: number[];
  jackpot?: JackpotLevel;
}

export function playRound(rng: Rng, lineBet: number, pools: JackpotPools, forced: ForcedOutcome = {}): RoundResult {
  const bet = totalBet(lineBet);
  pools.contribute(bet);

  const base = spin(rng, lineBet, { forcedStops: forced.stops });

  const freeSpins: SpinResult[] = [];
  let remaining = base.freeSpinsWon;
  while (remaining > 0) {
    remaining--;
    const r = spin(rng, lineBet, {
      multiplier: FREE_SPINS_MULTIPLIER,
      expandWilds: FREE_SPINS_EXPANDING_WILDS,
      forcedStops: freeSpins.length === 0 ? forced.firstFreeSpinStops : undefined,
    });
    freeSpins.push(r);
    remaining += r.freeSpinsWon; // retrigger
  }

  const level = forced.jackpot ?? rollJackpot(rng, bet);
  const jackpot = level ? { level, amount: pools.pay(level), picks: pickSequence(rng, level) } : null;

  const totalWin = base.totalWin + freeSpins.reduce((sum, r) => sum + r.totalWin, 0) + (jackpot?.amount ?? 0);
  return { lineBet, bet, base, freeSpins, jackpot, totalWin };
}
