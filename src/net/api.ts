/**
 * Talking to the game server. Every important decision (results, balance,
 * gamble, jackpots) happens on the server; these functions just ask for it.
 *
 * The session id is kept in localStorage, so closing and reopening the page
 * continues with the same balance.
 */
import type { CardColor, Suit } from '../game/gamble.ts';
import type { JackpotValues } from '../game/jackpot.ts';
import type { RoundResult } from '../game/round.ts';

const SESSION_KEY = 'lucky-orchard-session';

export interface PlayerState {
  id: string;
  balance: number;
  pendingWin: number;
  gambleRoundsLeft: number;
  jackpots: JackpotValues;
}

export class ApiError extends Error {}

/** Friendly text for errors the player might see. */
export function errorText(err: unknown): string {
  const code = err instanceof Error ? err.message : '';
  if (code === 'NOT_ENOUGH_CREDITS') return 'Not enough credits for this bet: lower the bet';
  if (code === 'OFFLINE') return 'Cannot reach the game server: is it running?';
  return 'Something went wrong: please try again';
}

let sessionId: string | null = localStorage.getItem(SESSION_KEY);

async function request<T>(method: 'GET' | 'POST', path: string, body: object = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
      body: method === 'POST' ? JSON.stringify({ id: sessionId, ...body }) : undefined,
    });
  } catch {
    throw new ApiError('OFFLINE');
  }
  const data = await res.json().catch(() => ({ error: 'OFFLINE' }));
  if (!res.ok) throw new ApiError(data.error ?? 'SERVER_ERROR');
  return data as T;
}

export const api = {
  /** Resume the saved session, or start a new one. */
  async session(): Promise<PlayerState> {
    const state = await request<PlayerState>('POST', 'session');
    sessionId = state.id;
    localStorage.setItem(SESSION_KEY, state.id);
    return state;
  },
  spin: (lineBet: number) => request<PlayerState & { round: RoundResult }>('POST', 'spin', { lineBet }),
  collect: () => request<PlayerState>('POST', 'collect'),
  gamble: (color: CardColor) => request<PlayerState & { suit: Suit; won: boolean }>('POST', 'gamble', { color }),
  refill: () => request<PlayerState>('POST', 'refill'),
  jackpots: () => request<{ jackpots: JackpotValues }>('GET', 'jackpots'),
  /** Dev-only test cheats (the server refuses them unless started with --dev). */
  cheat: (kind: string, extra: object = {}) => request<{ message: string }>('POST', 'cheat', { kind, ...extra }),
};
