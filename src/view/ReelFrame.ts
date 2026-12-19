/**
 * Everything that makes the reel window look like a real machine:
 *  - `back`:  dark velvet cells behind the symbols
 *  - `shade`: darkness at the top and bottom of the window, so the reels look
 *             like curved drums (an old trick: real reels are cylinders)
 *  - `front`: the gold frame artwork, drawn over the edges of the reels
 * The frame's bulbs "flash" on wins by brightening the frame image.
 */
import { ColorMatrixFilter, Container, FillGradient, Graphics, Sprite } from 'pixi.js';
import { REEL_COUNT, ROW_COUNT } from '../game/config.ts';
import { FRAME_HOLE, art } from './assets.ts';
import { drawCellBackground } from './symbolTextures.ts';
import { CELL_H, CELL_W, REEL_GAP, REELS_H, REELS_W, REELS_X, REELS_Y } from './theme.ts';
import type { ThemeName } from './themes.ts';

const MARGIN = 8; // the frame opening is this much bigger than the reels on each side

export class ReelFrame {
  readonly back = new Graphics();
  readonly shade = new Graphics();
  readonly front = new Container();
  private readonly frame: Sprite;
  private readonly light = new ColorMatrixFilter();
  private flashMs = 0;
  /** The frame's outer rectangle (machine coordinates), used for layout. */
  readonly outer: { x: number; y: number; w: number; h: number };
  private time = 0;

  constructor() {
    // Velvet background: one cell per symbol, plus a dark strip between reels.
    this.back.roundRect(REELS_X - MARGIN, REELS_Y - MARGIN, REELS_W + MARGIN * 2, REELS_H + MARGIN * 2, 10).fill(0x0b0410);
    for (let r = 0; r < REEL_COUNT; r++) {
      for (let row = 0; row < ROW_COUNT; row++) {
        drawCellBackground(this.back, REELS_X + r * (CELL_W + REEL_GAP), REELS_Y + row * CELL_H);
      }
    }

    // Drum shading: dark at the top and bottom edges, clear in the middle.
    const fade = (from: string, to: string) =>
      new FillGradient({
        type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
        colorStops: [{ offset: 0, color: from }, { offset: 1, color: to }],
        textureSpace: 'local',
      });
    const band = REELS_H * 0.22;
    this.shade
      .rect(REELS_X - MARGIN, REELS_Y - MARGIN, REELS_W + MARGIN * 2, band).fill(fade('rgba(0,0,0,0.7)', 'rgba(0,0,0,0)'))
      .rect(REELS_X - MARGIN, REELS_Y + REELS_H + MARGIN - band, REELS_W + MARGIN * 2, band).fill(fade('rgba(0,0,0,0)', 'rgba(0,0,0,0.7)'));

    // The gold frame image, scaled so its opening fits the reels exactly.
    this.frame = new Sprite(art('frame'));
    // Width and height are fitted separately; the tiny difference (a few %) is invisible.
    const sx = (REELS_W + MARGIN * 2) / (FRAME_HOLE.right - FRAME_HOLE.left);
    const sy = (REELS_H + MARGIN * 2) / (FRAME_HOLE.bottom - FRAME_HOLE.top);
    this.frame.scale.set(sx, sy);
    this.frame.position.set(REELS_X - MARGIN - FRAME_HOLE.left * sx, REELS_Y - MARGIN - FRAME_HOLE.top * sy);
    this.frame.filters = [this.light];
    this.outer = { x: this.frame.x, y: this.frame.y, w: this.frame.width, h: this.frame.height };
    this.front.addChild(this.frame);
  }

  setTheme(theme: ThemeName) {
    // A cool tint turns the warm gold into moonlit silver-blue for free spins.
    this.frame.tint = theme === 'freeSpins' ? 0xa9d8ff : 0xffffff;
  }

  /** Make the bulbs flash (the whole frame brightens and dims quickly). */
  flash(ms: number) {
    this.flashMs = Math.max(this.flashMs, ms);
  }

  update(deltaMs: number) {
    this.time += deltaMs;
    this.flashMs = Math.max(0, this.flashMs - deltaMs);
    // Normally a slow, gentle "breathing" glow; on wins a fast flicker.
    const brightness = this.flashMs > 0
      ? (Math.floor(this.time / 90) % 2 === 0 ? 1.45 : 1.0)
      : 1.04 + 0.06 * Math.sin(this.time / 600);
    this.light.brightness(brightness, false);
  }
}
