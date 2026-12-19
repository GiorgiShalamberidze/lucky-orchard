/** Sizes, positions and colours shared by all the visual parts. */
import { REEL_COUNT, ROW_COUNT } from '../game/config.ts';

// We design for one fixed size; CSS scales the canvas to fit the window.
export const DESIGN_WIDTH = 1280;
export const DESIGN_HEIGHT = 720;

export const CELL_W = 150;
export const CELL_H = 140; // 4 rows of 140 = a long board
export const REEL_GAP = 12;

export const REELS_W = REEL_COUNT * CELL_W + (REEL_COUNT - 1) * REEL_GAP;
export const REELS_H = ROW_COUNT * CELL_H;
export const REELS_X = (DESIGN_WIDTH - REELS_W) / 2;
export const REELS_Y = 96;

export const FONT = 'Arial Black, Arial, Helvetica, sans-serif';

export const COLORS = {
  background: 0x1a0b2e,
  panel: 0x120720,
  panelBorder: 0x6b3fa0,
  gold: 0xffc93c,
  goldDark: 0xb8860b,
  text: 0xffffff,
  textDim: 0xb9a6d6,
  tile: 0x2a1446,
  tileLight: 0x3a1d5e,
};

/** One colour per payline, so the player can tell the lines apart. */
export const LINE_COLORS = [
  0xff4d4d, 0x4dd2ff, 0x7dff4d, 0xffd24d, 0xff4dff, 0xff944d, 0x4dffb8, 0xb84dff, 0xffffff, 0x4d79ff,
  0xff7aa8, 0x9dff4d, 0x4dfff2, 0xffb84d, 0xc9a0ff, 0xa8ffcf, 0xffe14d, 0x4da6ff, 0xff4da0, 0xd6ff8a,
];

/** Centre of a cell on screen (in design pixels). */
export function cellCenter(reel: number, row: number) {
  return {
    x: REELS_X + reel * (CELL_W + REEL_GAP) + CELL_W / 2,
    y: REELS_Y + row * CELL_H + CELL_H / 2,
  };
}

/**
 * Two layouts. Everything around the reels (logo, frame, reels, win lines)
 * lives in one "machine" container drawn in the coordinates above. Game.layout()
 * scales and places it inside `machineBox`; only the HUD is re-arranged.
 */
export type Orientation = 'landscape' | 'portrait';

export const LAYOUTS = {
  landscape: { width: 1280, height: 720, machineBox: { x: 0, y: 6, w: 1280, h: 562 } },
  portrait: { width: 720, height: 1150, machineBox: { x: 10, y: 140, w: 700, h: 570 } },
} as const;

/** Bounds of the reel frame, in machine coordinates. */
export const FRAME_PAD = 18;
