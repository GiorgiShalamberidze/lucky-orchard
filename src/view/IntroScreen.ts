/**
 * The start screen: the logo's letters drop in one by one and bounce, fruit
 * symbols orbit around it, and "TAP TO PLAY" pulses. Tapping also unlocks
 * the browser's audio, which needs a click before any sound can play.
 */
import { gsap } from 'gsap';
import { Container, FillGradient, Graphics, Sprite, Text } from 'pixi.js';
import { art } from './assets.ts';
import type { SymbolId } from '../game/symbols.ts';
import type { SymbolTextures } from './symbolTextures.ts';
import { FONT } from './theme.ts';

const ORBIT: SymbolId[] = ['CHERRY', 'SEVEN', 'LEMON', 'BELL', 'GRAPES', 'STAR', 'ORANGE', 'WILD', 'MELON'];

export class IntroScreen extends Container {
  private readonly dim = new Graphics().rect(-3000, -3000, 9000, 9000).fill({ color: 0x07020d, alpha: 0.55 });
  private readonly logo = new Container();
  private readonly fruits: Sprite[] = [];
  private readonly tap: Text;
  private readonly orbit = { angle: 0, rx: 420, ry: 200 };
  private readonly shine = new Graphics();
  private resolve: (() => void) | null = null;
  private ready = false;

  constructor(textures: SymbolTextures) {
    super();
    // The logo artwork, plus a bright band that sweeps across it (masked to the logo's shape).
    const logoSprite = new Sprite(art('logo'));
    logoSprite.anchor.set(0.5);
    logoSprite.scale.set(720 / logoSprite.texture.width);
    const shineMask = new Sprite(art('logo'));
    shineMask.anchor.set(0.5);
    shineMask.scale.copyFrom(logoSprite.scale);
    this.shine.rect(-60, -200, 120, 400).fill(new FillGradient({
      type: 'linear', start: { x: 0, y: 0 }, end: { x: 1, y: 0 },
      colorStops: [{ offset: 0, color: 'rgba(255,255,255,0)' }, { offset: 0.5, color: 'rgba(255,255,240,0.75)' }, { offset: 1, color: 'rgba(255,255,255,0)' }],
      textureSpace: 'local',
    }));
    this.shine.rotation = 0.35;
    this.shine.blendMode = 'add';
    this.shine.mask = shineMask;
    this.logo.addChild(logoSprite, shineMask, this.shine);

    for (const symbol of ORBIT) {
      const s = new Sprite(textures.art[symbol]);
      s.anchor.set(0.5);
      s.scale.set(0.7);
      this.fruits.push(s);
    }

    this.tap = new Text({ text: 'TAP TO PLAY', style: { fontFamily: FONT, fontSize: 34, fill: 0xffffff, letterSpacing: 4 } });
    this.tap.anchor.set(0.5);
    this.tap.alpha = 0;

    this.addChild(this.dim, ...this.fruits, this.logo, this.tap);
    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.on('pointertap', () => this.close());
  }

  layout(width: number, height: number) {
    this.logo.position.set(width / 2, height / 2 - 30);
    this.logo.scale.set(Math.min(1, (width - 40) / 700));
    this.tap.position.set(width / 2, height / 2 + 120 * this.logo.scale.y + 40);
    this.orbit.rx = Math.min(420, width / 2 - 70);
    this.orbit.ry = Math.min(220, height / 2 - 80);
    this.positionFruits(width / 2, height / 2 - 30);
    this.center = { x: width / 2, y: height / 2 - 30 };
  }

  private center = { x: 640, y: 330 };

  play(): Promise<void> {
    // The logo drops in and bounces, then a shine sweeps across it every few seconds.
    gsap.from(this.logo, { y: '-=420', alpha: 0, duration: 1.0, ease: 'bounce.out' });
    gsap.fromTo(this.shine, { x: -420 }, { x: 420, duration: 1.1, delay: 1.2, repeat: -1, repeatDelay: 1.8, ease: 'power2.inOut' });
    gsap.from(this.fruits, { alpha: 0, duration: 0.8, delay: 0.6, stagger: 0.08 });
    gsap.to(this.orbit, { angle: Math.PI * 2, duration: 16, repeat: -1, ease: 'none', onUpdate: () => this.positionFruits(this.center.x, this.center.y) });
    gsap.to(this.tap, { alpha: 1, duration: 0.4, delay: 1.4, onComplete: () => { this.ready = true; } });
    gsap.to(this.tap.scale, { x: 1.1, y: 1.1, duration: 0.7, delay: 1.4, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    return new Promise((resolve) => (this.resolve = resolve));
  }

  get isOpen() {
    return this.resolve !== null;
  }

  close() {
    if (!this.resolve || !this.ready) return;
    const resolve = this.resolve;
    this.resolve = null;
    gsap.to(this.logo.scale, { x: this.logo.scale.x * 1.4, y: this.logo.scale.y * 1.4, duration: 0.4, ease: 'power2.in' });
    gsap.to(this, {
      alpha: 0, duration: 0.4,
      onComplete: () => {
        // Stop every animation on our children before destroying them.
        gsap.killTweensOf([this.orbit, this.tap, this.tap.scale, this.logo, this.logo.scale, this.shine, ...this.fruits]);
        this.destroy({ children: true });
        resolve();
      },
    });
  }

  private positionFruits(cx: number, cy: number) {
    this.fruits.forEach((s, i) => {
      const a = this.orbit.angle + (i / this.fruits.length) * Math.PI * 2;
      s.position.set(cx + Math.cos(a) * this.orbit.rx, cy + Math.sin(a) * this.orbit.ry);
      // Fruits "behind" the logo (top half of the ellipse) are smaller: fake depth.
      s.scale.set(0.55 + 0.2 * Math.sin(a));
    });
  }
}
