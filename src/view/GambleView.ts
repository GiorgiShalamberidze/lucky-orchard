/**
 * The double-or-nothing screen: a face-down playing card, RED / BLACK buttons
 * and the last cards drawn (as mini cards).
 *
 * The SERVER draws the card (a fair 50/50 between red and black suits). The rank
 * shown (A, K, 7…) is only decoration: in this gamble only the colour matters.
 * The card back is deliberately dark blue, so it can't be mistaken for "red".
 */
import { GlowFilter } from 'pixi-filters';
import { gsap } from 'gsap';
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { colorOf, type CardColor, type Suit } from '../game/gamble.ts';
import { Button } from './Button.ts';
import { art } from './assets.ts';
import { COLORS, DESIGN_WIDTH, FONT, REELS_H, REELS_W, REELS_X, REELS_Y } from './theme.ts';

const CARD_W = 170;
const CARD_H = 238;
const RANKS = ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2'];
const RED = 0xc8102e;
const BLACK = 0x161616;
const RESULT_PAUSE_MS = 1000;

/** A card face: ivory card artwork, rank in two corners, big suit in the middle. */
function cardFace(suit: Suit, rank: string, width: number): Container {
  const face = new Container();
  const height = width * (CARD_H / CARD_W);
  const paper = new Sprite(art('cardFace'));
  paper.anchor.set(0.5);
  paper.width = width;
  paper.height = height;
  const color = colorOf(suit) === 'red' ? RED : BLACK;
  const k = width / CARD_W;
  const big = new Text({ text: suit, style: { fontFamily: 'Arial, sans-serif', fontSize: 110 * k, fill: color } });
  big.anchor.set(0.5);
  face.addChild(paper, big);
  if (rank) {
    for (const corner of [-1, 1]) {
      const index = new Text({
        text: `${rank}\n${suit}`,
        style: { fontFamily: 'Georgia, serif', fontSize: 24 * k, fontWeight: 'bold', fill: color, align: 'center', lineHeight: 24 * k },
      });
      index.anchor.set(0.5);
      index.position.set(corner * (width / 2 - 22 * k), corner * (height / 2 - 34 * k));
      index.rotation = corner === 1 ? Math.PI : 0; // the bottom corner is upside down, like a real card
      face.addChild(index);
    }
  }
  return face;
}

export class GambleView extends Container {
  private readonly card = new Container();
  private readonly shadow = new Graphics().ellipse(0, 0, CARD_W * 0.55, 16).fill({ color: 0x000000, alpha: 0.45 });
  private readonly back: Sprite;
  private face: Container | null = null;
  private readonly glow = new GlowFilter({ color: COLORS.gold, distance: 28, outerStrength: 0, quality: 0.2 });
  private readonly infoText: Text;
  private readonly historyRow = new Container();
  private readonly historyLabel: Text;
  private readonly redButton: Button;
  private readonly blackButton: Button;
  private history: Suit[] = [];
  private readonly cardY = REELS_Y + REELS_H / 2 + 20;
  private readonly idle: gsap.core.Tween;

  /** True while a card is flipping, so extra clicks are ignored. */
  busy = false;

  constructor(onGuess: (color: CardColor) => void) {
    super();
    const overlay = new Graphics()
      .roundRect(REELS_X - 8, REELS_Y - 8, REELS_W + 16, REELS_H + 16, 14)
      .fill({ color: 0x07020d, alpha: 0.9 });
    const title = new Text({ text: 'DOUBLE OR NOTHING', style: { fontFamily: FONT, fontSize: 34, fill: COLORS.gold, stroke: { color: 0x3a1000, width: 5 } } });
    title.anchor.set(0.5);
    title.position.set(DESIGN_WIDTH / 2, REELS_Y + 36);

    this.infoText = new Text({ text: '', style: { fontFamily: FONT, fontSize: 20, fill: COLORS.text, align: 'center' } });
    this.infoText.anchor.set(0.5);
    this.infoText.position.set(DESIGN_WIDTH / 2, REELS_Y + 84);

    this.back = new Sprite(art('cardBack'));
    this.back.anchor.set(0.5);
    this.back.width = CARD_W;
    this.back.height = CARD_H;
    this.card.addChild(this.back);
    this.card.filters = [this.glow];
    this.card.position.set(DESIGN_WIDTH / 2, this.cardY);
    this.shadow.position.set(DESIGN_WIDTH / 2, this.cardY + CARD_H / 2 + 6);
    // The face-down card "breathes" slightly while waiting for a guess.
    this.idle = gsap.to(this.card, { y: this.cardY - 6, duration: 1.2, yoyo: true, repeat: -1, ease: 'sine.inOut' });

    this.redButton = new Button({ label: 'RED', width: 190, height: 70, color: RED, fontSize: 28, skin: 'red', onClick: () => onGuess('red') });
    this.redButton.position.set(DESIGN_WIDTH / 2 - 250, this.cardY);
    this.blackButton = new Button({ label: 'BLACK', width: 190, height: 70, color: BLACK, fontSize: 28, skin: 'dark', onClick: () => onGuess('black') });
    this.blackButton.position.set(DESIGN_WIDTH / 2 + 250, this.cardY);

    this.historyLabel = new Text({ text: 'LAST CARDS', style: { fontFamily: FONT, fontSize: 14, fill: COLORS.textDim, letterSpacing: 2 } });
    this.historyLabel.anchor.set(0.5);
    this.historyLabel.position.set(DESIGN_WIDTH / 2, REELS_Y + REELS_H - 92);
    this.historyRow.position.set(DESIGN_WIDTH / 2, REELS_Y + REELS_H - 45);

    this.addChild(overlay, title, this.infoText, this.shadow, this.card, this.redButton, this.blackButton, this.historyLabel, this.historyRow);
    this.visible = false;
  }

  open(amount: number, roundsLeft: number) {
    this.visible = true;
    this.alpha = 0;
    gsap.to(this, { alpha: 1, duration: 0.25 });
    this.showRound(amount, roundsLeft);
  }

  close() {
    this.visible = false;
    this.busy = false;
  }

  /** Turn the card face-down again for the next guess. */
  showRound(amount: number, roundsLeft: number) {
    this.infoText.text = `Gamble ${amount.toLocaleString()}  →  win ${(amount * 2).toLocaleString()}\nGuess the colour of the card  ·  ${roundsLeft} tries left`;
    this.face?.destroy({ children: true });
    this.face = null;
    this.back.visible = true;
    this.card.scale.set(1);
    this.card.skew.set(0, 0);
    this.card.x = DESIGN_WIDTH / 2;
    this.glow.outerStrength = 0;
    this.idle.resume();
    this.setButtons(true);
  }

  /** Flip the card to reveal `suit`. Resolves after a short pause on the result. */
  reveal(suit: Suit, won: boolean): Promise<void> {
    this.busy = true;
    this.setButtons(false);
    this.idle.pause();
    const rank = RANKS[Math.floor(Math.random() * RANKS.length)];
    return new Promise((resolve) => {
      gsap.timeline({
        onComplete: () => {
          this.infoText.text = won ? 'RIGHT!  Your win is doubled.' : 'Wrong colour: the win is lost.';
          this.history = [suit, ...this.history].slice(0, 6);
          this.drawHistory();
          if (won) {
            gsap.to(this.glow, { outerStrength: 5, duration: 0.25, yoyo: true, repeat: 3 });
          } else {
            gsap.fromTo(this.card, { x: DESIGN_WIDTH / 2 - 10 }, { x: DESIGN_WIDTH / 2, duration: 0.07, repeat: 5, yoyo: true });
          }
          setTimeout(() => {
            this.busy = false;
            resolve();
          }, RESULT_PAUSE_MS);
        },
      })
        // Lift the card (its shadow shrinks), turn it edge-on…
        .to(this.card, { y: this.cardY - 30, duration: 0.18, ease: 'power2.out' })
        .to(this.shadow.scale, { x: 0.7, y: 0.7, duration: 0.18 }, 0)
        .to(this.card.scale, { x: 0, duration: 0.16, ease: 'power2.in' })
        .to(this.card.skew, { y: 0.12, duration: 0.16, ease: 'power2.in' }, '<')
        // …swap the back for the face…
        .add(() => {
          this.back.visible = false;
          this.face = cardFace(suit, rank, CARD_W);
          this.card.addChild(this.face);
        })
        // …turn it back flat and set it down.
        .to(this.card.scale, { x: 1, duration: 0.2, ease: 'back.out(2)' })
        .to(this.card.skew, { y: 0, duration: 0.2, ease: 'power2.out' }, '<')
        .to(this.card, { y: this.cardY, duration: 0.2, ease: 'power2.in' })
        .to(this.shadow.scale, { x: 1, y: 1, duration: 0.2 }, '<');
    });
  }

  private drawHistory() {
    for (const child of this.historyRow.children) gsap.killTweensOf(child.scale);
    this.historyRow.removeChildren().forEach((c) => c.destroy({ children: true }));
    const w = 44;
    this.history.forEach((suit, i) => {
      const mini = cardFace(suit, '', w);
      mini.x = (i - (this.history.length - 1) / 2) * (w + 10);
      if (i === 0) gsap.from(mini.scale, { x: 0, y: 0, duration: 0.3, ease: 'back.out(2)' });
      this.historyRow.addChild(mini);
    });
  }

  private setButtons(enabled: boolean) {
    this.redButton.enabled = enabled;
    this.blackButton.enabled = enabled;
  }
}
