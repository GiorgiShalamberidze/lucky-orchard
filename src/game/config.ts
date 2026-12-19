/**
 * GAME MATH CONFIG — this file decides how the game pays.
 *
 * Change the reel weights or the paytable, then run `npm run simulate` to see
 * the new RTP (return to player). Real studios tune these numbers until the
 * RTP hits a target, e.g. 96%.
 */
import type { PayingSymbol, SymbolId } from './symbols.ts';

export const REEL_COUNT = 5;
export const ROW_COUNT = 4;

/**
 * Reel weights: how many times each symbol appears on each reel's strip.
 * More copies = lands more often. Rare symbols (SEVEN, STAR) pay the most.
 * WILD is 0 on reels 1 and 5: it only lands on the middle three reels.
 */
export const REEL_WEIGHTS: Record<SymbolId, number>[] = [
  { CHERRY: 11, LEMON: 11, ORANGE: 11, GRAPES: 7, MELON: 7, BELL: 4, SEVEN: 2, WILD: 0, STAR: 1 },
  { CHERRY: 11, LEMON: 11, ORANGE: 11, GRAPES: 7, MELON: 7, BELL: 4, SEVEN: 2, WILD: 1, STAR: 2 },
  { CHERRY: 11, LEMON: 11, ORANGE: 11, GRAPES: 7, MELON: 7, BELL: 4, SEVEN: 2, WILD: 1, STAR: 1 },
  { CHERRY: 11, LEMON: 11, ORANGE: 11, GRAPES: 7, MELON: 7, BELL: 4, SEVEN: 2, WILD: 1, STAR: 2 },
  { CHERRY: 11, LEMON: 11, ORANGE: 11, GRAPES: 7, MELON: 7, BELL: 4, SEVEN: 2, WILD: 0, STAR: 1 },
];

/**
 * Paytable for line wins, as a multiple of the LINE bet.
 * Key = how many of the same symbol in a row from the leftmost reel.
 * Example: 3 x BELL on a line with line bet 2 pays 30 * 2 = 60.
 */
export const LINE_PAYTABLE: Record<PayingSymbol, Partial<Record<number, number>>> = {
  CHERRY: { 2: 1, 3: 6, 4: 30, 5: 150 },
  LEMON: { 3: 8, 4: 30, 5: 150 },
  ORANGE: { 3: 7, 4: 30, 5: 150 },
  GRAPES: { 3: 13, 4: 60, 5: 250 },
  MELON: { 3: 13, 4: 60, 5: 250 },
  BELL: { 3: 27, 4: 150, 5: 600 },
  SEVEN: { 3: 75, 4: 400, 5: 3000 },
};

/** Scatter pays as a multiple of the TOTAL bet, for stars anywhere on screen. */
export const SCATTER_PAYTABLE: Partial<Record<number, number>> = { 3: 3, 4: 15, 5: 75 };

/** FREE SPINS: how many free spins 3, 4 or 5 scatters award. */
export const FREE_SPINS_AWARD: Partial<Record<number, number>> = { 3: 10, 4: 15, 5: 20 };

/** Every win during free spins is multiplied by this. */
export const FREE_SPINS_MULTIPLIER = 2;

/** During free spins, a WILD that lands expands to fill its whole reel. */
export const FREE_SPINS_EXPANDING_WILDS = true;

/**
 * Paylines. Each line lists the row (0 = top … 3 = bottom) to look at on each
 * of the 5 reels. 20 lines on a 5x4 board.
 */
export const PAYLINES: number[][] = [
  [1, 1, 1, 1, 1], // 1: second row
  [2, 2, 2, 2, 2], // 2: third row
  [0, 0, 0, 0, 0], // 3: top row
  [3, 3, 3, 3, 3], // 4: bottom row
  [0, 1, 2, 1, 0], // 5: V
  [3, 2, 1, 2, 3], // 6: upside-down V
  [1, 2, 3, 2, 1], // 7: low V
  [2, 1, 0, 1, 2], // 8: high upside-down V
  [0, 1, 1, 1, 0], // 9
  [3, 2, 2, 2, 3], // 10
  [1, 0, 0, 0, 1], // 11
  [2, 3, 3, 3, 2], // 12
  [1, 2, 2, 2, 1], // 13
  [2, 1, 1, 1, 2], // 14
  [0, 0, 1, 0, 0], // 15
  [3, 3, 2, 3, 3], // 16
  [1, 1, 0, 1, 1], // 17
  [2, 2, 3, 2, 2], // 18
  [0, 1, 0, 1, 0], // 19: zig-zag top
  [3, 2, 3, 2, 3], // 20: zig-zag bottom
];

export const LINE_BET_OPTIONS = [1, 2, 5, 10, 20];
export const STARTING_CREDITS = 1000;
