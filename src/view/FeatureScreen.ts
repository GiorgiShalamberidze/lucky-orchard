/**
 * A full-screen announcement that waits for the player: the free spins intro
 * ("10 FREE SPINS · START") and outro ("YOU WON 340 · CONTINUE").
 * `show()` resolves when the player presses the button (or space).
 */
import { gsap } from 'gsap';
import { BlurFilter, Container, FillGradient, Graphics, NineSliceSprite, Text } from 'pixi.js';
import { art } from './assets.ts';
import { Button } from './Button.ts';
import { COLORS, FONT } from './theme.ts';

export interface FeatureScreenOptions {
  title: string;
  lines: string[];
  button: string;
  accent: number;
}

export class FeatureScreen extends Container {
  private readonly dim = new Graphics().rect(-3000, -3000, 9000, 9000).fill({ color: 0x000000, alpha: 0.7 });
  private readonly rays = new Graphics();
  private readonly panel = new Container();
  private readonly panelBg = new NineSliceSprite({ texture: art('panel'), leftWidth: 60, rightWidth: 60, topHeight: 60, bottomHeight: 60 });
  private readonly title: Text;
  private readonly body: Text;
  private readonly button: Button;
  private resolve: (() => void) | null = null;

  constructor() {
    super();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      this.rays.moveTo(0, 0)
        .lineTo(Math.cos(a - 0.08) * 900, Math.sin(a - 0.08) * 900)
        .lineTo(Math.cos(a + 0.08) * 900, Math.sin(a + 0.08) * 900)
        .closePath().fill({ color: 0xffe7a8, alpha: 0.12 });
    }
    this.rays.filters = [new BlurFilter({ strength: 12, quality: 3 })];
    gsap.to(this.rays, { rotation: Math.PI * 2, duration: 40, repeat: -1, ease: 'none' });

    this.title = new Text({
      text: '',
      style: {
        fontFamily: FONT, fontSize: 64, align: 'center', letterSpacing: 2,
        fill: new FillGradient({
          type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
          colorStops: [{ offset: 0, color: 0xffffff }, { offset: 0.5, color: 0xffe27a }, { offset: 1, color: 0xe08a00 }],
          textureSpace: 'local',
        }),
        stroke: { color: 0x3a1000, width: 8 },
      },
    });
    this.title.anchor.set(0.5);
    this.title.y = -90;
    this.body = new Text({ text: '', style: { fontFamily: FONT, fontSize: 26, fill: COLORS.text, align: 'center', lineHeight: 40 } });
    this.body.anchor.set(0.5);
    this.body.y = 5;
    this.button = new Button({ label: '', width: 250, height: 72, color: 0x1e8449, fontSize: 30, skin: 'green', onClick: () => this.close() });
    this.button.y = 115;
    this.panel.addChild(this.panelBg, this.title, this.body, this.button);
    this.addChild(this.dim, this.rays, this.panel);
    this.visible = false;
  }

  get isOpen() {
    return this.visible && this.resolve !== null;
  }

  layout(width: number, height: number) {
    this.rays.position.set(width / 2, height / 2);
    this.panel.position.set(width / 2, height / 2);
    this.panel.scale.set(Math.min(1, (width - 40) / 640));
  }

  show(options: FeatureScreenOptions): Promise<void> {
    this.title.text = options.title;
    // Long titles shrink to fit inside the panel.
    this.title.scale.set(1);
    this.title.scale.set(Math.min(1, 570 / this.title.width));
    this.body.text = options.lines.join('\n');
    this.button.label = options.button;
    // Glass panel artwork, tinted with the screen's accent colour.
    this.panelBg.scale.set(0.6);
    this.panelBg.width = 620 / 0.6;
    this.panelBg.height = 360 / 0.6;
    this.panelBg.position.set(-310, -180);
    this.panelBg.tint = options.accent === 0x4dd2ff ? 0x9fd8ff : 0xd9b8ff;
    this.visible = true;
    this.alpha = 0;
    gsap.to(this, { alpha: 1, duration: 0.25 });
    gsap.fromTo(this.panel.scale, { x: this.panel.scale.x * 0.5, y: this.panel.scale.y * 0.5 },
      { x: this.panel.scale.x, y: this.panel.scale.y, duration: 0.5, ease: 'back.out(2)' });
    gsap.fromTo(this.button.inner.scale, { x: 1, y: 1 }, { x: 1.08, y: 1.08, duration: 0.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    return new Promise((resolve) => (this.resolve = resolve));
  }

  /** Press the button (also called by the space key). */
  close() {
    if (!this.resolve) return;
    const resolve = this.resolve;
    this.resolve = null;
    gsap.killTweensOf(this.button.inner.scale);
    gsap.to(this, { alpha: 0, duration: 0.25, onComplete: () => { this.visible = false; resolve(); } });
  }
}
