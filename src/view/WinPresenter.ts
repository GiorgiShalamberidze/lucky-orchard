/**
 * Shows the wins after the reels stop.
 *
 * - Every symbol that is NOT part of the win is dimmed, so the win stands out.
 * - Winning symbols are covered by animated copies: each symbol has its own
 *   animation (cherries bounce, the bell swings, the star spins...), with a glow.
 * - Win lines draw themselves across the reels, with a sparkle running along.
 * - The amount floats up from the line ("+150").
 *
 * It shows all wins together first, then each line on its own, in a loop.
 * Animations use GSAP timelines (a timeline = a sequence of tweens).
 */
import { GlowFilter } from 'pixi-filters';
import { gsap } from 'gsap';
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { PAYLINES, ROW_COUNT } from '../game/config.ts';
import type { Position, SpinResult } from '../game/engine.ts';
import type { SymbolId } from '../game/symbols.ts';
import type { ReelView } from './ReelView.ts';
import { art } from './assets.ts';
import type { SymbolTextures } from './symbolTextures.ts';
import { COLORS, FONT, LINE_COLORS, REELS_H, REELS_W, REELS_X, REELS_Y, cellCenter } from './theme.ts';

interface Step {
  lines: number[];
  positions: Position[];
  message: string;
  amount: number;
  /** Where the "+amount" text floats up from. */
  amountAt: { x: number; y: number };
}

const STEP_MS = 1700;
const LINE_DRAW_S = 0.35;
const DIM_TINT = 0x4a4a4a;
const NICE_NAMES: Record<SymbolId, string> = {
  CHERRY: 'Cherry', LEMON: 'Lemon', ORANGE: 'Orange', GRAPES: 'Grapes',
  MELON: 'Melon', BELL: 'Bell', SEVEN: 'Seven', WILD: 'Wild', STAR: 'Scatter',
};

/** Each symbol's own win animation, as a looping GSAP timeline on its art sprite. */
function symbolAnimation(symbol: SymbolId, art: Sprite): gsap.core.Timeline {
  const tl = gsap.timeline({ repeat: -1 });
  const s = art.scale;
  switch (symbol) {
    case 'CHERRY':
    case 'GRAPES':
      // Jump, then squash on landing.
      tl.to(art, { y: art.y - 16, duration: 0.25, ease: 'power2.out' })
        .to(art, { y: art.y, duration: 0.25, ease: 'power2.in' })
        .to(s, { x: 1.15, y: 0.85, duration: 0.08 })
        .to(s, { x: 1, y: 1, duration: 0.35, ease: 'elastic.out(1, 0.4)' });
      break;
    case 'LEMON':
    case 'ORANGE':
    case 'MELON':
      // Wobble side to side while growing.
      tl.to(s, { x: 1.12, y: 1.12, duration: 0.2 })
        .to(art, { rotation: 0.22, duration: 0.12 })
        .to(art, { rotation: -0.22, duration: 0.18 })
        .to(art, { rotation: 0.12, duration: 0.14 })
        .to(art, { rotation: 0, duration: 0.12 })
        .to(s, { x: 1, y: 1, duration: 0.25 });
      break;
    case 'BELL':
      // Swing from the top, like it's ringing.
      art.anchor.set(0.5, 0.18);
      art.y -= (0.5 - 0.18) * art.height;
      tl.to(art, { rotation: 0.4, duration: 0.18, ease: 'sine.out' })
        .to(art, { rotation: -0.4, duration: 0.3, ease: 'sine.inOut' })
        .to(art, { rotation: 0.25, duration: 0.24, ease: 'sine.inOut' })
        .to(art, { rotation: 0, duration: 0.2, ease: 'sine.in' })
        .to({}, { duration: 0.2 });
      break;
    case 'SEVEN':
      // Big punch in, then settle.
      tl.to(s, { x: 1.3, y: 1.3, duration: 0.15, ease: 'power3.out' })
        .to(s, { x: 1, y: 1, duration: 0.6, ease: 'elastic.out(1, 0.35)' })
        .to({}, { duration: 0.2 });
      break;
    case 'STAR':
      tl.to(art, { rotation: Math.PI * 2, duration: 0.9, ease: 'power2.inOut' })
        .to(s, { x: 1.2, y: 1.2, duration: 0.15, yoyo: true, repeat: 1 }, '<0.3');
      break;
    case 'WILD':
      tl.to(s, { x: 1.22, y: 1.22, duration: 0.25, ease: 'back.out(3)' })
        .to(art, { rotation: 0.08, duration: 0.1, yoyo: true, repeat: 3 })
        .to(s, { x: 1, y: 1, duration: 0.3 });
      break;
  }
  return tl;
}

export class WinPresenter extends Container {
  private readonly lineLayer = new Graphics();
  private readonly sparkle = new Sprite(art('sparkle'));
  private readonly symbolLayer = new Container();
  private readonly textLayer = new Container();
  private readonly glow = new GlowFilter({ color: COLORS.gold, distance: 18, outerStrength: 2, quality: 0.2 });
  private readonly reels: ReelView[];
  private readonly textures: SymbolTextures;
  private readonly onMessage: (text: string) => void;
  private tallWilds = new Map<number, Sprite>();
  private result: SpinResult | null = null;
  private steps: Step[] = [];
  private stepIndex = 0;
  private stepTimer: gsap.core.Tween | null = null;
  private stepTweens: gsap.core.Animation[] = [];

  constructor(reels: ReelView[], textures: SymbolTextures, onMessage: (text: string) => void) {
    super();
    this.reels = reels;
    this.textures = textures;
    this.onMessage = onMessage;
    this.lineLayer.filters = [new GlowFilter({ color: 0xffffff, distance: 10, outerStrength: 1.5, quality: 0.2 })];
    this.symbolLayer.filters = [this.glow];
    this.sparkle.visible = false;
    this.sparkle.anchor.set(0.5);
    this.sparkle.scale.set(0.16);
    this.sparkle.blendMode = 'add';
    // Win symbols are clipped to the reel window, like the reels are.
    const mask = new Graphics().rect(REELS_X - 8, REELS_Y - 8, REELS_W + 16, REELS_H + 16).fill(0xffffff);
    this.symbolLayer.mask = mask;
    this.addChild(mask, this.symbolLayer, this.lineLayer, this.sparkle, this.textLayer);
    gsap.to(this.glow, { outerStrength: 4, duration: 0.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }

  /** `tallWilds`: sprites covering reels whose wild expanded (they animate instead). */
  show(result: SpinResult, tallWilds = new Map<number, Sprite>()) {
    this.clear();
    this.result = result;
    this.tallWilds = tallWilds;
    const singles: Step[] = [];
    const all: Step = { lines: [], positions: [], message: `WIN ${result.totalWin}!`, amount: result.totalWin, amountAt: cellCenter(2, 1) };

    for (const w of result.lineWins) {
      all.lines.push(w.lineIndex);
      all.positions.push(...w.positions);
      const last = w.positions[w.positions.length - 1];
      singles.push({
        lines: [w.lineIndex],
        positions: w.positions,
        message: `Line ${w.lineIndex + 1}:  ${w.count} × ${NICE_NAMES[w.symbol]}  pays ${w.win}`,
        amount: w.win,
        amountAt: cellCenter(last.reel, last.row),
      });
    }
    if (result.scatterWin) {
      all.positions.push(...result.scatterWin.positions);
      const p = result.scatterWin.positions[0];
      singles.push({
        lines: [],
        positions: result.scatterWin.positions,
        message: `${result.scatterWin.count} × Scatter anywhere  pays ${result.scatterWin.win}`,
        amount: result.scatterWin.win,
        amountAt: cellCenter(p.reel, p.row),
      });
    }
    this.steps = singles.length > 1 ? [all, ...singles] : singles;
    this.stepIndex = 0;
    this.setDimmed(true);
    this.playStep();
  }

  clear() {
    this.stepTimer?.kill();
    this.stepTimer = null;
    this.killStepTweens();
    this.steps = [];
    this.result = null;
    this.lineLayer.clear();
    this.sparkle.visible = false;
    // Stop the "+amount" float animations BEFORE destroying their texts,
    // or GSAP keeps writing to objects that no longer exist.
    for (const child of this.textLayer.children) gsap.killTweensOf([child, child.scale]);
    this.textLayer.removeChildren().forEach((c) => c.destroy());
    this.setDimmed(false);
  }

  private setDimmed(dim: boolean) {
    for (const reel of this.reels) for (let row = 0; row < ROW_COUNT; row++) reel.spriteAtRow(row).tint = dim ? DIM_TINT : 0xffffff;
  }

  private killStepTweens() {
    for (const t of this.stepTweens) t.kill();
    this.stepTweens = [];
    this.symbolLayer.removeChildren().forEach((c) => c.destroy());
    for (const tall of this.tallWilds.values()) {
      gsap.killTweensOf(tall.scale);
      tall.scale.set(1);
    }
  }

  private playStep() {
    const step = this.steps[this.stepIndex];
    if (!step || !this.result) return;
    this.killStepTweens();
    this.onMessage(step.message);

    // 1. Animated copies of the winning symbols, on top of the dimmed reels.
    const seen = new Set<string>();
    for (const { reel, row } of step.positions) {
      const key = `${reel},${row}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const tall = this.tallWilds.get(reel);
      if (tall) {
        if (!seen.has(`tall${reel}`)) {
          seen.add(`tall${reel}`);
          this.stepTweens.push(gsap.to(tall.scale, { x: 1.04, y: 1.02, duration: 0.3, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
        }
        continue;
      }
      const symbol = this.result.landed[reel][row];
      const { x, y } = cellCenter(reel, row);
      const tile = new Sprite(this.textures.tile[symbol]);
      tile.anchor.set(0.5);
      tile.position.set(x, y);
      const art = new Sprite(this.textures.art[symbol]);
      art.anchor.set(0.5);
      art.position.set(x, y);
      this.symbolLayer.addChild(tile, art);
      this.stepTweens.push(symbolAnimation(symbol, art));
    }

    // 2. Draw the line(s) from left to right, then run a sparkle along them.
    const progress = { p: 0 };
    this.stepTweens.push(
      gsap.to(progress, {
        p: 1, duration: LINE_DRAW_S, ease: 'power1.inOut',
        onUpdate: () => this.drawLines(step.lines, progress.p),
      }),
    );
    if (step.lines.length === 1) {
      const points = this.linePoints(step.lines[0]);
      const run = { p: 0 };
      this.sparkle.visible = true;
      this.stepTweens.push(
        gsap.to(run, {
          p: 1, duration: 0.9, delay: LINE_DRAW_S, repeat: -1, repeatDelay: 0.2, ease: 'none',
          onUpdate: () => {
            const pt = pointAlong(points, run.p);
            this.sparkle.position.set(pt.x, pt.y);
            this.sparkle.rotation += 0.15;
          },
        }),
      );
    } else {
      this.sparkle.visible = false;
    }

    // 3. "+amount" floats up and fades.
    this.floatAmount(step.amount, step.amountAt);

    // Next step after a pause (only if there is more than one).
    if (this.steps.length > 1) {
      this.stepTimer = gsap.delayedCall(STEP_MS / 1000, () => {
        const loopStart = this.steps[0].lines.length > 1 ? 1 : 0;
        this.stepIndex = this.stepIndex + 1 < this.steps.length ? this.stepIndex + 1 : loopStart;
        this.playStep();
      });
    }
  }

  private linePoints(lineIndex: number) {
    const centers = PAYLINES[lineIndex].map((row, reel) => cellCenter(reel, row));
    return [
      { x: REELS_X - 14, y: centers[0].y },
      ...centers,
      { x: REELS_X + REELS_W + 14, y: centers[centers.length - 1].y },
    ];
  }

  private drawLines(lines: number[], progress: number) {
    this.lineLayer.clear();
    for (const lineIndex of lines) {
      const points = this.linePoints(lineIndex);
      const end = pointAlong(points, progress);
      const visible = points.filter((_, i) => i < end.segment + 1);
      for (const [width, color, alpha] of [[12, 0x000000, 0.45], [6, LINE_COLORS[lineIndex], 1]] as const) {
        this.lineLayer.moveTo(visible[0].x, visible[0].y);
        for (const p of visible.slice(1)) this.lineLayer.lineTo(p.x, p.y);
        this.lineLayer.lineTo(end.x, end.y);
        this.lineLayer.stroke({ width, color, alpha, cap: 'round', join: 'round' });
      }
    }
  }

  private floatAmount(amount: number, at: { x: number; y: number }) {
    const text = new Text({
      text: `+${amount.toLocaleString()}`,
      style: { fontFamily: FONT, fontSize: 40, fill: COLORS.gold, stroke: { color: 0x3a1000, width: 6 } },
    });
    text.anchor.set(0.5);
    text.position.set(at.x, at.y);
    text.scale.set(0.4);
    this.textLayer.addChild(text);
    gsap.timeline({ onComplete: () => text.destroy() })
      .to(text.scale, { x: 1, y: 1, duration: 0.3, ease: 'back.out(3)' })
      .to(text, { y: at.y - 70, duration: 1.1, ease: 'power1.out' }, 0)
      .to(text, { alpha: 0, duration: 0.4 }, 0.8);
  }
}

/** A point `t` (0–1) of the way along a polyline, by length. */
function pointAlong(points: { x: number; y: number }[], t: number) {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  let remaining = lengths.reduce((a, b) => a + b, 0) * t;
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i] || i === lengths.length - 1) {
      const f = lengths[i] === 0 ? 0 : Math.min(1, remaining / lengths[i]);
      return {
        x: points[i].x + (points[i + 1].x - points[i].x) * f,
        y: points[i].y + (points[i + 1].y - points[i].y) * f,
        segment: i,
      };
    }
    remaining -= lengths[i];
  }
  return { ...points[points.length - 1], segment: points.length - 2 };
}
