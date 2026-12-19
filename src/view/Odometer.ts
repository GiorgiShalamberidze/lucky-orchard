/**
 * A rolling number display, like a car's odometer or a mechanical counter.
 *
 * Each digit is a tall strip "0 1 2 … 9 0" seen through a one-digit window.
 * To show the value V, the strip for the 10^k place scrolls to position
 * floor(V / 10^k) mod 10, and it only starts rolling to the next digit when all
 * the digits to its right are rolling over from 9 to 0, exactly like a real one.
 */
import { gsap } from 'gsap';
import { Container, Graphics, Text, type TextStyleOptions } from 'pixi.js';

interface Column {
  strip: Text;
  place: number; // 0 = ones, 1 = tens, ...
}

export class Odometer extends Container {
  private readonly style: TextStyleOptions;
  private readonly digitW: number;
  private readonly commaW: number;
  private readonly lineH: number;
  private readonly content = new Container();
  private readonly windowMask = new Graphics();
  private columns: Column[] = [];
  private shape = '';
  /** The number currently shown (can be fractional while rolling). */
  shown = 0;

  constructor(style: TextStyleOptions) {
    super();
    const fontSize = Number(style.fontSize ?? 40);
    this.lineH = Math.round(fontSize * 1.15);
    this.style = { ...style, lineHeight: this.lineH };
    this.digitW = new Text({ text: '0', style }).width;
    this.commaW = new Text({ text: ',', style }).width;
    this.addChild(this.content, this.windowMask);
    this.content.mask = this.windowMask;
    this.render();
  }

  /** Roll to `value`. With duration 0 it jumps straight there. */
  setValue(value: number, duration = 0.8) {
    gsap.killTweensOf(this);
    if (duration <= 0) {
      this.shown = value;
      this.render();
    } else {
      gsap.to(this, { shown: value, duration, ease: 'power2.out', onUpdate: () => this.render() });
    }
  }

  private render() {
    const v = Math.max(0, this.shown);
    const text = Math.floor(v + 1e-6).toLocaleString('en-US');
    if (text.replace(/\d/g, '0') !== this.shape) this.rebuild(text);
    for (const c of this.columns) {
      const unit = 10 ** c.place;
      const below = v % unit; // the part shown by the columns to the right
      const carry = c.place === 0 ? v % 1 : Math.max(0, below - (unit - 1));
      const position = (Math.floor(v / unit) % 10) + carry;
      c.strip.y = -position * this.lineH;
    }
  }

  /** Lay out digit columns and commas for a number shaped like `text`. */
  private rebuild(text: string) {
    this.shape = text.replace(/\d/g, '0');
    this.content.removeChildren().forEach((child) => child.destroy());
    this.columns = [];
    const digitCount = text.replace(/\D/g, '').length;
    let x = 0;
    let place = digitCount - 1;
    for (const ch of text) {
      if (ch === ',') {
        const comma = new Text({ text: ',', style: this.style });
        comma.x = x;
        this.content.addChild(comma);
        x += this.commaW;
      } else {
        const strip = new Text({ text: '0\n1\n2\n3\n4\n5\n6\n7\n8\n9\n0', style: this.style });
        strip.x = x;
        this.content.addChild(strip);
        this.columns.push({ strip, place: place-- });
        x += this.digitW;
      }
    }
    // Centre on (0, 0).
    this.content.x = -x / 2;
    this.content.y = -this.lineH / 2;
    this.windowMask.clear().rect(-x / 2 - 4, -this.lineH / 2, x + 8, this.lineH).fill(0xffffff);
  }
}
