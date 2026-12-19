/**
 * Small reusable effects: the anticipation glow around a reel, expanding
 * rings, and screen shake. All in machine coordinates.
 */
import { GlowFilter } from 'pixi-filters';
import { gsap } from 'gsap';
import { Container, Graphics, Sprite } from 'pixi.js';
import { art } from './assets.ts';
import { CELL_W, REEL_GAP, REELS_H, REELS_Y, REELS_X } from './theme.ts';

/** A pulsing glowing frame around one reel, with sparks rising inside it. */
export class Anticipation extends Container {
  private readonly frame = new Graphics();
  private readonly sparks = new Container();
  private readonly glow = new GlowFilter({ color: 0xffd34d, distance: 24, outerStrength: 3, quality: 0.2 });
  private sparkTimer: gsap.core.Tween | null = null;

  constructor() {
    super();
    this.frame
      .roundRect(-4, -4, CELL_W + 8, REELS_H + 8, 14)
      .stroke({ width: 6, color: 0xffe27a })
      .roundRect(-4, -4, CELL_W + 8, REELS_H + 8, 14)
      .fill({ color: 0xffd34d, alpha: 0.08 });
    this.frame.filters = [this.glow];
    this.addChild(this.frame, this.sparks);
    this.visible = false;
    gsap.to(this.glow, { outerStrength: 7, duration: 0.25, yoyo: true, repeat: -1 });
  }

  show(reel: number) {
    this.position.set(REELS_X + reel * (CELL_W + REEL_GAP), REELS_Y);
    this.visible = true;
    this.alpha = 0;
    gsap.to(this, { alpha: 1, duration: 0.2 });
    this.sparkTimer?.kill();
    this.sparkTimer = gsap.to({}, { duration: 0.05, repeat: -1, onRepeat: () => this.spark() });
  }

  hide() {
    this.sparkTimer?.kill();
    this.sparkTimer = null;
    gsap.to(this, { alpha: 0, duration: 0.2, onComplete: () => { this.visible = false; } });
  }

  private spark() {
    const s = new Sprite(art('sparkle'));
    s.anchor.set(0.5);
    s.scale.set(0.04 + Math.random() * 0.05);
    s.blendMode = 'add';
    s.position.set(Math.random() * CELL_W, REELS_H);
    this.sparks.addChild(s);
    gsap.to(s, {
      y: -10, x: s.x + (Math.random() - 0.5) * 40, alpha: 0,
      duration: 0.6 + Math.random() * 0.5, ease: 'power1.out', onComplete: () => s.destroy(),
    });
  }
}

/** An expanding, fading ring: used when a scatter lands. */
export function ring(layer: Container, x: number, y: number, color: number) {
  const g = new Graphics().circle(0, 0, 40).stroke({ width: 6, color });
  g.position.set(x, y);
  layer.addChild(g);
  gsap.timeline({ onComplete: () => g.destroy() })
    .fromTo(g.scale, { x: 0.6, y: 0.6 }, { x: 2.2, y: 2.2, duration: 0.6, ease: 'power2.out' })
    .to(g, { alpha: 0, duration: 0.6, ease: 'power1.in' }, 0);
}

/** Shake a container for a moment (it must be at its resting position). */
export function shake(target: Container, strength = 10, duration = 0.4) {
  const home = { x: target.x, y: target.y };
  const state = { t: 0 };
  gsap.to(state, {
    t: 1, duration, ease: 'none',
    onUpdate: () => {
      const s = strength * (1 - state.t); // fade out
      target.position.set(home.x + (Math.random() - 0.5) * 2 * s, home.y + (Math.random() - 0.5) * 2 * s);
    },
    onComplete: () => target.position.set(home.x, home.y),
  });
}
