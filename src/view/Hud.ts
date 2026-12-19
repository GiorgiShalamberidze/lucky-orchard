/**
 * HUD = heads-up display: credit, bet, win, message bar, free spins counter
 * and all the buttons. `layout()` arranges it for landscape or portrait.
 */
import { gsap } from 'gsap';
import { Container, FillGradient, Graphics, NineSliceSprite, Text } from 'pixi.js';
import { art } from './assets.ts';
import { PAYLINES } from '../game/config.ts';
import { JACKPOT_LEVELS, type JackpotLevel, type JackpotValues } from '../game/jackpot.ts';
import { JACKPOT_COLORS } from './JackpotBonus.ts';
import { Button } from './Button.ts';
import { Odometer } from './Odometer.ts';
import { COLORS, FONT, type Orientation } from './theme.ts';

export interface HudHandlers {
  spin: () => void;
  betDown: () => void;
  betUp: () => void;
  gamble: () => void;
  collect: () => void;
  toggleMute: () => void;
  info: () => void;
}

/** A panel with a small label on top and a value in the middle. */
class Panel extends Container {
  private readonly bg: NineSliceSprite;
  private readonly labelText: Text;
  readonly valueHolder = new Container();
  w = 0;

  constructor(label: string) {
    super();
    // Smoked-glass panel artwork; 9-slice keeps its gold corners sharp at any size.
    this.bg = new NineSliceSprite({ texture: art('panel'), leftWidth: 60, rightWidth: 60, topHeight: 60, bottomHeight: 60 });
    this.bg.tint = 0xc9a8ff; // a purple tint to match the game
    this.labelText = new Text({ text: label, style: { fontFamily: FONT, fontSize: 16, fill: COLORS.gold, letterSpacing: 2 } });
    this.labelText.anchor.set(0.5, 0);
    this.addChild(this.bg, this.labelText, this.valueHolder);
  }

  setSize(w: number, h: number) {
    this.w = w;
    const scale = 0.45; // the artwork is drawn large; shrink it so the gold edge stays thin
    this.bg.scale.set(scale);
    this.bg.width = w / scale;
    this.bg.height = h / scale;
    this.labelText.position.set(w / 2, 10);
    this.valueHolder.position.set(w / 2, h / 2 + 10);
  }
}

/** One jackpot meter: coloured name + rolling value on a glass plaque. */
class JackpotMeter extends Container {
  readonly value: Odometer;

  constructor(level: JackpotLevel) {
    super();
    const bg = new NineSliceSprite({ texture: art('panel'), leftWidth: 60, rightWidth: 60, topHeight: 60, bottomHeight: 60 });
    bg.scale.set(0.4);
    bg.width = 230 / 0.4;
    bg.height = 70 / 0.4;
    bg.tint = JACKPOT_COLORS[level];
    bg.position.set(-115, -35);
    const name = new Text({ text: level, style: { fontFamily: FONT, fontSize: 15, fill: JACKPOT_COLORS[level], letterSpacing: 3, stroke: { color: 0x000000, width: 3 } } });
    name.anchor.set(0.5);
    name.y = -18;
    this.value = new Odometer({ fontFamily: FONT, fontSize: 28, fill: 0xffffff });
    this.value.y = 10;
    this.addChild(bg, name, this.value);
  }
}

/** Two curved arrows in a circle: the classic "spin" icon. */
function spinIcon(): Graphics {
  const g = new Graphics();
  const r = 26;
  for (const start of [0, Math.PI]) {
    g.arc(0, 0, r, start + 0.35, start + Math.PI - 0.35).stroke({ width: 7, color: 0xffffff, cap: 'round' });
    const a = start + Math.PI - 0.35;
    const tipX = Math.cos(a) * r;
    const tipY = Math.sin(a) * r;
    // Arrowhead pointing along the circle (clockwise).
    const dir = a + Math.PI / 2;
    g.poly([
      tipX + Math.cos(dir) * 12, tipY + Math.sin(dir) * 12,
      tipX + Math.cos(a) * 11, tipY + Math.sin(a) * 11,
      tipX - Math.cos(a) * 11, tipY - Math.sin(a) * 11,
    ]).fill(0xffffff);
  }
  return g;
}

export class Hud extends Container {
  readonly spinButton: Button;
  readonly betDownButton: Button;
  readonly betUpButton: Button;
  readonly gambleButton: Button;
  readonly collectButton: Button;
  readonly muteButton: Button;
  readonly infoButton: Button;

  private readonly creditPanel = new Panel('CREDIT');
  private readonly betPanel = new Panel(`BET  (${PAYLINES.length} LINES)`);
  private readonly winPanel = new Panel('WIN');
  private readonly meters: Record<JackpotLevel, JackpotMeter> = {
    GRAND: new JackpotMeter('GRAND'), MAJOR: new JackpotMeter('MAJOR'), MINI: new JackpotMeter('MINI'),
  };
  private readonly credit = new Odometer({ fontFamily: FONT, fontSize: 38, fill: COLORS.text });
  private readonly win = new Odometer({ fontFamily: FONT, fontSize: 38, fill: COLORS.gold });
  private readonly betText = new Text({ text: '0', style: { fontFamily: FONT, fontSize: 38, fill: COLORS.text } });
  private readonly messageText: Text;
  private readonly freeSpinsText: Text;
  private readonly spinGlow = new Graphics();
  private readonly icon = spinIcon();
  private readonly pulse: gsap.core.Tween;
  private spinning = false;

  constructor(handlers: HudHandlers) {
    super();

    this.messageText = new Text({ text: '', style: { fontFamily: FONT, fontSize: 26, fill: COLORS.gold, align: 'center' } });
    this.messageText.anchor.set(0.5);
    this.freeSpinsText = new Text({ text: '', style: { fontFamily: FONT, fontSize: 22, fill: 0x7fe3ff } });

    this.creditPanel.valueHolder.addChild(this.credit);
    this.winPanel.valueHolder.addChild(this.win);
    this.betText.anchor.set(0.5);
    this.betPanel.valueHolder.addChild(this.betText);

    this.betDownButton = new Button({ label: '−', width: 50, height: 50, color: 0x6b3fa0, fontSize: 28, skin: 'round', onClick: handlers.betDown });
    this.betUpButton = new Button({ label: '+', width: 50, height: 50, color: 0x6b3fa0, fontSize: 28, skin: 'round', onClick: handlers.betUp });
    this.betPanel.addChild(this.betDownButton, this.betUpButton);

    this.gambleButton = new Button({ label: 'GAMBLE', width: 180, height: 54, color: 0xc0392b, skin: 'red', onClick: handlers.gamble });
    this.collectButton = new Button({ label: 'COLLECT', width: 180, height: 54, color: 0x1e8449, skin: 'green', onClick: handlers.collect });

    // SPIN: a round button with a glowing ring that "breathes" while waiting.
    this.spinButton = new Button({ label: '', width: 140, height: 140, color: 0xe67e22, skin: 'spin', onClick: handlers.spin });
    this.icon.alpha = 0.95;
    this.spinButton.setIcon(this.icon);
    // A soft warm halo (radial gradient, transparent at the edge) that "breathes".
    this.spinGlow.circle(0, 0, 95).fill(new FillGradient({
      type: 'radial', center: { x: 0.5, y: 0.5 }, innerRadius: 0, outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.5,
      colorStops: [{ offset: 0.55, color: 'rgba(255,200,90,0.55)' }, { offset: 1, color: 'rgba(255,200,90,0)' }],
      textureSpace: 'local',
    }));
    this.spinButton.addChildAt(this.spinGlow, 0);
    this.pulse = gsap.to(this.spinGlow.scale, { x: 1.12, y: 1.12, duration: 0.9, yoyo: true, repeat: -1, ease: 'sine.inOut' });

    this.muteButton = new Button({ label: '🔊', width: 56, height: 56, color: 0x6b3fa0, fontSize: 22, skin: 'round', onClick: handlers.toggleMute });
    this.infoButton = new Button({ label: 'i', width: 56, height: 56, color: 0x6b3fa0, fontSize: 28, skin: 'round', onClick: handlers.info });

    this.addChild(
      this.messageText, this.freeSpinsText,
      this.creditPanel, this.betPanel, this.winPanel,
      this.gambleButton, this.collectButton, this.spinButton, this.muteButton, this.infoButton,
      this.meters.GRAND, this.meters.MAJOR, this.meters.MINI,
    );
  }

  /** `extra`: spare height on tall phones, used to spread the portrait layout out. */
  layout(orientation: Orientation, extra = 0) {
    const place = (item: Container, x: number, y: number, scale = 1) => {
      item.position.set(x, y);
      item.scale.set(scale);
    };
    const panels = (y: number, specs: [Panel, number, number][], h = 100) => {
      for (const [panel, x, w] of specs) {
        panel.position.set(x, y);
        panel.setSize(w, h);
      }
      this.betDownButton.position.set(34, h * 0.6);
      this.betUpButton.position.set(this.betPanel.w - 34, h * 0.6);
    };

    if (orientation === 'landscape') {
      place(this.messageText, 640, 588);
      this.freeSpinsText.anchor.set(1, 0.5);
      place(this.freeSpinsText, 1256, 46);
      place(this.muteButton, 48, 46);
      place(this.infoButton, 112, 46);
      panels(612, [[this.creditPanel, 40, 260], [this.betPanel, 320, 300], [this.winPanel, 640, 260]], 92);
      place(this.gambleButton, 1000, 634, 0.88);
      place(this.collectButton, 1000, 684, 0.88);
      place(this.spinButton, 1170, 652, 0.9);
      place(this.meters.GRAND, 140, 130);
      place(this.meters.MAJOR, 140, 215);
      place(this.meters.MINI, 140, 300);
    } else {
      const mid = extra * 0.45; // message + panels move down a bit
      const low = extra * 0.65; // buttons move down more, towards the thumb
      place(this.messageText, 360, 742 + mid);
      this.freeSpinsText.anchor.set(1, 0.5);
      place(this.freeSpinsText, 704, 30);
      place(this.muteButton, 36, 30, 0.85);
      place(this.infoButton, 92, 30, 0.85);
      panels(774 + mid, [[this.creditPanel, 10, 220], [this.betPanel, 250, 220], [this.winPanel, 490, 220]]);
      place(this.gambleButton, 120, 1000 + low);
      place(this.collectButton, 600, 1000 + low);
      place(this.meters.GRAND, 125, 96, 0.92);
      place(this.meters.MAJOR, 360, 96, 0.92);
      place(this.meters.MINI, 595, 96, 0.92);
      place(this.spinButton, 360, 1000 + low, 1.35);
    }
  }

  setMessage(text: string) {
    this.messageText.text = text;
    // A small "pop" draws the eye to new messages.
    gsap.fromTo(this.messageText.scale, { x: 1.12, y: 1.12 }, { x: 1, y: 1, duration: 0.3, ease: 'back.out(2)' });
  }

  /** Show the jackpot values; they roll up as the jackpots grow. */
  setJackpots(values: JackpotValues) {
    for (const level of JACKPOT_LEVELS) this.meters[level].value.setValue(Math.floor(values[level]), 1.2);
  }

  setFreeSpinsText(text: string) {
    this.freeSpinsText.text = text;
  }

  setMuted(muted: boolean) {
    this.muteButton.label = muted ? '🔇' : '🔊';
  }

  setCredit(value: number, animate = true) {
    this.credit.setValue(value, animate ? 0.9 : 0);
  }

  setBet(totalBet: number) {
    this.betText.text = totalBet.toLocaleString();
  }

  /** Set the win display. With `animate`, the digits roll up. */
  setWin(value: number, animate = false) {
    this.win.setValue(value, animate ? Math.min(2, 0.6 + value / 400) : 0);
  }

  /** While spinning the icon turns fast and the idle glow stops. */
  setSpinning(spinning: boolean) {
    this.spinning = spinning;
    if (spinning) this.pulse.pause();
    else this.pulse.resume();
    this.spinGlow.visible = !spinning;
  }

  update(deltaMs: number) {
    this.icon.rotation += deltaMs * (this.spinning ? 0.025 : 0.0012);
  }
}
