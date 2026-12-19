/**
 * A clickable button made from Graphics + Text (or an icon), centred on its
 * position. Hover/press effects scale an inner layer, so the layout code can
 * still scale the button itself (e.g. a bigger SPIN button on phones).
 */
import { gsap } from 'gsap';
import { Container, Graphics, NineSliceSprite, Sprite, Text } from 'pixi.js';
import { sound } from '../audio/sound.ts';
import { art } from './assets.ts';
import { FONT } from './theme.ts';

export interface ButtonOptions {
  label: string;
  width: number;
  height: number;
  color: number;
  textColor?: number;
  fontSize?: number;
  round?: boolean;
  /** Use an artwork skin instead of a flat colour. */
  skin?: 'spin' | 'round' | 'red' | 'green' | 'dark';
  onClick: () => void;
}

export class Button extends Container {
  /** Holds the background, label and icon; this is what hover scales. */
  readonly inner = new Container();
  private readonly bg = new Container();
  private readonly text: Text;
  private readonly options: ButtonOptions;
  private enabled_ = true;

  constructor(options: ButtonOptions) {
    super();
    this.options = options;
    this.drawBackground();
    this.text = new Text({
      text: options.label,
      style: {
        fontFamily: FONT, fontSize: options.fontSize ?? 22, fill: options.textColor ?? 0xffffff,
        stroke: { color: 0x000000, width: 3, alpha: 0.5 },
        dropShadow: { color: 0x000000, alpha: 0.6, blur: 3, distance: 2, angle: Math.PI / 2 },
      },
    });
    this.text.anchor.set(0.5);
    this.inner.addChild(this.bg, this.text);
    this.addChild(this.inner);

    const to = (scale: number) => gsap.to(this.inner.scale, { x: scale, y: scale, duration: 0.12, ease: 'power2.out' });
    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.on('pointerover', () => this.enabled_ && to(1.06));
    this.on('pointerout', () => to(1));
    this.on('pointerdown', () => this.enabled_ && to(0.94));
    this.on('pointerup', () => this.enabled_ && to(1.06));
    this.on('pointertap', () => {
      if (!this.enabled_) return;
      sound.play('click');
      options.onClick();
    });
  }

  set enabled(value: boolean) {
    this.enabled_ = value;
    this.alpha = value ? 1 : 0.35;
    this.cursor = value ? 'pointer' : 'default';
    if (!value) this.inner.scale.set(1);
  }

  get enabled() {
    return this.enabled_;
  }

  set label(value: string) {
    this.text.text = value;
  }

  /** Show a drawn icon instead of (or with) the text label. */
  setIcon(icon: Container) {
    this.inner.addChild(icon);
  }

  private drawBackground() {
    const { width: w, height: h, color, round, skin } = this.options;
    if (skin === 'spin' || skin === 'round') {
      const sprite = new Sprite(art(skin === 'spin' ? 'spinButton' : 'roundButton'));
      sprite.anchor.set(0.5);
      sprite.width = w;
      sprite.height = w;
      this.bg.addChild(sprite);
      return;
    }
    if (skin) {
      // Pill / panel images stretch in the middle only ("9-slice"), so the rounded ends keep their shape.
      const texture = art(skin === 'red' ? 'redButton' : skin === 'green' ? 'greenButton' : 'panel');
      const cap = texture.height / 2;
      const scale = h / texture.height;
      const pill = new NineSliceSprite({ texture, leftWidth: cap, rightWidth: cap, topHeight: cap * 0.4, bottomHeight: cap * 0.4 });
      pill.scale.set(scale);
      pill.width = w / scale;
      pill.height = texture.height;
      pill.position.set(-w / 2, -h / 2);
      this.bg.addChild(pill);
      return;
    }
    const g = new Graphics();
    this.bg.addChild(g);
    if (round) {
      g
        .circle(0, 0, w / 2).fill(color)
        .circle(0, -h * 0.08, w / 2 - 8).fill({ color: 0xffffff, alpha: 0.12 })
        .circle(0, 0, w / 2).stroke({ width: 5, color: 0xffffff, alpha: 0.85 });
    } else {
      g
        .roundRect(-w / 2, -h / 2, w, h, 14).fill(color)
        .roundRect(-w / 2 + 4, -h / 2 + 4, w - 8, h / 2 - 4, 10).fill({ color: 0xffffff, alpha: 0.12 })
        .roundRect(-w / 2, -h / 2, w, h, 14).stroke({ width: 3, color: 0xffffff, alpha: 0.7 });
    }
  }
}
