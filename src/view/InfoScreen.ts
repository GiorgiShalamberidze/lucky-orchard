/**
 * The paytable / game rules screen. Every number on it is read from
 * config.ts, so the rules screen can never disagree with the real math.
 */
import { gsap } from 'gsap';
import { Container, Graphics, NineSliceSprite, Sprite, Text } from 'pixi.js';
import { art } from './assets.ts';
import {
  FREE_SPINS_AWARD, FREE_SPINS_MULTIPLIER, LINE_PAYTABLE, PAYLINES, REEL_COUNT, ROW_COUNT, SCATTER_PAYTABLE,
} from '../game/config.ts';
import { MAX_GAMBLE_ROUNDS } from '../game/gamble.ts';
import type { PayingSymbol } from '../game/symbols.ts';
import { Button } from './Button.ts';
import type { SymbolTextures } from './symbolTextures.ts';
import { COLORS, FONT, LINE_COLORS } from './theme.ts';

/** Measured by `npm run simulate` (20 million rounds). Update it if you change the math. */
export const MEASURED_RTP = '96.5%';

const PAGE_TITLES = ['PAYTABLE', 'WILD, SCATTER & FREE SPINS', 'PAYLINES', 'GAMBLE & GAME INFO'];
const body = (size = 20) => ({ fontFamily: FONT, fontSize: size, fill: COLORS.text, align: 'center' as const, lineHeight: size * 1.45 });

export class InfoScreen extends Container {
  private readonly dim = new Graphics().rect(-3000, -3000, 9000, 9000).fill({ color: 0x000000, alpha: 0.75 });
  private readonly panel = new NineSliceSprite({ texture: art('panel'), leftWidth: 60, rightWidth: 60, topHeight: 60, bottomHeight: 60 });
  private readonly title = new Text({ text: '', style: { fontFamily: FONT, fontSize: 30, fill: COLORS.gold, letterSpacing: 2 } });
  private readonly page = new Container();
  private readonly dots = new Graphics();
  private readonly prev: Button;
  private readonly next: Button;
  private readonly closeButton: Button;
  private readonly textures: SymbolTextures;
  private pageIndex = 0;
  private lineBet = 1;
  private w = 1280;
  private h = 720;
  private panelW = 1180;
  private panelH = 640;

  constructor(textures: SymbolTextures) {
    super();
    this.textures = textures;
    this.title.anchor.set(0.5);
    this.prev = new Button({ label: '‹', width: 56, height: 56, color: 0x6b3fa0, fontSize: 36, skin: 'round', onClick: () => this.turn(-1) });
    this.next = new Button({ label: '›', width: 56, height: 56, color: 0x6b3fa0, fontSize: 36, skin: 'round', onClick: () => this.turn(1) });
    this.closeButton = new Button({ label: '✕', width: 52, height: 52, color: 0xc0392b, fontSize: 24, skin: 'round', onClick: () => this.close() });
    this.panel.tint = 0x8f78b8;
    this.addChild(this.dim, this.panel, this.title, this.page, this.dots, this.prev, this.next, this.closeButton);
    this.dim.eventMode = 'static'; // blocks clicks to the game underneath
    this.visible = false;
  }

  get isOpen() {
    return this.visible;
  }

  layout(width: number, height: number) {
    this.w = width;
    this.h = height;
    const portrait = width < height;
    this.panelW = portrait ? width - 30 : 1180;
    this.panelH = portrait ? Math.min(height - 60, 860) : 640;
    const x = (width - this.panelW) / 2;
    const y = (height - this.panelH) / 2;
    // Glass panel artwork (9-slice), darkened so the text stays readable.
    this.panel.scale.set(0.6);
    this.panel.width = this.panelW / 0.6;
    this.panel.height = this.panelH / 0.6;
    this.panel.position.set(x, y);
    this.title.position.set(width / 2, y + 40);
    this.closeButton.position.set(x + this.panelW - 36, y + 36);
    this.prev.position.set(x + 50, y + this.panelH - 44);
    this.next.position.set(x + this.panelW - 50, y + this.panelH - 44);
    if (this.visible) this.renderPage();
  }

  open(lineBet: number) {
    this.lineBet = lineBet;
    this.pageIndex = 0;
    this.visible = true;
    this.renderPage();
    this.alpha = 0;
    gsap.to(this, { alpha: 1, duration: 0.2 });
  }

  close() {
    gsap.to(this, { alpha: 0, duration: 0.2, onComplete: () => { this.visible = false; } });
  }

  private turn(direction: number) {
    this.pageIndex = (this.pageIndex + direction + PAGE_TITLES.length) % PAGE_TITLES.length;
    this.renderPage();
    gsap.from(this.page, { x: `+=${direction * 40}`, alpha: 0, duration: 0.25, ease: 'power2.out' });
  }

  private renderPage() {
    this.page.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.page.position.set(0, 0);
    this.page.alpha = 1;
    this.title.text = PAGE_TITLES[this.pageIndex];
    this.title.scale.set(1);
    this.title.scale.set(Math.min(1, (this.panelW - 150) / this.title.width));
    const top = (this.h - this.panelH) / 2 + 80;
    const contentH = this.panelH - 160;
    [this.paytablePage, this.specialsPage, this.paylinesPage, this.infoPage][this.pageIndex].call(this, top, contentH);

    // Page dots.
    const y = (this.h + this.panelH) / 2 - 44;
    this.dots.clear();
    PAGE_TITLES.forEach((_, i) => {
      this.dots.circle(this.w / 2 + (i - 1.5) * 26, y, 7).fill(i === this.pageIndex ? COLORS.gold : 0x6b3fa0);
    });
  }

  /** Place a list of items in a grid inside the panel. */
  private grid(items: Container[], columns: number, top: number, cellW: number, cellH: number) {
    const rows = Math.ceil(items.length / columns);
    items.forEach((item, i) => {
      const col = i % columns;
      const row = Math.floor(i / columns);
      const inRow = row === rows - 1 ? items.length - row * columns : columns;
      item.position.set(this.w / 2 + (col - (inRow - 1) / 2) * cellW, top + row * cellH + cellH / 2);
      this.page.addChild(item);
    });
  }

  private paytablePage(top: number, contentH: number) {
    const symbols = Object.keys(LINE_PAYTABLE).reverse() as PayingSymbol[];
    const portrait = this.w < this.h;
    const columns = portrait ? 2 : 4;
    const rows = Math.ceil(symbols.length / columns);
    const items = symbols.map((symbol) => {
      const item = new Container();
      const icon = new Sprite(this.textures.full[symbol]);
      icon.anchor.set(0.5);
      icon.scale.set(0.62);
      icon.x = -70;
      const pays = Object.entries(LINE_PAYTABLE[symbol])
        .sort(([a], [b]) => Number(b) - Number(a))
        .map(([count, mult]) => `${count}×   ${(mult! * this.lineBet).toLocaleString()}`)
        .join('\n');
      const text = new Text({ text: pays, style: { ...body(19), align: 'left' } });
      text.anchor.set(0, 0.5);
      text.x = -15;
      item.addChild(icon, text);
      return item;
    });
    this.grid(items, columns, top, portrait ? 320 : 280, contentH / rows);
    this.note(`Pays in credits for your line bet of ${this.lineBet}. Lines pay left to right.`, top + contentH + 8);
  }

  private specialsPage(top: number, contentH: number) {
    const portrait = this.w < this.h;
    const scatter = Object.entries(SCATTER_PAYTABLE).map(([n, m]) => `${n}× pays ${m}× total bet`).join('   ');
    const award = Object.entries(FREE_SPINS_AWARD).map(([n, s]) => `${n} stars = ${s} spins`).join('   ');
    const blocks: [keyof SymbolTextures['full'], string][] = [
      ['WILD', 'WILD appears on reels 2, 3 and 4.\nIt replaces every symbol except the scatter.'],
      ['STAR', `SCATTER pays anywhere on the screen.\n${scatter}`],
      ['STAR', `FREE SPINS: ${award}.\nAll wins ×${FREE_SPINS_MULTIPLIER}. Wilds EXPAND to fill their reel.\nStars during free spins win more free spins.`],
    ];
    const rowH = contentH / blocks.length;
    blocks.forEach(([symbol, text], i) => {
      const y = top + rowH * i + rowH / 2;
      const icon = new Sprite(this.textures.full[symbol]);
      icon.anchor.set(0.5);
      icon.scale.set(portrait ? 0.55 : 0.7);
      const label = new Text({ text, style: { ...body(portrait ? 17 : 21), align: 'left', wordWrap: true, wordWrapWidth: this.panelW - 220 } });
      label.anchor.set(0, 0.5);
      const left = this.w / 2 - this.panelW / 2 + (portrait ? 70 : 140);
      icon.position.set(left, y);
      label.position.set(left + (portrait ? 60 : 80), y);
      this.page.addChild(icon, label);
    });
  }

  private paylinesPage(top: number, contentH: number) {
    const portrait = this.w < this.h;
    const columns = portrait ? 4 : 5;
    const rows = Math.ceil(PAYLINES.length / columns);
    const cell = portrait ? 22 : 20;
    const items = PAYLINES.map((line, index) => {
      const g = new Graphics();
      const w = REEL_COUNT * cell;
      const h = ROW_COUNT * cell;
      for (let r = 0; r < REEL_COUNT; r++) {
        for (let row = 0; row < ROW_COUNT; row++) {
          const on = line[r] === row;
          g.roundRect(r * cell - w / 2 + 2, row * cell - h / 2 + 2, cell - 4, cell - 4, 4)
            .fill(on ? LINE_COLORS[index] : 0x3a1d5e);
        }
      }
      const label = new Text({ text: `${index + 1}`, style: { fontFamily: FONT, fontSize: 18, fill: COLORS.gold } });
      label.anchor.set(0.5);
      label.y = -h / 2 - 16;
      const item = new Container();
      item.addChild(g, label);
      return item;
    });
    this.grid(items, columns, top, portrait ? 165 : 210, contentH / rows);
  }

  private infoPage(top: number, contentH: number) {
    const text = new Text({
      text: [
        'GAMBLE: after any win you may guess the colour',
        'of the next card. Right doubles the win, wrong loses it.',
        `You can gamble up to ${MAX_GAMBLE_ROUNDS} times in a row.`,
        '',
        `Return to player (RTP): about ${MEASURED_RTP}`,
        'measured over 20 million simulated rounds.',
        '',
        'Play credits only. This is a learning project.',
      ].join('\n'),
      style: { ...body(this.w < this.h ? 18 : 22), wordWrap: true, wordWrapWidth: this.panelW - 60 },
    });
    text.anchor.set(0.5);
    text.position.set(this.w / 2, top + contentH / 2);
    this.page.addChild(text);
  }

  private note(text: string, y: number) {
    const t = new Text({ text, style: { ...body(15), fill: COLORS.textDim, wordWrap: true, wordWrapWidth: this.panelW - 160 } });
    t.anchor.set(0.5, 0);
    t.position.set(this.w / 2, y);
    this.page.addChild(t);
  }
}
