/**
 * GAME SERVER — Node.js, built-in modules only (no Express).
 *
 * The server owns everything that matters: the random numbers, the results,
 * the player's balance and the jackpots. The browser only sends requests
 * ("spin with this bet") and animates the answers. This is how real online
 * casino games work: a player can't cheat by editing the page.
 *
 *   node server/index.ts --dev                 API only, with test cheats (port 8787)
 *   node server/index.ts --static dist --host 0.0.0.0 --port 4173
 *                                              API + the built game, for phones
 *
 * State (sessions + jackpots) is saved to server/data/state-<port>.json.
 */
import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { LINE_BET_OPTIONS, STARTING_CREDITS } from '../src/game/config.ts';
import { spin, totalBet } from '../src/game/engine.ts';
import { MAX_GAMBLE_ROUNDS, gamble, type CardColor } from '../src/game/gamble.ts';
import { JACKPOT_LEVELS, JackpotPools, type JackpotLevel, type JackpotValues } from '../src/game/jackpot.ts';
import { REEL_STRIPS } from '../src/game/reels.ts';
import { CryptoRng } from '../src/game/rng.ts';
import { playRound, type ForcedOutcome } from '../src/game/round.ts';
import { SCATTER, WILD } from '../src/game/symbols.ts';

// ---- options -------------------------------------------------------------
const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const DEV = process.argv.includes('--dev');
const PORT = Number(arg('--port', '8787'));
const HOST = arg('--host', '127.0.0.1');
const STATIC_DIR = process.argv.includes('--static') ? resolve(arg('--static', 'dist')) : null;
// One file per port, so the dev server and the phone server never overwrite each other.
const DATA_FILE = resolve(import.meta.dirname, `data/state-${PORT}.json`);

// ---- state ---------------------------------------------------------------
interface Session {
  id: string;
  balance: number;
  /** A win not yet added to the balance (it can still be gambled). */
  pendingWin: number;
  gambleRounds: number;
  /** TESTING ONLY (dev mode): an outcome forced by a cheat, used by the next spin. */
  forced?: ForcedOutcome;
}

const rng = new CryptoRng();
const sessions = new Map<string, Session>();
let pools = new JackpotPools();

async function load() {
  try {
    const data = JSON.parse(await readFile(DATA_FILE, 'utf8')) as { sessions: Session[]; jackpots: JackpotValues };
    for (const s of data.sessions) sessions.set(s.id, { ...s, forced: undefined });
    pools = new JackpotPools(data.jackpots);
    console.log(`Loaded ${sessions.size} saved sessions.`);
  } catch {
    console.log('No saved state yet: starting fresh.');
  }
}

let saveTimer: NodeJS.Timeout | null = null;
/** Save soon (at most once a second), so many quick spins cause one write. */
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(async () => {
    saveTimer = null;
    await mkdir(resolve(import.meta.dirname, 'data'), { recursive: true });
    const data = { sessions: [...sessions.values()].map(({ forced: _, ...s }) => s), jackpots: pools.values };
    await writeFile(DATA_FILE, JSON.stringify(data));
  }, 1000);
}

// ---- API -----------------------------------------------------------------
class ApiError extends Error {
  status: number;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
  }
}

function getSession(body: Record<string, unknown>): Session {
  const session = typeof body.id === 'string' ? sessions.get(body.id) : undefined;
  if (!session) throw new ApiError(404, 'NO_SESSION');
  return session;
}

const publicState = (s: Session) => ({
  id: s.id,
  balance: s.balance,
  pendingWin: s.pendingWin,
  gambleRoundsLeft: MAX_GAMBLE_ROUNDS - s.gambleRounds,
  jackpots: pools.rounded(),
});

/** Move a pending win into the balance. */
function collect(s: Session) {
  s.balance += s.pendingWin;
  s.pendingWin = 0;
  s.gambleRounds = 0;
}

const routes: Record<string, (body: Record<string, unknown>) => unknown> = {
  /** Resume a saved session, or start a new one. */
  'POST /api/session': (body) => {
    let s = typeof body.id === 'string' ? sessions.get(body.id) : undefined;
    if (!s) {
      s = { id: randomUUID(), balance: STARTING_CREDITS, pendingWin: 0, gambleRounds: 0 };
      sessions.set(s.id, s);
    }
    collect(s); // a win left pending when the page was closed is added now
    save();
    return publicState(s);
  },

  'GET /api/jackpots': () => ({ jackpots: pools.rounded() }),

  /** Play one full round: the bet is taken, the result decided, the win kept pending. */
  'POST /api/spin': (body) => {
    const s = getSession(body);
    const lineBet = Number(body.lineBet);
    if (!LINE_BET_OPTIONS.includes(lineBet)) throw new ApiError(400, 'BAD_BET');
    collect(s);
    const bet = totalBet(lineBet);
    if (s.balance < bet) throw new ApiError(400, 'NOT_ENOUGH_CREDITS');
    s.balance -= bet;
    const round = playRound(rng, lineBet, pools, s.forced);
    s.forced = undefined;
    // Jackpots are paid straight into the balance (they can't be gambled);
    // the rest of the win stays pending, so it can be collected or gambled.
    const jackpot = round.jackpot?.amount ?? 0;
    s.balance += jackpot;
    s.pendingWin = round.totalWin - jackpot;
    save();
    return { round, ...publicState(s) };
  },

  'POST /api/collect': (body) => {
    const s = getSession(body);
    collect(s);
    save();
    return publicState(s);
  },

  /** Double or nothing on the pending win. */
  'POST /api/gamble': (body) => {
    const s = getSession(body);
    const color = body.color as CardColor;
    if (color !== 'red' && color !== 'black') throw new ApiError(400, 'BAD_COLOR');
    if (s.pendingWin <= 0 || s.gambleRounds >= MAX_GAMBLE_ROUNDS) throw new ApiError(400, 'NOTHING_TO_GAMBLE');
    const result = gamble(rng, color, s.pendingWin);
    s.gambleRounds++;
    s.pendingWin = result.newAmount;
    if (!result.won) s.gambleRounds = 0;
    save();
    return { suit: result.suit, won: result.won, ...publicState(s) };
  },

  /** Free play credits when the balance can't cover the smallest bet. */
  'POST /api/refill': (body) => {
    const s = getSession(body);
    if (s.balance + s.pendingWin < totalBet(LINE_BET_OPTIONS[0])) {
      s.balance = STARTING_CREDITS;
      s.pendingWin = 0;
    }
    save();
    return publicState(s);
  },

  /** TESTING ONLY: force the next outcome. Refused unless the server runs with --dev. */
  'POST /api/cheat': (body) => {
    if (!DEV) throw new ApiError(403, 'CHEATS_DISABLED');
    const s = getSession(body);
    const kind = String(body.kind);
    const lineBet = Number(body.lineBet) || LINE_BET_OPTIONS[0];
    const stopWith = (reel: number, symbol: string) => REEL_STRIPS[reel].indexOf(symbol as never) - 1;
    const randomStop = (reel: number) => rng.int(REEL_STRIPS[reel].length);
    const noScatter = (reel: number) => {
      for (;;) {
        const stop = randomStop(reel);
        const strip = REEL_STRIPS[reel];
        if (![0, 1, 2, 3].some((r) => strip[(stop + r) % strip.length] === SCATTER)) return stop;
      }
    };
    switch (kind) {
      case 'freeSpins':
        s.forced = { stops: REEL_STRIPS.map((_, r) => (r < 3 ? stopWith(r, SCATTER) : randomStop(r))) };
        return { message: 'Next spin will trigger free spins' };
      case 'expand':
        s.forced = {
          stops: REEL_STRIPS.map((_, r) => (r < 3 ? stopWith(r, SCATTER) : randomStop(r))),
          firstFreeSpinStops: REEL_STRIPS.map((_, r) => (r === 1 || r === 3 ? stopWith(r, WILD) : randomStop(r))),
        };
        return { message: 'Next spin: free spins, and the first free spin expands wilds on reels 2 and 4' };
      case 'tease':
        s.forced = { stops: REEL_STRIPS.map((_, r) => (r < 2 ? stopWith(r, SCATTER) : noScatter(r))) };
        return { message: 'Next spin will show anticipation on reels 3, 4 and 5' };
      case 'jackpot': {
        const level = String(body.level ?? 'GRAND').toUpperCase() as JackpotLevel;
        if (!JACKPOT_LEVELS.includes(level)) throw new ApiError(400, 'BAD_LEVEL');
        s.forced = { jackpot: level };
        return { message: `Next spin will trigger the ${level} jackpot bonus` };
      }
      case 'bigWin': {
        const min = Number(body.min) || 20;
        for (let i = 0; i < 500_000; i++) {
          const stops = REEL_STRIPS.map((_, r) => randomStop(r));
          const r = spin(rng, lineBet, { forcedStops: stops });
          if (r.freeSpinsWon === 0 && r.totalWin >= min * totalBet(lineBet)) {
            s.forced = { stops };
            return { message: `Next spin wins ${r.totalWin} (${Math.round(r.totalWin / totalBet(lineBet))}x bet)` };
          }
        }
        return { message: 'No such win found' };
      }
      default:
        throw new ApiError(400, 'UNKNOWN_CHEAT');
    }
  },
};

// ---- HTTP plumbing -------------------------------------------------------
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
};

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > 10_000) throw new ApiError(413, 'TOO_LARGE'); // requests are tiny; refuse anything big
    chunks.push(chunk as Buffer);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ApiError(400, 'BAD_JSON');
  }
}

async function serveStatic(path: string, res: ServerResponse) {
  // normalize() + the startsWith check stop "../" tricks from reading files outside STATIC_DIR.
  const file = normalize(join(STATIC_DIR!, path === '/' ? 'index.html' : decodeURIComponent(path)));
  if (!file.startsWith(STATIC_DIR!)) return send(res, 403, { error: 'FORBIDDEN' });
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(data);
  } catch {
    send(res, 404, { error: 'NOT_FOUND' });
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const route = routes[`${req.method} ${url.pathname}`];
  try {
    if (route) return send(res, 200, route(await readBody(req)));
    if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'NOT_FOUND' });
    if (STATIC_DIR && req.method === 'GET') return serveStatic(url.pathname, res);
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Lucky Orchard game server is running. The game itself is at the Vite address (npm run dev).');
  } catch (err) {
    if (err instanceof ApiError) return send(res, err.status, { error: err.message });
    console.error(err);
    send(res, 500, { error: 'SERVER_ERROR' });
  }
});

await load();
server.listen(PORT, HOST, () => {
  console.log(`Lucky Orchard server on http://${HOST}:${PORT}${DEV ? '  (dev mode: cheats ON)' : ''}${STATIC_DIR ? `  serving ${STATIC_DIR}` : ''}`);
});
