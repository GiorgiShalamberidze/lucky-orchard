/**
 * "Living" symbols: while the game waits for the player, a random symbol on the
 * reels plays a short animation every couple of seconds. The bell rings, WILD
 * and 7 get a shine sweeping across them, the star spins and sparkles, fruit
 * bounces or wobbles. Real slots do this so the screen never looks frozen.
 *
 * Trick: we hide the reel's sprite for that cell and animate a copy on top.
 */
import { gsap } from 'gsap';
import { Container, FillGradient, Graphics, Sprite } from 'pixi.js';
import { ROW_COUNT } from '../game/config.ts';
import type { SymbolId } from '../game/symbols.ts';
import type { ReelView } from './ReelView.ts';
import { art } from './assets.ts';
import type { SymbolTextures } from './symbolTextures.ts';
import { cellCenter } from './theme.ts';

const SPECIAL: SymbolId[] = ['BELL', 'WILD', 'SEVEN', 'STAR'];

export class IdleAnimator extends Container {
  private readonly reels: ReelView[];
  private readonly textures: SymbolTextures;
  private wait = 1500;
  private current: { timeline: gsap.core.Timeline; hidden: Sprite; layer: Container } | null = null;
  private active_ = false;

  constructor(reels: ReelView[], textures: SymbolTextures) {
    super();
    this.reels = reels;
    this.textures = textures;
  }

  /** Only animate while the game is idle; switching off cancels at once. */
  set active(on: boolean) {
    if (on === this.active_) return;
    this.active_ = on;
    if (!on) this.cancel();
    this.wait = 1200;
  }

  update(deltaMs: number) {
    if (!this.active_ || this.current) return;
    this.wait -= deltaMs;
    if (this.wait > 0) return;
    this.wait = 1600 + Math.random() * 1600;
    this.playOne();
  }

  private cancel() {
    if (!this.current) return;
    this.current.timeline.kill();
    this.finish();
  }

  private finish() {
    if (!this.current) return;
    this.current.hidden.alpha = 1;
    const layer = this.current.layer;
    for (const child of layer.children) gsap.killTweensOf([child, child.scale]);
    layer.destroy({ children: true });
    this.current = null;
  }

  private playOne() {
    // Prefer the special symbols when one is visible: they have the best animations.
    const cells: { reel: number; row: number; symbol: SymbolId }[] = [];
    this.reels.forEach((reel, r) => {
      for (let row = 0; row < ROW_COUNT; row++) cells.push({ reel: r, row, symbol: reel.symbolAtRow(row) });
    });
    const specials = cells.filter((c) => SPECIAL.includes(c.symbol));
    const pool = specials.length > 0 && Math.random() < 0.7 ? specials : cells;
    const { reel, row, symbol } = pool[Math.floor(Math.random() * pool.length)];

    const hidden = this.reels[reel].spriteAtRow(row);
    const { x, y } = cellCenter(reel, row);
    const layer = new Container();
    layer.position.set(x, y);
    const sprite = new Sprite(this.textures.art[symbol]);
    sprite.anchor.set(0.5);
    layer.addChild(sprite);
    this.addChild(layer);
    hidden.alpha = 0;

    const timeline = gsap.timeline({ onComplete: () => this.finish() });
    this.current = { timeline, hidden, layer };
    const s = sprite.scale;

    switch (symbol) {
      case 'BELL':
        // Ring: swing from the top a few times, getting smaller.
        sprite.anchor.set(0.5, 0.2);
        sprite.y = -(0.5 - 0.2) * sprite.height;
        for (const angle of [0.32, -0.26, 0.18, -0.1, 0]) timeline.to(sprite, { rotation: angle, duration: 0.16, ease: 'sine.inOut' });
        break;
      case 'WILD':
      case 'SEVEN':
        timeline.to(s, { x: 1.1, y: 1.1, duration: 0.25, ease: 'power2.out' }).to(s, { x: 1, y: 1, duration: 0.5, ease: 'elastic.out(1, 0.5)' }, 0.5);
        this.shine(layer, sprite, timeline);
        break;
      case 'STAR':
        timeline.to(sprite, { rotation: Math.PI * 2 / 5, duration: 0.7, ease: 'back.inOut(1.5)' })
          .to(s, { x: 1.15, y: 1.15, duration: 0.2, yoyo: true, repeat: 1 }, 0.1);
        this.sparkles(layer, timeline);
        break;
      case 'CHERRY':
      case 'GRAPES':
        timeline.to(sprite, { y: -10, duration: 0.18, ease: 'power2.out' })
          .to(sprite, { y: 0, duration: 0.18, ease: 'power2.in' })
          .to(s, { x: 1.1, y: 0.9, duration: 0.07 })
          .to(s, { x: 1, y: 1, duration: 0.4, ease: 'elastic.out(1, 0.4)' });
        break;
      default:
        // Lemon, orange, melon: a little wobble.
        for (const angle of [0.12, -0.1, 0.06, 0]) timeline.to(sprite, { rotation: angle, duration: 0.14, ease: 'sine.inOut' });
    }
  }

  /** A bright band sweeping across the symbol, clipped to the symbol's shape. */
  private shine(layer: Container, sprite: Sprite, timeline: gsap.core.Timeline) {
    const mask = new Sprite(sprite.texture);
    mask.anchor.set(0.5);
    const band = new Graphics().rect(-18, -110, 36, 220).fill(new FillGradient({
      type: 'linear', start: { x: 0, y: 0 }, end: { x: 1, y: 0 },
      colorStops: [{ offset: 0, color: 'rgba(255,255,255,0)' }, { offset: 0.5, color: 'rgba(255,255,230,0.85)' }, { offset: 1, color: 'rgba(255,255,255,0)' }],
      textureSpace: 'local',
    }));
    band.rotation = 0.4;
    band.blendMode = 'add';
    band.mask = mask;
    layer.addChild(mask, band);
    timeline.fromTo(band, { x: -110 }, { x: 110, duration: 0.7, ease: 'power2.inOut' }, 0.05);
  }

  /** A few sparkles popping around the symbol. */
  private sparkles(layer: Container, timeline: gsap.core.Timeline) {
    for (let i = 0; i < 5; i++) {
      const sp = new Sprite(art('sparkle'));
      sp.anchor.set(0.5);
      sp.blendMode = 'add';
      const a = (i / 5) * Math.PI * 2;
      sp.position.set(Math.cos(a) * 52, Math.sin(a) * 46);
      sp.scale.set(0);
      layer.addChild(sp);
      timeline.to(sp.scale, { x: 0.09, y: 0.09, duration: 0.2, yoyo: true, repeat: 1, ease: 'power2.out' }, 0.15 + i * 0.07);
    }
  }
}
