/**
 * The JACKPOT BONUS: 12 gold coins. The player picks coins; each one flips to
 * show MINI, MAJOR or GRAND. The first jackpot to show up 3 times is won.
 *
 * The server already decided which jackpot it is, and sent the order in which
 * picks reveal the symbols (`picks`). Whatever coin the player clicks, it shows
 * the next symbol in that order. The choice feels free, the outcome is fixed:
 * this is how most real "pick" bonuses work.
 */
import { gsap } from 'gsap';
import { BlurFilter, Container, FillGradient, Graphics, Sprite, Text } from 'pixi.js';
import { sound } from '../audio/sound.ts';
import { JACKPOT_LEVELS, PICK_COUNT, type JackpotLevel, type JackpotValues } from '../game/jackpot.ts';
import type { JackpotWin } from '../game/round.ts';
import { art } from './assets.ts';
import { FONT } from './theme.ts';

export const JACKPOT_COLORS: Record<JackpotLevel, number> = { MINI: 0x5fe08a, MAJOR: 0xc77dff, GRAND: 0xff6b5a };

interface Coin {
  root: Container;
  face: Sprite;
  badge: Container;
  revealed: boolean;
}

export class JackpotBonus extends Container {
  private readonly dim = new Graphics().rect(-3000, -3000, 9000, 9000).fill({ color: 0x05010a, alpha: 0.85 });
  private readonly rays = new Graphics();
  private readonly title: Text;
  private readonly subtitle: Text;
  private readonly values = new Container();
  private readonly grid = new Container();
  private readonly result: Text;
  private coins: Coin[] = [];
  private picks: JackpotLevel[] = [];
  private pickIndex = 0;
  private counts: Record<JackpotLevel, number> = { MINI: 0, MAJOR: 0, GRAND: 0 };
  private win: JackpotWin | null = null;
  private resolve: (() => void) | null = null;
  private busy = false;
  private w = 1280;
  private h = 720;

  constructor() {
    super();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      this.rays.moveTo(0, 0)
        .lineTo(Math.cos(a - 0.08) * 900, Math.sin(a - 0.08) * 900)
        .lineTo(Math.cos(a + 0.08) * 900, Math.sin(a + 0.08) * 900)
        .closePath().fill({ color: 0xffe7a8, alpha: 0.1 });
    }
    this.rays.filters = [new BlurFilter({ strength: 12, quality: 3 })];
    gsap.to(this.rays, { rotation: Math.PI * 2, duration: 50, repeat: -1, ease: 'none' });

    const gold = new FillGradient({
      type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
      colorStops: [{ offset: 0, color: 0xffffff }, { offset: 0.5, color: 0xffe27a }, { offset: 1, color: 0xe08a00 }],
      textureSpace: 'local',
    });
    this.title = new Text({ text: 'JACKPOT BONUS', style: { fontFamily: FONT, fontSize: 56, fill: gold, stroke: { color: 0x3a1000, width: 8 }, letterSpacing: 3 } });
    this.title.anchor.set(0.5);
    this.subtitle = new Text({ text: 'Pick coins: match 3 to win that jackpot!', style: { fontFamily: FONT, fontSize: 22, fill: 0xffffff } });
    this.subtitle.anchor.set(0.5);
    this.result = new Text({ text: '', style: { fontFamily: FONT, fontSize: 64, fill: gold, align: 'center', stroke: { color: 0x3a1000, width: 8 } } });
    this.result.anchor.set(0.5);
    this.result.visible = false;
    this.addChild(this.dim, this.rays, this.title, this.subtitle, this.values, this.grid, this.result);
    this.eventMode = 'static';
    this.on('pointertap', () => this.finishIfDone());
    this.visible = false;
  }

  get isOpen() {
    return this.visible;
  }

  layout(width: number, height: number) {
    this.w = width;
    this.h = height;
    const portrait = width < height;
    this.rays.position.set(width / 2, height / 2);
    this.title.position.set(width / 2, portrait ? height * 0.12 : 60);
    this.title.scale.set(Math.min(1, (width - 40) / 560));
    this.subtitle.position.set(width / 2, this.title.y + 48);
    this.values.position.set(width / 2, this.subtitle.y + 50);
    this.result.position.set(width / 2, height / 2);
    this.placeCoins();
  }

  /** Show the bonus; resolves after the player has found the jackpot and tapped. */
  play(win: JackpotWin, values: JackpotValues): Promise<void> {
    this.win = win;
    this.picks = win.picks;
    this.pickIndex = 0;
    this.counts = { MINI: 0, MAJOR: 0, GRAND: 0 };
    this.result.visible = false;
    this.busy = false;
    this.buildValues(values);
    this.buildCoins();
    this.visible = true;
    this.alpha = 0;
    gsap.to(this, { alpha: 1, duration: 0.3 });
    gsap.from(this.coins.map((c) => c.root.scale), { x: 0, y: 0, duration: 0.5, ease: 'back.out(2)', stagger: 0.04 });
    sound.play('freeSpins');
    return new Promise((resolve) => (this.resolve = resolve));
  }

  /** Space bar / helper: pick a random coin that is still hidden. */
  pickRandom() {
    const hidden = this.coins.filter((c) => !c.revealed);
    if (hidden.length > 0 && !this.result.visible) this.pick(hidden[Math.floor(Math.random() * hidden.length)]);
    else this.finishIfDone();
  }

  private buildValues(values: JackpotValues) {
    this.values.removeChildren().forEach((c) => c.destroy());
    JACKPOT_LEVELS.slice().reverse().forEach((level, i) => {
      const t = new Text({
        text: `${level}  ${Math.floor(values[level]).toLocaleString()}`,
        style: { fontFamily: FONT, fontSize: 20, fill: JACKPOT_COLORS[level], stroke: { color: 0x000000, width: 4 } },
      });
      t.anchor.set(0.5);
      t.x = (i - 1) * 230;
      this.values.addChild(t);
    });
    const portrait = this.w < this.h;
    this.values.scale.set(portrait ? 0.8 : 1);
  }

  private buildCoins() {
    for (const c of this.coins) gsap.killTweensOf([c.root, c.root.scale, c.face.scale]);
    this.grid.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.coins = [];
    for (let i = 0; i < PICK_COUNT; i++) {
      const root = new Container();
      const face = new Sprite(art('coin'));
      face.anchor.set(0.5);
      face.scale.set(110 / face.texture.width);
      const badge = new Container();
      badge.visible = false;
      root.addChild(face, badge);
      root.eventMode = 'static';
      root.cursor = 'pointer';
      const coin: Coin = { root, face, badge, revealed: false };
      root.on('pointertap', (e) => {
        e.stopPropagation();
        this.pick(coin);
      });
      root.on('pointerover', () => !coin.revealed && gsap.to(root.scale, { x: 1.08, y: 1.08, duration: 0.15 }));
      root.on('pointerout', () => gsap.to(root.scale, { x: 1, y: 1, duration: 0.15 }));
      // Hidden coins bob gently, inviting a click.
      gsap.to(face, { y: -5, duration: 0.8 + Math.random() * 0.4, yoyo: true, repeat: -1, ease: 'sine.inOut', delay: Math.random() });
      this.grid.addChild(root);
      this.coins.push(coin);
    }
    this.placeCoins();
  }

  private placeCoins() {
    const portrait = this.w < this.h;
    const cols = portrait ? 3 : 4;
    const gap = portrait ? 150 : 140;
    const rows = Math.ceil(this.coins.length / cols);
    const top = portrait ? this.h * 0.36 : 290;
    this.coins.forEach((c, i) => {
      c.root.position.set(this.w / 2 + ((i % cols) - (cols - 1) / 2) * gap, top + Math.floor(i / cols) * (gap - 10) - (rows > 3 ? 0 : 0));
    });
  }

  private pick(coin: Coin) {
    if (coin.revealed || this.busy || this.result.visible || this.pickIndex >= this.picks.length) return;
    coin.revealed = true;
    coin.root.cursor = 'default';
    const level = this.picks[this.pickIndex++];
    this.counts[level]++;
    const count = this.counts[level];
    this.busy = true;
    sound.play('cardFlip');

    // Flip: squash to zero width, swap coin face for the jackpot badge, grow back.
    gsap.killTweensOf(coin.face);
    gsap.timeline()
      .to(coin.root.scale, { x: 0, duration: 0.15, ease: 'power2.in' })
      .add(() => {
        coin.face.tint = 0x777777;
        coin.face.y = 0;
        this.drawBadge(coin.badge, level);
        coin.badge.visible = true;
      })
      .to(coin.root.scale, { x: 1, duration: 0.2, ease: 'back.out(2)' })
      .add(() => {
        sound.play('scatter', count);
        this.busy = false;
        if (count === 3) this.won(level);
      });
  }

  private drawBadge(badge: Container, level: JackpotLevel) {
    const color = JACKPOT_COLORS[level];
    const g = new Graphics()
      .circle(0, 0, 50).fill({ color, alpha: 0.9 })
      .circle(0, 0, 50).stroke({ width: 5, color: 0xffe27a })
      .circle(-14, -18, 14).fill({ color: 0xffffff, alpha: 0.25 });
    const t = new Text({ text: level, style: { fontFamily: FONT, fontSize: level === 'MAJOR' ? 19 : 21, fill: 0xffffff, stroke: { color: 0x000000, width: 4 } } });
    t.anchor.set(0.5);
    badge.addChild(g, t);
  }

  private won(level: JackpotLevel) {
    // Light up the three matching coins, dim the rest.
    for (const c of this.coins) {
      const match = c.revealed && (c.badge.children[1] as Text | undefined)?.text === level;
      gsap.to(c.root, { alpha: match ? 1 : 0.3, duration: 0.3 });
      if (match) gsap.to(c.root.scale, { x: 1.2, y: 1.2, duration: 0.3, yoyo: true, repeat: 3 });
    }
    sound.play('winBig');
    const amount = this.win?.amount ?? 0;
    gsap.delayedCall(1.0, () => {
      this.result.text = `${level} JACKPOT\n${amount.toLocaleString()}`;
      this.result.style.fill = JACKPOT_COLORS[level];
      this.result.visible = true;
      gsap.fromTo(this.result.scale, { x: 0.3, y: 0.3 }, { x: 1, y: 1, duration: 0.6, ease: 'back.out(2.5)' });
      sound.play('collect');
      gsap.delayedCall(3.5, () => this.finishIfDone());
    });
  }

  private finishIfDone() {
    if (!this.result.visible || !this.resolve) return;
    const resolve = this.resolve;
    this.resolve = null;
    gsap.to(this, {
      alpha: 0, duration: 0.3,
      onComplete: () => {
        this.visible = false;
        resolve();
      },
    });
  }
}
