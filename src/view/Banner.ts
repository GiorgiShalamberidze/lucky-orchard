/**
 * A big announcement over the reels ("10 FREE SPINS!"). It fades in, waits,
 * fades out, and its promise resolves when it's gone, so the game can `await` it.
 */
import { Container, Graphics, Text } from 'pixi.js';
import { COLORS, DESIGN_WIDTH, FONT, REELS_H, REELS_W, REELS_X, REELS_Y } from './theme.ts';

const FADE_MS = 250;

export class Banner extends Container {
  private readonly title: Text;
  private readonly subtitle: Text;
  private timeLeft = 0;
  private duration = 0;
  private resolve: (() => void) | null = null;

  constructor() {
    super();
    const bg = new Graphics()
      .roundRect(REELS_X - 16, REELS_Y - 16, REELS_W + 32, REELS_H + 32, 24)
      .fill({ color: 0x07020d, alpha: 0.8 });
    this.title = new Text({
      text: '',
      style: {
        fontFamily: FONT, fontSize: 76, fill: COLORS.gold, align: 'center',
        stroke: { color: 0x5a2a00, width: 8 },
        dropShadow: { color: 0x000000, alpha: 0.6, blur: 8, distance: 6, angle: Math.PI / 2 },
      },
    });
    this.title.anchor.set(0.5);
    this.title.position.set(DESIGN_WIDTH / 2, REELS_Y + REELS_H / 2 - 30);
    this.subtitle = new Text({ text: '', style: { fontFamily: FONT, fontSize: 30, fill: COLORS.text, align: 'center' } });
    this.subtitle.anchor.set(0.5);
    this.subtitle.position.set(DESIGN_WIDTH / 2, REELS_Y + REELS_H / 2 + 50);
    this.addChild(bg, this.title, this.subtitle);
    this.visible = false;
  }

  show(title: string, subtitle: string, ms: number): Promise<void> {
    this.title.text = title;
    this.subtitle.text = subtitle;
    this.duration = ms;
    this.timeLeft = ms;
    this.alpha = 0;
    this.visible = true;
    return new Promise((resolve) => (this.resolve = resolve));
  }

  update(deltaMs: number) {
    if (!this.visible) return;
    this.timeLeft -= deltaMs;
    const shown = this.duration - this.timeLeft;
    this.alpha = Math.min(1, shown / FADE_MS, Math.max(0, this.timeLeft) / FADE_MS);
    // A little "pop" as it appears.
    this.title.scale.set(1 + 0.15 * Math.max(0, 1 - shown / 300));
    if (this.timeLeft <= 0) {
      this.visible = false;
      this.resolve?.();
      this.resolve = null;
    }
  }
}
