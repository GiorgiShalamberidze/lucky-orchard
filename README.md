# Lucky Orchard — a learning slot game

An original 5-reel, 4-row, 20-line fruit slot built with **TypeScript + PixiJS v8 + Vite**,
animated with **GSAP** and **pixi-filters**. Play credits only. Made to learn how
slot games are built.

**Features:** WILD (reels 2–4), scatter pays, FREE SPINS (3/4/5 scatters = 10/15/20
spins, wins ×2, expanding wilds, retriggers), red/black gamble, BIG/SUPER/MEGA win
celebrations, synthesized sound (mute: 🔊 or M), paytable/info screen (ⓘ), and
landscape + mobile portrait layouts.

## Run it

```bash
npm install        # first time only
npm run server     # the game server (port 8787, dev mode: test cheats on)
npm run dev        # the game, in a second terminal: open http://localhost:5173
npm run simulate   # measure the RTP over 1,000,000 rounds
npm run check:gamble  # is the red/black gamble fair? (counts 1,100,000 cards)
npm run build      # typecheck + production build into dist/
npm run phone      # build + run the server for your Wi-Fi (game + API, cheats off)
```

## Play on your phone

1. Phone and Mac on the **same Wi-Fi**.
2. `npm run phone`, then open the **Network** address it prints (e.g. `http://192.168.x.x:4173`)
   in the phone's browser. If macOS asks whether to allow incoming connections, allow them.
3. Optional: Share → **Add to Home Screen**. It then opens full screen with its own icon.

If there is no sound on an iPhone, check that the silent switch is off.

## Server and jackpots

The **server** (`server/index.ts`, Node.js built-ins only) owns the random numbers, the
results, the balance and the jackpots. The browser (`src/net/api.ts`) only asks it:
`session`, `spin`, `collect`, `gamble`, `refill`, `jackpots`. One `spin` returns a whole
round (base spin + every free spin + jackpot) that the browser then animates. State is
saved in `server/data/state-<port>.json`, so the balance survives reloads and restarts.

**Jackpots** (`src/game/jackpot.ts`): MINI / MAJOR / GRAND grow by 1% of every bet and are
shared by everyone on the same server. A spin can trigger the pick bonus (chance grows with
the bet); the server decides the jackpot, the coins the player picks only reveal it.
Jackpots are paid straight into the balance and can't be gambled.

## How it's organised

```
src/game/      PURE LOGIC — no graphics, so the simulator can run it
  rng.ts         secure random numbers (crypto), no modulo bias
  symbols.ts     the list of symbols
  config.ts      ★ the math: reel weights, paytable, paylines, free spins rules
  reels.ts       builds the fixed reel strips from the weights
  engine.ts      spin() picks stops (+ expanding wilds), evaluate() finds wins
  gamble.ts      red/black double-or-nothing
  jackpot.ts     progressive MINI / MAJOR / GRAND pools, trigger and pick order
  round.ts       one full round (base + free spins + jackpot), used by server AND simulator

server/index.ts  the game server: sessions, API, saving, dev cheats
src/net/api.ts   the browser side of the API

src/audio/sound.ts   all sound effects, synthesized with the Web Audio API
src/audio/music.ts   jazz background music composed live in code (swing lounge + big band for free spins)

src/view/      GRAPHICS — PixiJS
  theme.ts, themes.ts  sizes, layouts (landscape/portrait), colour themes
  symbolTextures.ts    vector art for every symbol, baked into textures
  ReelView.ts          one spinning reel (blur, bounce stop, landing squash)
  ReelFrame.ts         the frame with chasing light bulbs
  Sky.ts               full-window gradient, light rays, floating particles
  WinPresenter.ts      dims losers, per-symbol win animations, drawn lines, "+amount"
  Effects.ts           anticipation glow, rings, screen shake
  IdleAnimator.ts      "living" symbols: a random symbol animates while the game waits
  JackpotBonus.ts      the pick-a-coin jackpot bonus
  BigWin.ts            BIG / SUPER / MEGA WIN celebration with coin shower
  FeatureScreen.ts     free spins START / CONTINUE screens
  IntroScreen.ts       animated logo + TAP TO PLAY
  InfoScreen.ts        paytable / rules pages (read straight from config.ts)
  Hud.ts, Button.ts, Odometer.ts   panels, buttons, rolling number counters
  Banner.ts, GambleView.ts

src/Game.ts    the STATE MACHINE + layout: idle → spinning → (freeSpins) → (bigWin) → showingWin → gamble
src/main.ts    creates the PixiJS app

scripts/simulate.ts   plays millions of rounds and prints RTP, hit rate, volatility
```

## Artwork

All images are original and AI-generated (8 images), then cut up and cleaned with small
Python scripts:
- `art-src/` — the full-size originals as generated (not used by the game).
- `public/art/` — what the game loads: 9 symbols, day + night backgrounds, logo, gold frame,
  buttons, panel, coin and sparkle. Loaded with a progress bar by `src/view/assets.ts`.

Tricks used to make it look real rather than "drawn":
- all 9 symbols were generated in **one** image, so their lighting and style match;
- the frame image sits **over** the reel edges, and dark shading at the top and bottom of
  the reels makes them look like curved drums;
- panels and pill buttons use **9-slice** scaling, so their gold corners never stretch;
- sparkles use additive blending (`blendMode = 'add'`), so they glow like light.

## The most important ideas

1. **The result is decided when you press SPIN** (`engine.spin`). The animation only shows it.
   Even the anticipation (reels slowing down when 2 stars are showing) is planned from
   the already-known result: it is theatre, it never changes the outcome.
2. **Math and graphics are separate.** That is why `npm run simulate` can play 20 million
   rounds in under a minute.
3. **RTP is tuned, not guessed.** Every feature changes the math: adding the WILD pushed
   RTP to 207%, expanding wilds pushed it to 107%. Change `config.ts`, run
   `npm run simulate`, repeat. Current: about **96.5%** on the 5x4 board with 20 lines
   (71.5% base game + 22.8% free spins + 2.2% jackpots), 1 win every 1.8 spins, free spins
   about 1 in 121 spins; at a 20 bet MINI ~1 in 1,250, MAJOR ~1 in 5,900, GRAND ~1 in 34,000.
   Going from 3 to 4 rows first pushed RTP to 196% (many more stars on screen); putting
   fewer stars on the reels fixed it.
4. **One layout, two shapes.** The machine is drawn once in landscape coordinates and just
   moved/scaled for portrait; only the HUD is re-arranged.
5. **Animations:** GSAP tweens and timelines. Always kill an object's tweens before you
   destroy it, or GSAP keeps writing to a deleted object (a real bug we hit and fixed).
6. In a real-money product the engine runs on a **server** with a certified RNG, and the
   browser only shows results. Running real-money gambling needs a licence.

## Testing tools (dev only)

With `npm run server` (dev mode) and `npm run dev`, open the browser console and type
(each returns a promise; the server refuses them when not in dev mode):
- `cheat.jackpot('GRAND')` — the next spin triggers that jackpot bonus (MINI / MAJOR / GRAND).
- `cheat.freeSpins()` — the next spin triggers free spins.
- `cheat.expand()` — the next free spin lands wilds on reels 2 and 4 (they expand).
- `cheat.tease()` — 2 stars land, then reels 3–5 show anticipation.
- `cheat.bigWin(30)` — the next spin is a real win of at least 30× the bet.
- `cheat.sound.log` — the last 100 sounds played.

They are stripped from `npm run build`, and the phone server refuses them.

## Ideas to try next

- Animate the symbols with Spine for even richer win animations.
- Swap the synthesized sounds for recorded ones (Howler.js + an audio sprite).
- Background music that changes during free spins.
- Move `engine.ts` to a Node.js server and call it over HTTP.
