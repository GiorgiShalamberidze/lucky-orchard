/**
 * The full-window backdrop: the orchard painting (day for the normal game,
 * moonlit night for free spins), a soft dark vignette so the reels stand out,
 * and floating sparkles. It lives outside the scaled game area so it always
 * covers the whole browser window, whatever its shape.
 */
import { gsap } from 'gsap';
import { Container, FillGradient, Graphics, Sprite } from 'pixi.js';
import { art } from './assets.ts';
import type { ThemeName } from './themes.ts';

const PARTICLE_COUNT = 40;

interface Particle {
  sprite: Sprite;
  speed: number;
  sway: number;
  phase: number;
  size: number;
}

export class Sky extends Container {
  private readonly day = new Sprite(art('bgDay'));
  private readonly night = new Sprite(art('bgNight'));
  private readonly vignette = new Graphics();
  private readonly particleLayer = new Container();
  private readonly particles: Particle[] = [];
  private w = 1;
  private h = 1;
  private time = 0;

  constructor() {
    super();
    this.night.alpha = 0;
    this.addChild(this.day, this.night, this.vignette, this.particleLayer);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const sprite = new Sprite(art('sparkle'));
      sprite.anchor.set(0.5);
      sprite.blendMode = 'add'; // light adds up, so sparkles glow instead of covering
      this.particleLayer.addChild(sprite);
      this.particles.push({ sprite, speed: 0.006 + Math.random() * 0.02, sway: 10 + Math.random() * 30, phase: Math.random() * 10, size: 0.03 + Math.random() * 0.06 });
    }
  }

  /** Called when the window changes size. */
  resize(width: number, height: number) {
    const first = this.w === 1;
    this.w = width;
    this.h = height;
    // "Cover": scale the painting so it fills the window, cropping the overflow.
    for (const bg of [this.day, this.night]) {
      const scale = Math.max(width / bg.texture.width, height / bg.texture.height);
      bg.scale.set(scale);
      bg.position.set((width - bg.texture.width * scale) / 2, (height - bg.texture.height * scale) / 2);
    }
    this.vignette.clear().rect(0, 0, width, height).fill(new FillGradient({
      type: 'radial', center: { x: 0.5, y: 0.45 }, innerRadius: 0, outerCenter: { x: 0.5, y: 0.45 }, outerRadius: 0.75,
      colorStops: [{ offset: 0, color: 'rgba(8,2,14,0.15)' }, { offset: 0.6, color: 'rgba(8,2,14,0.1)' }, { offset: 1, color: 'rgba(8,2,14,0.55)' }],
      textureSpace: 'local',
    }));
    if (first) for (const p of this.particles) p.sprite.position.set(Math.random() * width, Math.random() * height);
  }

  /** Cross-fade between the day and night paintings. */
  setTheme(theme: ThemeName) {
    gsap.to(this.night, { alpha: theme === 'freeSpins' ? 1 : 0, duration: 0.6 });
    const tint = theme === 'freeSpins' ? 0x9fe8ff : 0xffe2a0;
    for (const p of this.particles) p.sprite.tint = tint;
  }

  update(deltaMs: number) {
    this.time += deltaMs;
    for (const p of this.particles) {
      p.sprite.y -= p.speed * deltaMs;
      p.sprite.x += Math.sin(this.time / 1000 + p.phase) * p.sway * 0.002 * deltaMs;
      const twinkle = 0.5 + 0.5 * Math.sin(this.time / 350 + p.phase * 3);
      p.sprite.alpha = 0.15 + 0.5 * twinkle;
      p.sprite.scale.set(p.size * (0.7 + 0.5 * twinkle));
      p.sprite.rotation += deltaMs * 0.0005;
      if (p.sprite.y < -20) {
        p.sprite.y = this.h + 20;
        p.sprite.x = Math.random() * this.w;
      }
    }
  }
}
