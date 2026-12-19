/**
 * One spinning reel.
 *
 * The reel is just a number, `position`: which strip index is at the top row.
 * Each frame we draw the symbols around that position. Decreasing it makes the
 * symbols move DOWN, like a real reel. The fractional part (e.g. 12.4) is how
 * far between two symbols the reel is, which gives smooth movement.
 *
 *   idle ──startSpin()──> spinning ──stopAt(index)──> stopping ──(bounce done)──> idle
 */
import { gsap } from 'gsap';
import { BlurFilter, Container, Sprite, type Texture } from 'pixi.js';
import { ROW_COUNT } from '../game/config.ts';
import type { SymbolId } from '../game/symbols.ts';
import { CELL_H, CELL_W } from './theme.ts';

const MAX_SPEED = 0.03; // cells per millisecond (30 symbols a second)
const ACCELERATION_MS = 200;
const STOP_DURATION_MS = 480;
const STOP_DISTANCE = 3; // how many cells the reel travels while slowing down

type Phase = 'idle' | 'spinning' | 'stopping';

/** Eases past the target and springs back: the "bounce" when a reel lands. */
function backOut(t: number, overshoot = 1.4): number {
  const p = t - 1;
  return 1 + (overshoot + 1) * p * p * p + overshoot * p * p;
}

export class ReelView extends Container {
  private readonly strip: SymbolId[];
  private readonly textures: Record<SymbolId, Texture>;
  // One sprite above the window, 3 visible, one below: 5 in total.
  private readonly sprites: Sprite[] = [];
  private readonly blur = new BlurFilter({ strengthX: 0, strengthY: 10, quality: 2 });

  private position_ = 0;
  private phase: Phase = 'idle';
  private elapsed = 0;
  private stopFrom = 0;
  private stopTo = 0;
  private resolveStop: (() => void) | null = null;
  /** 1 = normal speed. Anticipation slows a reel down to build suspense. */
  speedFactor = 1;

  constructor(strip: SymbolId[], textures: Record<SymbolId, Texture>, startIndex: number) {
    super();
    this.strip = strip;
    this.textures = textures;
    this.position_ = startIndex;
    for (let i = 0; i < ROW_COUNT + 2; i++) {
      const sprite = new Sprite();
      sprite.anchor.set(0.5);
      sprite.x = CELL_W / 2;
      this.addChild(sprite);
      this.sprites.push(sprite);
    }
    this.redraw();
  }

  get isSpinning() {
    return this.phase !== 'idle';
  }

  /** The sprite currently showing a given visible row (0 = top). */
  spriteAtRow(row: number): Sprite {
    return this.sprites[row + 1];
  }

  /** The strip index nearest to where the reel is now (used to stop it in place). */
  symbolIndexNow(): number {
    return Math.round(this.position_);
  }

  /** Which symbol a visible row is showing (when the reel is standing still). */
  symbolAtRow(row: number): SymbolId {
    const n = this.strip.length;
    return this.strip[(((Math.round(this.position_) + row) % n) + n) % n];
  }

  startSpin() {
    this.phase = 'spinning';
    this.elapsed = 0;
    this.filters = [this.blur];
  }

  /** Slow down and land so that `stopIndex` is in the top row. Resolves when landed. */
  stopAt(stopIndex: number): Promise<void> {
    if (this.phase !== 'spinning') return Promise.resolve();
    // Trick used by most slot games: the strip shown while spinning is a blur,
    // so we can quietly jump to a spot just above the target and finish from there.
    const fraction = this.position_ - Math.floor(this.position_);
    this.stopFrom = stopIndex + STOP_DISTANCE + fraction;
    this.stopTo = stopIndex;
    this.position_ = this.stopFrom;
    this.elapsed = 0;
    this.phase = 'stopping';
    this.filters = [];
    return new Promise((resolve) => (this.resolveStop = resolve));
  }

  update(deltaMs: number) {
    if (this.phase === 'idle') return;
    this.elapsed += deltaMs;

    if (this.phase === 'spinning') {
      const speed = MAX_SPEED * this.speedFactor * Math.min(1, this.elapsed / ACCELERATION_MS);
      this.position_ -= speed * deltaMs;
    } else {
      const t = Math.min(1, this.elapsed / STOP_DURATION_MS);
      this.position_ = this.stopFrom + (this.stopTo - this.stopFrom) * backOut(t);
      if (t >= 1) {
        this.position_ = this.stopTo;
        this.phase = 'idle';
        this.speedFactor = 1;
        this.squash();
        this.resolveStop?.();
        this.resolveStop = null;
      }
    }
    this.redraw();
  }

  /** Landing "squash and stretch": symbols flatten a little, then spring back. */
  private squash() {
    for (let row = 0; row < ROW_COUNT; row++) {
      const sprite = this.spriteAtRow(row);
      gsap.fromTo(sprite.scale, { x: 1.06, y: 0.9 }, { x: 1, y: 1, duration: 0.45, ease: 'elastic.out(1, 0.45)', delay: row * 0.03 });
    }
  }

  private redraw() {
    const base = Math.floor(this.position_);
    const fraction = this.position_ - base;
    const n = this.strip.length;
    this.sprites.forEach((sprite, i) => {
      const stripIndex = (((base + i - 1) % n) + n) % n;
      sprite.texture = this.textures[this.strip[stripIndex]];
      sprite.y = (i - 1 - fraction) * CELL_H + CELL_H / 2;
    });
  }
}
