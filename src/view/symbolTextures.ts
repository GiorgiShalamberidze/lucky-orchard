/**
 * Symbol textures, built from the AI-generated artwork in public/art/symbols.
 *
 * The source images are big (about 320 px). We "bake" each one, scaled to fit
 * a reel cell, into a texture once at start-up. Drawing a small ready-made
 * texture every frame is much cheaper than scaling a big image every frame.
 */
import { Container, FillGradient, Graphics, Rectangle, Sprite, type Renderer, type Texture } from 'pixi.js';
import { ROW_COUNT } from '../game/config.ts';
import { SYMBOLS, type SymbolId } from '../game/symbols.ts';
import { symbolArt } from './assets.ts';
import { CELL_H, CELL_W } from './theme.ts';

/** The artwork is scaled to fit inside this box, centred in its cell. */
const ART_BOX = { w: 140, h: 128 };
export const ART_PAD = 14;

/** A dark "velvet" cell: lighter in the middle, darker at the edges. */
export function drawCellBackground(g: Graphics, x: number, y: number) {
  g.roundRect(x + 3, y + 3, CELL_W - 6, CELL_H - 6, 14)
    .fill(new FillGradient({
      type: 'radial', center: { x: 0.5, y: 0.45 }, innerRadius: 0, outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.75,
      colorStops: [{ offset: 0, color: 0x3b2452 }, { offset: 1, color: 0x14081d }],
      textureSpace: 'local',
    }));
  return g;
}

/** The symbol image as a sprite, scaled to fit ART_BOX, centred on (0, 0). */
function artSprite(symbol: SymbolId, box = ART_BOX): Sprite {
  const sprite = new Sprite(symbolArt(symbol));
  sprite.anchor.set(0.5);
  sprite.scale.set(Math.min(box.w / sprite.texture.width, box.h / sprite.texture.height));
  return sprite;
}

/** Cell background plus a soft golden glow: shown behind a winning symbol. */
function drawWinTile(): Container {
  const c = new Container();
  const g = drawCellBackground(new Graphics(), 0, 0);
  g.roundRect(3, 3, CELL_W - 6, CELL_H - 6, 14).fill(new FillGradient({
    type: 'radial', center: { x: 0.5, y: 0.5 }, innerRadius: 0, outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.6,
    colorStops: [{ offset: 0, color: 'rgba(255, 214, 102, 0.55)' }, { offset: 1, color: 'rgba(255, 214, 102, 0)' }],
    textureSpace: 'local',
  }));
  c.addChild(g);
  return c;
}

/** The full-height WILD shown when a wild expands over its whole reel. */
function drawTallWild(): Container {
  const c = new Container();
  const h = CELL_H * ROW_COUNT;
  const g = new Graphics()
    .roundRect(4, 4, CELL_W - 8, h - 8, 16)
    .fill(new FillGradient({
      type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
      colorStops: [{ offset: 0, color: 0x0f5a33 }, { offset: 0.5, color: 0x1f9a58 }, { offset: 1, color: 0x0a3d22 }],
      textureSpace: 'local',
    }))
    .roundRect(4, 4, CELL_W - 8, h - 8, 16)
    .stroke({ width: 5, color: 0xf2c45a });
  // A soft light behind the badge.
  g.ellipse(CELL_W / 2, h / 2, CELL_W * 0.6, h * 0.35).fill(new FillGradient({
    type: 'radial', center: { x: 0.5, y: 0.5 }, innerRadius: 0, outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.5,
    colorStops: [{ offset: 0, color: 'rgba(255, 245, 190, 0.6)' }, { offset: 1, color: 'rgba(255, 245, 190, 0)' }],
    textureSpace: 'local',
  }));
  c.addChild(g);
  const badge = artSprite('WILD', { w: CELL_W - 14, h: 200 });
  badge.position.set(CELL_W / 2, h / 2);
  c.addChild(badge);
  return c;
}

export interface SymbolTextures {
  /** What the reels show: the artwork on a transparent cell (the reel background is drawn behind). */
  full: Record<SymbolId, Texture>;
  /** Cell background with a golden glow, for winning symbols. */
  tile: Record<SymbolId, Texture>;
  /** Only the artwork, centred, with room around it for effects. */
  art: Record<SymbolId, Texture>;
  /** WILD covering a whole reel (expanding wilds). */
  tallWild: Texture;
}

export function createSymbolTextures(renderer: Renderer): SymbolTextures {
  const bake = (target: Container, frame: Rectangle) => {
    const texture = renderer.generateTexture({ target, frame, resolution: 2, antialias: true });
    target.destroy({ children: true });
    return texture;
  };
  const cell = () => new Rectangle(0, 0, CELL_W, CELL_H);
  const result = { full: {}, tile: {}, art: {} } as SymbolTextures;
  const winTile = bake(drawWinTile(), cell());

  for (const symbol of SYMBOLS) {
    const full = new Container();
    const sprite = artSprite(symbol);
    sprite.position.set(CELL_W / 2, CELL_H / 2);
    full.addChild(sprite);
    result.full[symbol] = bake(full, cell());
    result.tile[symbol] = winTile;
    const art = new Container();
    art.addChild(artSprite(symbol));
    result.art[symbol] = bake(art, new Rectangle(-CELL_W / 2 - ART_PAD, -CELL_H / 2 - ART_PAD, CELL_W + ART_PAD * 2, CELL_H + ART_PAD * 2));
  }
  result.tallWild = bake(drawTallWild(), new Rectangle(0, 0, CELL_W, CELL_H * ROW_COUNT));
  return result;
}
