/**
 * GAMBLE (double-or-nothing): after a win, guess if the next card is red or black.
 * Right = win doubles. Wrong = win is lost. It's a fair 50/50, so it doesn't
 * change the game's RTP.
 */
import type { Rng } from './rng.ts';

export const SUITS = ['♥', '♦', '♣', '♠'] as const;
export type Suit = (typeof SUITS)[number];
export type CardColor = 'red' | 'black';

export const MAX_GAMBLE_ROUNDS = 5;

export const colorOf = (suit: Suit): CardColor => (suit === '♥' || suit === '♦' ? 'red' : 'black');

export interface GambleResult {
  suit: Suit;
  won: boolean;
  newAmount: number;
}

export function gamble(rng: Rng, guess: CardColor, amount: number): GambleResult {
  const suit = SUITS[rng.int(SUITS.length)];
  const won = colorOf(suit) === guess;
  return { suit, won, newAmount: won ? amount * 2 : 0 };
}
