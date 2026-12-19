/**
 * THE ENGINE — pure game logic, no graphics.
 *
 * Key idea: the result is decided the moment you press SPIN. The spinning
 * animation only *shows* a result that already exists. Keeping this file free
 * of PixiJS also lets us run millions of spins in the simulator.
 */
import { FREE_SPINS_AWARD, LINE_PAYTABLE, PAYLINES, REEL_COUNT, ROW_COUNT, SCATTER_PAYTABLE } from './config.ts';
import { REEL_STRIPS, symbolAt } from './reels.ts';
import type { Rng } from './rng.ts';
import { SCATTER, WILD, type PayingSymbol, type SymbolId } from './symbols.ts';

/** grid[reel][row] */
export type Grid = SymbolId[][];
export type Position = { reel: number; row: number };

export interface LineWin {
  lineIndex: number;
  symbol: SymbolId;
  count: number;
  win: number;
  positions: Position[];
}

export interface ScatterWin {
  count: number;
  win: number;
  positions: Position[];
}

export interface SpinResult {
  /** Where each reel stops: the strip index shown in the TOP row. */
  stops: number[];
  /** The symbols that pay (after wilds expand). */
  grid: Grid;
  /** The symbols the reels actually landed on (before wilds expand). */
  landed: Grid;
  lineWins: LineWin[];
  scatterWin: ScatterWin | null;
  /** Free spins awarded by this spin (0 if fewer than 3 scatters). */
  freeSpinsWon: number;
  /** Reels where a WILD expanded to fill the whole reel (free spins only). */
  expandedReels: number[];
  totalWin: number;
}

export interface SpinOptions {
  /** Multiply every win (used in free spins). Default 1. */
  multiplier?: number;
  /** Free spins feature: a WILD that lands grows to cover its whole reel. */
  expandWilds?: boolean;
  /** TESTING ONLY: use these stops instead of random ones. */
  forcedStops?: number[];
}

export const totalBet = (lineBet: number) => lineBet * PAYLINES.length;

/** Step 1: pick a random stop for each reel and read the visible 5x3 grid. */
export function spin(rng: Rng, lineBet: number, options: SpinOptions = {}): SpinResult {
  const stops = options.forcedStops ?? REEL_STRIPS.map((strip) => rng.int(strip.length));
  const landed = stops.map((stop, reel) =>
    Array.from({ length: ROW_COUNT }, (_, row) => symbolAt(REEL_STRIPS[reel], stop + row)),
  );

  // Expanding wilds: any reel showing a WILD becomes WILD on every row.
  // `grid` is what gets paid; `landed` is what the reels actually stopped on.
  const expandedReels: number[] = [];
  const grid = landed.map((column, reel) => {
    if (options.expandWilds && column.includes(WILD)) {
      expandedReels.push(reel);
      return column.map((): SymbolId => WILD);
    }
    return column;
  });
  return { stops, grid, landed, expandedReels, ...evaluate(grid, lineBet, options.multiplier ?? 1) };
}

/** Step 2: check every payline and the scatter, and add up the wins. */
export function evaluate(grid: Grid, lineBet: number, multiplier = 1) {
  const lineWins: LineWin[] = [];

  PAYLINES.forEach((line, lineIndex) => {
    const first = grid[0][line[0]];
    // Scatters don't pay on lines. (A wild can't be first: reel 1 has no wilds.)
    if (first === SCATTER || first === WILD) return;

    // Count matching symbols from the leftmost reel until the first mismatch.
    // A WILD counts as a match for any symbol.
    let count = 1;
    while (count < REEL_COUNT) {
      const next = grid[count][line[count]];
      if (next !== first && next !== WILD) break;
      count++;
    }

    const pays = LINE_PAYTABLE[first as PayingSymbol][count] ?? 0;
    if (pays > 0) {
      lineWins.push({
        lineIndex,
        symbol: first,
        count,
        win: pays * lineBet * multiplier,
        positions: Array.from({ length: count }, (_, reel) => ({ reel, row: line[reel] })),
      });
    }
  });

  // Scatter: count stars anywhere on screen.
  const scatterPositions: Position[] = [];
  grid.forEach((column, reel) =>
    column.forEach((symbol, row) => {
      if (symbol === SCATTER) scatterPositions.push({ reel, row });
    }),
  );
  const scatterMultiplier = SCATTER_PAYTABLE[scatterPositions.length] ?? 0;
  const scatterWin: ScatterWin | null =
    scatterMultiplier > 0
      ? { count: scatterPositions.length, win: scatterMultiplier * totalBet(lineBet) * multiplier, positions: scatterPositions }
      : null;

  // 3 or more scatters also award free spins (and retrigger during free spins).
  const freeSpinsWon = FREE_SPINS_AWARD[scatterPositions.length] ?? 0;

  const totalWin = lineWins.reduce((sum, w) => sum + w.win, 0) + (scatterWin?.win ?? 0);
  return { lineWins, scatterWin, freeSpinsWon, totalWin };
}
