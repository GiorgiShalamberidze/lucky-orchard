/**
 * ARTWORK — the AI-generated images in public/art, loaded before the game starts.
 *
 * Real games load their art the same way: a list (a "manifest") of image files,
 * loaded with a progress bar, then looked up by name.
 */
import { Assets, Texture } from 'pixi.js';
import type { SymbolId } from '../game/symbols.ts';

const base = import.meta.env.BASE_URL + 'art/';

export const SYMBOL_FILES: Record<SymbolId, string> = {
  CHERRY: 'symbols/cherry.png', LEMON: 'symbols/lemon.png', ORANGE: 'symbols/orange.png',
  GRAPES: 'symbols/grapes.png', MELON: 'symbols/melon.png', BELL: 'symbols/bell.png',
  SEVEN: 'symbols/seven.png', STAR: 'symbols/star.png', WILD: 'symbols/wild.png',
};

export const ART_FILES = {
  bgDay: 'bg-day.jpg',
  bgNight: 'bg-night.jpg',
  logo: 'logo.png',
  frame: 'frame.png',
  spinButton: 'ui/button-spin.png',
  roundButton: 'ui/button-round.png',
  coin: 'ui/coin.png',
  sparkle: 'ui/sparkle.png',
  panel: 'ui/panel.png',
  redButton: 'ui/button-red.png',
  greenButton: 'ui/button-green.png',
  cardBack: 'ui/card-back.png',
  cardFace: 'ui/card-face.png',
} as const;

export type ArtName = keyof typeof ART_FILES;

/** Where the transparent opening is inside frame.png (pixels), measured by a script. */
export const FRAME_HOLE = { left: 120, top: 120, right: 1480, bottom: 1035 };

/** Load every image; `onProgress` gets 0–1. */
export async function loadArt(onProgress: (progress: number) => void) {
  const urls = [...Object.values(SYMBOL_FILES), ...Object.values(ART_FILES)].map((f) => base + f);
  await Assets.load(urls, onProgress);
}

export const art = (name: ArtName): Texture => Texture.from(base + ART_FILES[name]);
export const symbolArt = (symbol: SymbolId): Texture => Texture.from(base + SYMBOL_FILES[symbol]);
