/**
 * BIG WIN celebration: a full-screen overlay with spinning light rays, a
 * coin shower and a number that counts up. The title climbs through the tiers
 * (BIG → SUPER → MEGA) as the number passes each one.
 *
 * Click or press space to skip to the end. `play()` returns a promise that
 * resolves when it's gone, so the game can simply `await` it.
 */
import { BlurFilter, Container, FillGradient, Graphics, Sprite, Text, type Renderer, type Texture } from 'pixi.js';
import { art } from './assets.ts';
import { sound } from '../audio/sound.ts';
import { FONT } from './theme.ts';

/** Win size (as a multiple of the total bet) needed for each tier. */
export const BIG_WIN_TIERS = [
  { name: 'BIG WIN', multiple: 15, color: 0xffc93c },
  { name: 'SUPER WIN', multiple: 30, color: 0xff7ad9 },
  { name: 'MEGA WIN', multiple: 60, color: 0x7fe3ff },
];

const COUNT_MS_PER_TIER = 2200;
const HOLD_MS = 1800;
const FADE_MS = 300;
const MAX_COINS = 140;
const GRAVITY = 0.0016; // px per ms²

interface Coin {
  sprite: Sprite;
  vx: number;
  vy: number;
  spin: number;
  phase: number;
}

export class BigWin extends Container {
  private readonly rays = new Graphics();
  private readonly title: Text;
  private readonly amountText: Text;
  private readonly coinLayer = new Container();
  private readonly coinTexture: Texture;
  private coins: Coin[] = [];

  private active = false;
  private elapsed = 0;
  private countMs = 0;
  private amount = 0;
  private bet = 0;
  private tierIndex = -1;
  private phase: 'counting' | 'holding' | 'fading' = 'counting';
  private phaseTime = 0;
  private coinTimer = 0;
  private soundTimer = 0;
  private resolve: (() => void) | null = null;
  private phaseTimeSinceTier = 0;
  private elapsedTotal = 0;
  private hint: Text;
  /** Size of the game area (changes with the layout). */
  private w = 1280;
  private h = 720;

  constructor(renderer: Renderer) {
    super();
    void renderer;
    this.coinTexture = art('coin');

    const dim = new Graphics().rect(-3000, -3000, 9000, 9000).fill({ color: 0x000000, alpha: 0.78 });
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      this.rays
        .moveTo(0, 0)
        .lineTo(Math.cos(a - 0.07) * 800, Math.sin(a - 0.07) * 800)
        .lineTo(Math.cos(a + 0.07) * 800, Math.sin(a + 0.07) * 800)
        .closePath()
        .fill({ color: 0xffe7a8, alpha: 0.12 });
    }
    this.rays.filters = [new BlurFilter({ strength: 12, quality: 3 })];

    this.title = new Text({
      text: '',
      style: {
        fontFamily: FONT, fontSize: 96, letterSpacing: 4,
        fill: new FillGradient({
          type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
          colorStops: [{ offset: 0, color: 0xffffff }, { offset: 0.5, color: 0xffe27a }, { offset: 1, color: 0xe08a00 }],
          textureSpace: 'local',
        }),
        stroke: { color: 0x5a2a00, width: 10 },
        dropShadow: { color: 0x000000, alpha: 0.7, blur: 10, distance: 8, angle: Math.PI / 2 },
      },
    });
    this.title.anchor.set(0.5);

    this.amountText = new Text({
      text: '0',
      style: {
        fontFamily: FONT, fontSize: 84, fill: 0xffffff,
        stroke: { color: 0x3a1000, width: 8 },
        dropShadow: { color: 0x000000, alpha: 0.7, blur: 8, distance: 6, angle: Math.PI / 2 },
      },
    });
    this.amountText.anchor.set(0.5);

    this.hint = new Text({ text: 'click to skip', style: { fontFamily: FONT, fontSize: 16, fill: 0xffffff } });
    this.hint.alpha = 0.5;
    this.hint.anchor.set(0.5);

    this.addChild(dim, this.rays, this.coinLayer, this.title, this.amountText, this.hint);
    this.layout(1280, 720);
    this.eventMode = 'static';
    this.on('pointertap', () => this.skip());
    this.visible = false;
  }

  layout(width: number, height: number) {
    this.w = width;
    this.h = height;
    this.rays.position.set(width / 2, height / 2 - 30);
    this.title.position.set(width / 2, height / 2 - 70);
    this.amountText.position.set(width / 2, height / 2 + 50);
    this.hint.position.set(width / 2, height - 40);
    // Shrink the big title on narrow (portrait) screens.
    const fit = Math.min(1, (width - 40) / 760);
    this.title.style.fontSize = 96 * fit;
    this.amountText.style.fontSize = 84 * fit;
  }

  get isPlaying() {
    return this.active;
  }

  /** The tier a win reaches, or -1 if it isn't a big win. */
  static tierFor(win: number, bet: number) {
    let tier = -1;
    BIG_WIN_TIERS.forEach((t, i) => {
      if (win >= t.multiple * bet) tier = i;
    });
    return tier;
  }

  play(amount: number, bet: number): Promise<void> {
    this.amount = amount;
    this.bet = bet;
    // Count longer for bigger wins: one stretch of time per tier reached.
    this.countMs = COUNT_MS_PER_TIER * (BigWin.tierFor(amount, bet) + 1);
    this.elapsed = 0;
    this.phase = 'counting';
    this.phaseTime = 0;
    this.tierIndex = -1;
    this.active = true;
    this.visible = true;
    this.alpha = 1;
    this.amountText.text = '0';
    return new Promise((resolve) => (this.resolve = resolve));
  }

  /** Jump straight to the final amount. */
  skip() {
    if (!this.active || this.phase !== 'counting') return;
    this.elapsed = this.countMs;
  }

  update(deltaMs: number) {
    this.updateCoins(deltaMs);
    if (!this.active) return;
    this.rays.rotation += deltaMs * 0.0004;

    if (this.phase === 'counting') {
      this.elapsed = Math.min(this.countMs, this.elapsed + deltaMs);
      // Ease-out: fast at first, slowing down near the end (builds drama).
      const t = this.elapsed / this.countMs;
      const shown = Math.round(this.amount * (1 - (1 - t) ** 3));
      this.amountText.text = shown.toLocaleString();
      this.setTier(BigWin.tierFor(shown, this.bet));

      this.coinTimer += deltaMs;
      while (this.coinTimer > 25) {
        this.coinTimer -= 25;
        this.spawnCoin();
      }
      this.soundTimer += deltaMs;
      if (this.soundTimer > 280) {
        this.soundTimer = 0;
        sound.play('collect');
      }
      if (t >= 1) this.nextPhase('holding');
    } else if (this.phase === 'holding') {
      this.phaseTime += deltaMs;
      if (this.phaseTime >= HOLD_MS) this.nextPhase('fading');
    } else {
      this.phaseTime += deltaMs;
      this.alpha = Math.max(0, 1 - this.phaseTime / FADE_MS);
      if (this.phaseTime >= FADE_MS) {
        this.active = false;
        this.visible = false;
        for (const c of this.coins) c.sprite.destroy();
        this.coins = [];
        this.resolve?.();
        this.resolve = null;
      }
    }

    // The title "breathes" and pops when it changes tier.
    const pop = Math.max(0, 1 - this.phaseTimeSinceTier / 350);
    this.title.scale.set(1 + 0.04 * Math.sin(this.elapsedTotal / 180) + 0.35 * pop);
    this.phaseTimeSinceTier += deltaMs;
    this.elapsedTotal += deltaMs;
  }

  private nextPhase(phase: 'holding' | 'fading') {
    this.phase = phase;
    this.phaseTime = 0;
    if (phase === 'holding') {
      this.amountText.text = this.amount.toLocaleString();
      this.setTier(BigWin.tierFor(this.amount, this.bet));
      // A final burst of coins.
      for (let i = 0; i < 40; i++) this.spawnCoin(true);
    }
  }

  private setTier(index: number) {
    const i = Math.max(0, index);
    if (i === this.tierIndex) return;
    this.tierIndex = i;
    const tier = BIG_WIN_TIERS[i];
    this.title.text = tier.name;
    this.title.style.stroke = { color: darken(tier.color), width: 10 };
    this.phaseTimeSinceTier = 0;
    sound.play('winBig');
  }

  private spawnCoin(burst = false) {
    if (this.coins.length >= MAX_COINS) return;
    const sprite = new Sprite(this.coinTexture);
    sprite.anchor.set(0.5);
    sprite.scale.set(0.09 + Math.random() * 0.08);
    let vx: number;
    let vy: number;
    if (burst) {
      // Fountain from the centre.
      sprite.position.set(this.w / 2, this.h / 2 + 40);
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.8;
      const speed = 0.7 + Math.random() * 0.6;
      vx = Math.cos(a) * speed;
      vy = Math.sin(a) * speed;
    } else {
      sprite.position.set(Math.random() * this.w, -30);
      vx = (Math.random() - 0.5) * 0.1;
      vy = 0.1 + Math.random() * 0.25;
    }
    this.coinLayer.addChild(sprite);
    this.coins.push({ sprite, vx, vy, spin: 0.006 + Math.random() * 0.01, phase: Math.random() * 6 });
  }

  private updateCoins(deltaMs: number) {
    this.coins = this.coins.filter((c) => {
      c.vy += GRAVITY * deltaMs;
      c.sprite.x += c.vx * deltaMs;
      c.sprite.y += c.vy * deltaMs;
      c.phase += c.spin * deltaMs;
      // Squashing the width with cos() makes the coin look like it's flipping.
      c.sprite.scale.x = Math.abs(c.sprite.scale.y * Math.cos(c.phase));
      if (c.sprite.y > this.h + 40) {
        c.sprite.destroy();
        return false;
      }
      return true;
    });
  }
}

function darken(color: number) {
  const r = ((color >> 16) & 0xff) * 0.3;
  const g = ((color >> 8) & 0xff) * 0.3;
  const b = (color & 0xff) * 0.3;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}
