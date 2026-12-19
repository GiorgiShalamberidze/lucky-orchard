/**
 * JACKPOTS — three progressive prizes: MINI, MAJOR and GRAND.
 *
 * "Progressive" means they grow: a small share of every bet is added to them.
 * When one is won it pays its current value and restarts from its seed value.
 *
 * Any paid spin can trigger the jackpot bonus. The chance grows with the bet
 * (a 20-credit bet has twice the chance of a 10-credit bet), which keeps it fair.
 * The server decides which jackpot is won the moment it triggers; the pick game
 * the player sees only reveals that decision.
 */
import type { Rng } from './rng.ts';

export type JackpotLevel = 'MINI' | 'MAJOR' | 'GRAND';
export const JACKPOT_LEVELS: JackpotLevel[] = ['MINI', 'MAJOR', 'GRAND'];

/** Value each jackpot starts from (and restarts from after a win). */
export const JACKPOT_SEED: Record<JackpotLevel, number> = { MINI: 100, MAJOR: 500, GRAND: 2500 };

/** Share of every bet added to each jackpot (1% in total). */
export const JACKPOT_CONTRIBUTION: Record<JackpotLevel, number> = { MINI: 0.005, MAJOR: 0.003, GRAND: 0.002 };

/** Trigger chance per credit bet: 1 in 20,000 → with a 20-credit bet, 1 in 1,000 spins. */
export const JACKPOT_TRIGGER_PER_CREDIT = 1 / 20_000;

/** Once triggered, which jackpot is won. */
export const JACKPOT_ODDS: Record<JackpotLevel, number> = { MINI: 0.8, MAJOR: 0.17, GRAND: 0.03 };

/** How many coins the pick game shows. */
export const PICK_COUNT = 12;

export type JackpotValues = Record<JackpotLevel, number>;

export class JackpotPools {
  values: JackpotValues;

  constructor(values?: JackpotValues) {
    this.values = values ? { ...values } : { ...JACKPOT_SEED };
  }

  contribute(bet: number) {
    for (const level of JACKPOT_LEVELS) this.values[level] += bet * JACKPOT_CONTRIBUTION[level];
  }

  /** Pay a jackpot (whole credits) and restart it from its seed. */
  pay(level: JackpotLevel): number {
    const amount = Math.floor(this.values[level]);
    this.values[level] = JACKPOT_SEED[level] + (this.values[level] - amount); // keep the fraction
    return amount;
  }

  /** Values rounded down to whole credits, for display. */
  rounded(): JackpotValues {
    return { MINI: Math.floor(this.values.MINI), MAJOR: Math.floor(this.values.MAJOR), GRAND: Math.floor(this.values.GRAND) };
  }
}

/** Does this spin trigger the jackpot bonus, and which level? */
export function rollJackpot(rng: Rng, bet: number): JackpotLevel | null {
  const scale = 1_000_000_000;
  if (rng.int(scale) >= bet * JACKPOT_TRIGGER_PER_CREDIT * scale) return null;
  let roll = rng.int(1_000_000) / 1_000_000;
  for (const level of JACKPOT_LEVELS) {
    roll -= JACKPOT_ODDS[level];
    if (roll < 0) return level;
  }
  return 'MINI';
}

/**
 * The order in which the player's picks reveal jackpot symbols. The winner shows
 * up 3 times, last; each other level shows up 0–2 times (never 3), mixed in.
 * Whichever coins the player clicks, they reveal this sequence in order.
 */
export function pickSequence(rng: Rng, winner: JackpotLevel): JackpotLevel[] {
  const items: JackpotLevel[] = [winner, winner];
  for (const level of JACKPOT_LEVELS) {
    if (level !== winner) for (let n = rng.int(3); n > 0; n--) items.push(level);
  }
  for (let i = items.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return [...items, winner];
}
