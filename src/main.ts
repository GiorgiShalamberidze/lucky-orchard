/** Entry point: create the PixiJS app and start the game. */
import { Application, Graphics, Text } from 'pixi.js';
import { sound } from './audio/sound.ts';
import { Game } from './Game.ts';
import { loadArt } from './view/assets.ts';
import { COLORS } from './view/theme.ts';

const app = new Application();
await app.init({
  resizeTo: window, // the canvas always fills the window; Game.layout() fits the game inside
  background: COLORS.background,
  antialias: true,
  resolution: Math.min(window.devicePixelRatio, 2),
  autoDensity: true,
});
document.body.appendChild(app.canvas);

// Handy for learning: inspect the app from the browser console via `window.app`.
(window as unknown as { app: Application }).app = app;

// Loading screen: a simple progress bar while the artwork downloads.
const bar = new Graphics();
const label = new Text({ text: 'LOADING', style: { fontFamily: 'Arial Black, Arial, sans-serif', fontSize: 18, fill: 0xffd34d, letterSpacing: 4 } });
label.anchor.set(0.5);
app.stage.addChild(bar, label);
const drawBar = (p: number) => {
  const w = Math.min(420, app.screen.width * 0.7);
  const x = (app.screen.width - w) / 2;
  const y = app.screen.height / 2;
  bar.clear().roundRect(x, y, w, 14, 7).fill(0x2a1046).roundRect(x, y, Math.max(14, w * p), 14, 7).fill(0xffc93c);
  label.position.set(app.screen.width / 2, y - 24);
};
drawBar(0);
await loadArt(drawBar);
bar.destroy();
label.destroy();

// Browsers only allow audio after the player interacts with the page.
const unlockAudio = () => sound.unlock();
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);

new Game(app);
