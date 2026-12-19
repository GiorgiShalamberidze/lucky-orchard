/** Colour themes: the normal game and the free spins bonus. */
export type ThemeName = 'normal' | 'freeSpins';

export interface Theme {
  skyTop: number;
  skyBottom: number;
  rays: number;
  particles: number[];
  frame: [number, number, number];
  bulbOn: number;
  bulbOff: number;
}

export const THEMES: Record<ThemeName, Theme> = {
  normal: {
    skyTop: 0x3a1366, skyBottom: 0x0b0414, rays: 0xffc93c,
    particles: [0xffd36b, 0xff8ad8, 0xffffff],
    frame: [0xfff0a8, 0xffc93c, 0x8a5a00], bulbOn: 0xfff3b0, bulbOff: 0x6b4a10,
  },
  freeSpins: {
    skyTop: 0x0d4a8a, skyBottom: 0x020a18, rays: 0x7fe3ff,
    particles: [0x7fe3ff, 0xb6f3ff, 0xffffff],
    frame: [0xd8f7ff, 0x4dd2ff, 0x0a4a7a], bulbOn: 0xe6fbff, bulbOff: 0x0d3a5a,
  },
};
