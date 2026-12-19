/**
 * GAME CONTROLLER — the state machine that connects the math to the visuals.
 *
 *            SPIN               reels land, win > 0          GAMBLE
 *   idle ──────────> spinning ───────────────────> showingWin ───────> gamble
 *    ^                │    │ 3+ scatters               ^  │ COLLECT/SPIN  │ lose / COLLECT /
 *    │                │    v                           │  │               │ max rounds
 *    │                │  freeSpins ──(all played)──────┤  │               │
 *    │                │       (win ≥ 15× bet) bigWin ──┘  │               │
 *    └────────────────┴───────────────────────────────────┴───────────────┘
 *              no win
 *
 * Display tree:
 *   stage
 *   ├─ sky                 full window: gradient, rays, particles
 *   └─ world               scaled to fit the window (landscape 1280×720 or portrait 720×940)
 *      ├─ machine          title, frame, reels, win lines… (landscape coordinates, moved/scaled in portrait)
 *      ├─ hud              panels and buttons (re-arranged per orientation)
 *      └─ overlays         big win, feature screens, info screen, intro, white flash
 */
import { ShockwaveFilter } from 'pixi-filters';
import { gsap } from 'gsap';
import { Container, Graphics, Sprite, type Application } from 'pixi.js';
import { sound } from './audio/sound.ts';
import { FREE_SPINS_MULTIPLIER, LINE_BET_OPTIONS, ROW_COUNT } from './game/config.ts';
import { totalBet, type SpinResult } from './game/engine.ts';
import { MAX_GAMBLE_ROUNDS, type CardColor } from './game/gamble.ts';
import { JACKPOT_SEED, type JackpotValues } from './game/jackpot.ts';
import { api, errorText, type PlayerState } from './net/api.ts';
import { JackpotBonus } from './view/JackpotBonus.ts';
import { REEL_STRIPS } from './game/reels.ts';
import { CryptoRng } from './game/rng.ts';
import { SCATTER, WILD } from './game/symbols.ts';
import { art } from './view/assets.ts';
import { Banner } from './view/Banner.ts';
import { BigWin } from './view/BigWin.ts';
import { Anticipation, ring, shake } from './view/Effects.ts';
import { FeatureScreen } from './view/FeatureScreen.ts';
import { GambleView } from './view/GambleView.ts';
import { Hud } from './view/Hud.ts';
import { IdleAnimator } from './view/IdleAnimator.ts';
import { InfoScreen } from './view/InfoScreen.ts';
import { IntroScreen } from './view/IntroScreen.ts';
import { ReelFrame } from './view/ReelFrame.ts';
import { ReelView } from './view/ReelView.ts';
import { Sky } from './view/Sky.ts';
import { createSymbolTextures, type SymbolTextures } from './view/symbolTextures.ts';
import {
  CELL_W, COLORS, DESIGN_WIDTH, LAYOUTS, REELS_H, REELS_W, REELS_X, REELS_Y, REEL_GAP, cellCenter,
  type Orientation,
} from './view/theme.ts';
import { WinPresenter } from './view/WinPresenter.ts';

type State = 'intro' | 'idle' | 'spinning' | 'freeSpins' | 'bigWin' | 'showingWin' | 'gamble';

const SPIN_MS = 700; // minimum spin time before reel 1 stops
const STAGGER_MS = 170; // delay between each reel stopping
const ANTICIPATION_MS = 1500; // extra spin time for a reel that could land the 3rd scatter
const FREE_SPIN_WIN_SHOW_MS = 1800;

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class Game {
  private readonly app: Application;
  private readonly rng = new CryptoRng();
  private readonly textures: SymbolTextures;

  // Display tree (see the diagram above).
  private readonly sky: Sky;
  private readonly world = new Container();
  private readonly machine = new Container();
  private readonly frame = new ReelFrame();
  private readonly reels: ReelView[];
  private readonly expandLayer = new Container();
  private readonly idle: IdleAnimator;
  private readonly anticipation = new Anticipation();
  private readonly effectsLayer = new Container();
  private readonly winPresenter: WinPresenter;
  private readonly banner = new Banner();
  private readonly gambleView: GambleView;
  private readonly hud: Hud;
  private readonly bigWin: BigWin;
  private readonly jackpotBonus: JackpotBonus;
  private readonly featureScreen = new FeatureScreen();
  private readonly infoScreen: InfoScreen;
  /** Area the logo + frame cover, in machine coordinates (measured once). */
  private machineBounds = { x: 0, y: 0, w: 1, h: 1 };
  private readonly flash = new Graphics().rect(-3000, -3000, 9000, 9000).fill(0xffffff);
  private intro: IntroScreen | null;

  private state: State = 'intro';
  private orientation: Orientation = 'landscape';
  private screenSize = '';
  private balance = 0;
  private connected = false;
  private jackpotValues: JackpotValues = { ...JACKPOT_SEED };
  private lineBetIndex = 0;
  private pendingWin = 0; // a win not yet added to the balance (can be gambled)
  private gambleRound = 0;
  private reelsSpinning = false;
  private pendingStops: (() => void)[] = [];
  private tallWilds = new Map<number, Sprite>();

  constructor(app: Application) {
    this.app = app;
    this.textures = createSymbolTextures(app.renderer);
    this.sky = new Sky();
    app.stage.addChild(this.sky, this.world);

    // ---- The machine: logo, frame, reels and everything drawn over them.
    const logo = new Sprite(art('logo'));
    logo.anchor.set(0.5);
    logo.scale.set(480 / logo.texture.width);
    logo.position.set(DESIGN_WIDTH / 2, 40);
    const logoTop = logo.y - logo.height / 2;
    const o = this.frame.outer;
    this.machineBounds = { x: o.x, y: Math.min(logoTop, o.y), w: o.w, h: o.y + o.h - Math.min(logoTop, o.y) };
    gsap.to(logo.scale, { x: logo.scale.x * 1.03, y: logo.scale.y * 1.03, duration: 1.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });

    const reelsContainer = new Container();
    reelsContainer.position.set(REELS_X, REELS_Y);
    this.reels = REEL_STRIPS.map((strip, i) => {
      const reel = new ReelView(strip, this.textures.full, this.rng.int(strip.length));
      reel.x = i * (CELL_W + REEL_GAP);
      reelsContainer.addChild(reel);
      return reel;
    });
    const mask = new Graphics().rect(0, 0, REELS_W, REELS_H).fill(0xffffff);
    reelsContainer.addChild(mask);
    reelsContainer.mask = mask;

    this.winPresenter = new WinPresenter(this.reels, this.textures, (text) => this.hud.setMessage(text));
    this.idle = new IdleAnimator(this.reels, this.textures);
    this.gambleView = new GambleView((color) => this.guess(color));
    // Order matters: velvet back → reels → drum shading → gold frame on top of the reel edges.
    this.machine.addChild(
      this.frame.back, reelsContainer, this.idle, this.expandLayer, this.frame.shade, this.frame.front, logo,
      this.anticipation, this.winPresenter, this.effectsLayer, this.banner, this.gambleView,
    );

    // ---- HUD and full-screen overlays.
    this.hud = new Hud({
      spin: () => this.onSpinPressed(),
      betDown: () => this.changeBet(-1),
      betUp: () => this.changeBet(1),
      gamble: () => this.openGamble(),
      collect: () => this.collect(),
      toggleMute: () => this.toggleMute(),
      info: () => this.openInfo(),
    });
    this.bigWin = new BigWin(app.renderer);
    this.jackpotBonus = new JackpotBonus();
    this.infoScreen = new InfoScreen(this.textures);
    this.intro = new IntroScreen(this.textures);
    this.flash.alpha = 0;
    this.flash.eventMode = 'none';
    this.world.addChild(this.machine, this.hud, this.bigWin, this.jackpotBonus, this.featureScreen, this.infoScreen, this.intro, this.flash);

    window.addEventListener('keydown', (e) => this.onKey(e));
    this.installCheats();
    app.ticker.add((ticker) => this.update(ticker.deltaMS));

    this.hud.setMuted(sound.muted);
    this.hud.setCredit(this.balance, false);
    void this.connect();
    this.layout();
    this.refreshHud();
    void this.intro.play().then(() => {
      this.intro = null;
      sound.startMusic(); // the tap that closed the intro also unlocked audio
      this.state = 'idle';
      this.hud.setMessage('Press SPIN (or the space bar) to play');
      this.refreshHud();
    });
  }

  private get lineBet() {
    return LINE_BET_OPTIONS[this.lineBetIndex];
  }

  // ---------------------------------------------------------------- layout

  /** Fit the game to the window: landscape or portrait, scaled and centred. */
  private layout() {
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    this.orientation = sw >= sh ? 'landscape' : 'portrait';
    const L = LAYOUTS[this.orientation];
    // On phones taller than our design, use the extra height instead of leaving empty bands.
    const height = this.orientation === 'portrait' ? Math.max(L.height, (L.width * sh) / sw) : L.height;
    const extra = height - L.height;
    const scale = Math.min(sw / L.width, sh / height);
    this.world.scale.set(scale);
    this.world.position.set((sw - L.width * scale) / 2, (sh - height * scale) / 2);
    // Fit the machine (logo + frame) into its box, as big as possible, centred.
    const box = L.machineBox;
    const m = this.machineBounds;
    const ms = Math.min(box.w / m.w, box.h / m.h);
    this.machine.scale.set(ms);
    this.machine.position.set(box.x + (box.w - m.w * ms) / 2 - m.x * ms, box.y + extra * 0.25 - m.y * ms);
    this.hud.layout(this.orientation, extra);
    for (const overlay of [this.bigWin, this.jackpotBonus, this.featureScreen, this.infoScreen, this.intro]) overlay?.layout(L.width, height);
    this.sky.resize(sw, sh);
  }

  private update(deltaMs: number) {
    // Re-layout whenever the window changes size or shape.
    const size = `${this.app.screen.width}x${this.app.screen.height}`;
    if (size !== this.screenSize) {
      this.screenSize = size;
      this.layout();
    }
    for (const reel of this.reels) reel.update(deltaMs);
    // Symbols come alive only while waiting for a spin (never during spins or win shows).
    this.idle.active = this.state === 'idle' && !this.reelsSpinning && !this.infoScreen.isOpen;
    this.idle.update(deltaMs);
    this.banner.update(deltaMs);
    this.frame.update(deltaMs);
    this.sky.update(deltaMs);
    this.bigWin.update(deltaMs);
    this.hud.update(deltaMs);
  }

  private onKey(e: KeyboardEvent) {
    if (e.code === 'KeyM') this.toggleMute();
    if (e.code === 'Escape' && this.infoScreen.isOpen) this.infoScreen.close();
    if (e.code !== 'Space') return;
    e.preventDefault();
    if (this.intro?.isOpen) this.intro.close();
    else if (this.featureScreen.isOpen) this.featureScreen.close();
    else if (this.infoScreen.isOpen) return;
    else if (this.bigWin.isPlaying) this.bigWin.skip();
    else if (this.jackpotBonus.isOpen) this.jackpotBonus.pickRandom();
    else void this.onSpinPressed();
  }

  // ------------------------------------------------------------- main flow

  private async onSpinPressed() {
    if (this.reelsSpinning) return this.quickStop();
    if (this.state !== 'idle' && this.state !== 'showingWin') return;
    if (!this.connected) return this.hud.setMessage(errorText(new Error('OFFLINE')));
    if (this.state === 'showingWin') await this.collect();

    const bet = totalBet(this.lineBet);
    if (this.balance < bet) {
      if (this.balance < totalBet(LINE_BET_OPTIONS[0])) {
        this.applyState(await api.refill());
        this.hud.setMessage('Out of credits: here are new play credits');
      } else {
        this.hud.setMessage(errorText(new Error('NOT_ENOUGH_CREDITS')));
      }
      this.refreshHud();
      return;
    }

    this.state = 'spinning';
    this.winPresenter.clear();
    this.hud.setWin(0);
    this.hud.setMessage('Good luck!');
    this.balance -= bet; // shown at once; the server's number replaces it below
    this.refreshHud();

    // Start spinning right away so the game feels instant, THEN ask the server.
    // The result is decided on the server; the reels just land where it says.
    const startedAt = this.startReels();
    let response: Awaited<ReturnType<typeof api.spin>>;
    try {
      response = await api.spin(this.lineBet);
    } catch (err) {
      await this.abortReels();
      this.balance += bet;
      this.state = 'idle';
      this.hud.setMessage(errorText(err));
      this.refreshHud();
      return;
    }
    const round = response.round;
    const result = round.base;
    // The server already added any jackpot to the balance; we reveal it after the bonus.
    this.balance = response.balance - (round.jackpot?.amount ?? 0);
    this.refreshHud();
    await this.landReels(result, startedAt);

    let win = result.totalWin;
    if (result.freeSpinsWon > 0) {
      // Show the triggering spin's win first, then play the free spins.
      if (win > 0) {
        this.hud.setWin(win, true);
        this.winPresenter.show(result);
        this.playWinSound(win);
        await delay(FREE_SPIN_WIN_SHOW_MS);
        this.winPresenter.clear();
      }
      win += await this.playFreeSpins(result.freeSpinsWon, round.freeSpins, win);
    }

    if (round.jackpot) {
      this.state = 'bigWin';
      this.refreshHud();
      await this.jackpotBonus.play(round.jackpot, this.jackpotValues);
      this.balance += round.jackpot.amount;
      this.hud.setMessage(`${round.jackpot.level} JACKPOT ${round.jackpot.amount.toLocaleString()} added to your credit`);
      this.refreshHud();
    }
    this.setJackpots(response.jackpots);

    // Wins of 15x the bet or more get the full-screen celebration first.
    const big = BigWin.tierFor(win, bet) >= 0;
    if (big) {
      this.state = 'bigWin';
      this.refreshHud();
      this.frame.flash(4000);
      shake(this.machine, 12, 0.5);
      this.hud.setWin(0);
      await this.bigWin.play(win, bet);
    }

    if (win > 0) {
      this.pendingWin = response.pendingWin;
      this.state = 'showingWin';
      this.hud.setWin(win, !big);
      if (result.freeSpinsWon > 0) {
        this.hud.setMessage(`Total win ${win}: collect or gamble`);
      } else {
        this.winPresenter.show(result);
        if (!big) this.playWinSound(win);
      }
      this.frame.flash(1500);
    } else {
      this.state = 'idle';
      if (!round.jackpot) this.hud.setMessage('No win this time');
    }
    this.refreshHud();
  }

  /** Plays free spins automatically. Returns the total won in them. */
  private async playFreeSpins(awarded: number, results: SpinResult[], alreadyWon: number): Promise<number> {
    this.state = 'freeSpins';
    this.hud.setMessage('Free spins triggered!');
    this.refreshHud();
    sound.play('freeSpins');
    await this.featureScreen.show({
      title: `${awarded} FREE SPINS`,
      lines: [`All wins ×${FREE_SPINS_MULTIPLIER}`, 'Wilds expand to fill their reel!'],
      button: 'START',
      accent: 0x4dd2ff,
    });
    await this.transition(() => this.setFreeSpinsLook(true));

    let total = 0;
    let played = 0;
    while (played < awarded) {
      played++;
      this.hud.setFreeSpinsText(`FREE SPIN ${played} / ${awarded}   ×${FREE_SPINS_MULTIPLIER}`);
      this.hud.setMessage(`Free spin ${played} of ${awarded}`);

      // Free spins cost nothing. The server already played them all; we show them one by one.
      const result = results[played - 1];
      await this.landReels(result, this.startReels());
      if (result.expandedReels.length > 0) await this.expandWilds(result);

      if (result.totalWin > 0) {
        total += result.totalWin;
        this.hud.setWin(alreadyWon + total, true);
        this.winPresenter.show(result, this.tallWilds);
        this.playWinSound(result.totalWin);
        this.frame.flash(1200);
        await delay(FREE_SPIN_WIN_SHOW_MS);
        this.winPresenter.clear();
      } else {
        await delay(result.expandedReels.length > 0 ? 700 : 350);
      }
      this.clearTallWilds();
      if (result.freeSpinsWon > 0) {
        awarded += result.freeSpinsWon; // retrigger!
        sound.play('freeSpins');
        await this.banner.show(`+${result.freeSpinsWon} FREE SPINS`, 'Retrigger!', 1800);
      }
    }

    await this.transition(() => this.setFreeSpinsLook(false));
    sound.play('winBig');
    await this.featureScreen.show({
      title: 'FREE SPINS COMPLETE',
      lines: [`You won ${total.toLocaleString()}`, `in ${played} free spins`],
      button: 'CONTINUE',
      accent: COLORS.gold,
    });
    return total;
  }

  /**
   * Spins all reels and resolves when the last one has landed on `result.stops`.
   *
   * ANTICIPATION: the result is already known, so we know in advance if a reel
   * could complete 3 scatters. Those reels spin longer and slower, with a glow
   * around them. It is pure theatre: it never changes the outcome.
   */
  private startReels(): number {
    this.reelsSpinning = true;
    this.hud.setSpinning(true);
    this.refreshHud();
    sound.play('spinStart');
    sound.startSpinLoop();
    for (const reel of this.reels) reel.startSpin();
    return performance.now();
  }

  /** If the server can't be reached: land the reels where they are, with no result. */
  private async abortReels() {
    await Promise.all(this.reels.map((reel) => reel.stopAt(reel.symbolIndexNow())));
    sound.stopSpinLoop();
    this.reelsSpinning = false;
    this.hud.setSpinning(false);
  }

  private async landReels(result: SpinResult, startedAt: number) {
    // If the server took a while, the reels have already spun longer: count that time.
    const elapsed = performance.now() - startedAt;
    const scattersBefore = (reel: number) => result.landed.slice(0, reel).filter((c) => c.includes(SCATTER)).length;
    let at = SPIN_MS;
    const plan = this.reels.map((_, i) => {
      const tease = i > 0 && scattersBefore(i) >= 2;
      if (i > 0) at += tease ? ANTICIPATION_MS : STAGGER_MS;
      return { at, tease };
    });

    let scatters = 0;
    const stopped = this.reels.map(() => false);
    const onLand = (i: number) => {
      sound.play('reelStop');
      const row = result.landed[i].indexOf(SCATTER);
      if (row >= 0) {
        scatters++;
        sound.play('scatter', scatters);
        const { x, y } = cellCenter(i, row);
        ring(this.effectsLayer, x, y, 0xffe27a);
        if (scatters >= 3) shake(this.machine, 8, 0.35);
      }
      const next = i + 1;
      if (plan[next]?.tease && !stopped[next]) {
        this.anticipation.show(next);
        this.reels[next].speedFactor = 0.6;
        sound.play('tease');
      } else {
        this.anticipation.hide();
      }
    };

    const landed = this.reels.map(
      (reel, i) =>
        new Promise<void>((resolve) => {
          const stop = () => {
            if (stopped[i]) return;
            stopped[i] = true;
            clearTimeout(timer);
            reel.stopAt(result.stops[i]).then(() => {
              onLand(i);
              resolve();
            });
          };
          const timer = setTimeout(stop, Math.max(60 + i * 60, plan[i].at - elapsed));
          this.pendingStops.push(stop);
        }),
    );
    await Promise.all(landed);
    this.anticipation.hide();
    sound.stopSpinLoop();
    this.pendingStops = [];
    this.reelsSpinning = false;
    this.hud.setSpinning(false);
    this.refreshHud();
  }

  /** Expanding wilds: a tall WILD grows out of each wild until it covers its reel. */
  private async expandWilds(result: SpinResult) {
    sound.play('expand');
    for (const reel of result.expandedReels) {
      const row = result.landed[reel].indexOf(WILD);
      const tall = new Sprite(this.textures.tallWild);
      // Anchor on the wild's own row, so it grows up and down from there.
      tall.anchor.set(0.5, (row + 0.5) / ROW_COUNT);
      const c = cellCenter(reel, row);
      tall.position.set(c.x, c.y);
      this.expandLayer.addChild(tall);
      this.tallWilds.set(reel, tall);
      gsap.fromTo(tall.scale, { x: 1, y: 1 / ROW_COUNT }, { y: 1, duration: 0.55, ease: 'back.out(1.6)' });
      ring(this.effectsLayer, c.x, c.y, 0x6cf09a);
    }
    await delay(700);
  }

  private clearTallWilds() {
    this.expandLayer.removeChildren().forEach((c) => c.destroy());
    this.tallWilds.clear();
  }

  /** Pressing SPIN again while spinning stops all reels right away. */
  private quickStop() {
    this.anticipation.hide();
    for (const stop of this.pendingStops) stop();
  }

  /** A white flash with a shockwave; `midpoint` runs while the screen is white. */
  private async transition(midpoint: () => void) {
    sound.play('spinStart');
    await gsap.to(this.flash, { alpha: 1, duration: 0.25, ease: 'power2.in' });
    midpoint();
    const wave = new ShockwaveFilter({
      center: { x: this.app.screen.width / 2, y: this.app.screen.height / 2 },
      amplitude: 28, wavelength: 180, speed: 900, brightness: 1.15, radius: -1,
    });
    this.app.stage.filters = [wave];
    gsap.to(this.flash, { alpha: 0, duration: 0.6, ease: 'power2.out' });
    await gsap.to(wave, { time: 1.4, duration: 1.4, ease: 'none' });
    this.app.stage.filters = [];
  }

  /** Free spins get their own colours so the player knows they're in the bonus. */
  private setFreeSpinsLook(on: boolean) {
    const theme = on ? 'freeSpins' : 'normal';
    this.sky.setTheme(theme);
    this.frame.setTheme(theme);
    sound.setMusic(theme);
    if (!on) this.hud.setFreeSpinsText('');
  }

  // ------------------------------------------------------------ the rest

  private toggleMute() {
    sound.setMuted(!sound.muted);
    this.hud.setMuted(sound.muted);
  }

  private openInfo() {
    if (this.state !== 'idle' && this.state !== 'showingWin') return;
    this.infoScreen.open(this.lineBet);
  }

  /** Bigger wins get bigger sounds. Tiers are measured in multiples of the total bet. */
  private playWinSound(win: number) {
    const multiple = win / totalBet(this.lineBet);
    sound.play(multiple >= 15 ? 'winBig' : multiple >= 3 ? 'winMedium' : 'winSmall');
  }

  private changeBet(direction: number) {
    if (this.state !== 'idle' && this.state !== 'showingWin') return;
    this.lineBetIndex = Math.max(0, Math.min(LINE_BET_OPTIONS.length - 1, this.lineBetIndex + direction));
    this.refreshHud();
  }

  private async collect() {
    if (this.state !== 'showingWin' && this.state !== 'gamble') return;
    if (this.gambleView.busy) return;
    const amount = this.pendingWin;
    if (amount > 0) sound.play('collect');
    this.winPresenter.clear();
    this.gambleView.close();
    this.state = 'idle';
    this.pendingWin = 0;
    this.gambleRound = 0;
    this.balance += amount; // shown at once; the server confirms below
    this.hud.setMessage(`Collected ${amount}`);
    this.refreshHud();
    try {
      this.applyState(await api.collect());
    } catch (err) {
      this.hud.setMessage(errorText(err));
    }
  }

  private openGamble() {
    if (this.state !== 'showingWin') return;
    this.state = 'gamble';
    this.winPresenter.clear();
    this.gambleView.open(this.pendingWin, MAX_GAMBLE_ROUNDS - this.gambleRound);
    this.hud.setMessage('Red or black?');
    this.refreshHud();
  }

  private async guess(color: CardColor) {
    if (this.state !== 'gamble' || this.gambleView.busy) return;
    let response: Awaited<ReturnType<typeof api.gamble>>;
    try {
      response = await api.gamble(color); // the server draws the card
    } catch (err) {
      this.hud.setMessage(errorText(err));
      return;
    }
    const result = { suit: response.suit, won: response.won, newAmount: response.pendingWin };
    this.balance = response.balance;
    this.gambleRound++;
    this.refreshHud();
    sound.play('cardFlip');
    setTimeout(() => sound.play(result.won ? 'gambleWin' : 'gambleLose'), 330);
    await this.gambleView.reveal(result.suit, result.won);

    this.pendingWin = result.newAmount;
    this.hud.setWin(this.pendingWin, true);
    if (!result.won) {
      this.gambleRound = 0;
      this.gambleView.close();
      this.state = 'idle';
      this.hud.setMessage('Gamble lost');
    } else if (this.gambleRound >= MAX_GAMBLE_ROUNDS) {
      this.collect();
    } else {
      this.gambleView.showRound(this.pendingWin, MAX_GAMBLE_ROUNDS - this.gambleRound);
    }
    this.refreshHud();
  }

  /** Update all numbers and which buttons can be pressed, based on the state. */
  private refreshHud() {
    const s = this.state;
    const canAct = s === 'idle' || s === 'showingWin';
    this.hud.setCredit(this.balance);
    this.hud.setBet(totalBet(this.lineBet));
    this.hud.spinButton.enabled = this.reelsSpinning || canAct;
    this.hud.gambleButton.enabled = s === 'showingWin';
    this.hud.collectButton.enabled = (s === 'showingWin' || s === 'gamble') && !this.gambleView.busy;
    this.hud.betDownButton.enabled = canAct && this.lineBetIndex > 0;
    this.hud.betUpButton.enabled = canAct && this.lineBetIndex < LINE_BET_OPTIONS.length - 1;
    this.hud.infoButton.enabled = canAct;
  }

  /** Dev-only test tools. They ask the server, which refuses unless it runs with --dev. */
  private installCheats() {
    if (!import.meta.env.DEV) return;
    const ask = (kind: string, extra: object = {}) => api.cheat(kind, extra).then((r) => r.message);
    (window as unknown as { cheat: object }).cheat = {
      sound,
      freeSpins: () => ask('freeSpins'),
      expand: () => ask('expand'),
      tease: () => ask('tease'),
      jackpot: (level = 'GRAND') => ask('jackpot', { level }),
      bigWin: (min = 20) => ask('bigWin', { min, lineBet: this.lineBet }),
    };
  }

  // ------------------------------------------------------------ server state

  /** Connect to the server: resume the saved session (balance survives reloads). */
  private async connect() {
    try {
      this.applyState(await api.session());
      this.connected = true;
      // Jackpots are shared by every player, so keep their values fresh.
      setInterval(() => api.jackpots().then((r) => this.state === 'idle' && this.setJackpots(r.jackpots)).catch(() => {}), 4000);
    } catch (err) {
      this.hud.setMessage(errorText(err));
    }
    this.refreshHud();
  }

  private applyState(state: PlayerState) {
    this.balance = state.balance;
    this.setJackpots(state.jackpots);
  }

  private setJackpots(values: JackpotValues) {
    this.jackpotValues = values;
    this.hud.setJackpots(values);
  }
}
