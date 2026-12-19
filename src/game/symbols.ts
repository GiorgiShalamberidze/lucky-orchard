/** All symbols in the game. The order here doesn't matter for the math. */
export const SYMBOLS = ['CHERRY', 'LEMON', 'ORANGE', 'GRAPES', 'MELON', 'BELL', 'SEVEN', 'WILD', 'STAR'] as const;

export type SymbolId = (typeof SYMBOLS)[number];

/** The scatter pays anywhere on screen, not only on paylines, and triggers free spins. */
export const SCATTER: SymbolId = 'STAR';

/**
 * The wild substitutes for every symbol except the scatter.
 * It only appears on reels 2, 3 and 4, so a line never starts with a wild.
 */
export const WILD: SymbolId = 'WILD';

/** Symbols that pay on paylines. */
export type PayingSymbol = Exclude<SymbolId, 'STAR' | 'WILD'>;
