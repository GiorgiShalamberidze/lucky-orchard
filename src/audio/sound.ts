import { Music, type TrackName } from './music.ts';

/**
 * SOUND — every effect is synthesized live with the Web Audio API.
 *
 * Real games play recorded audio files (often with Howler.js and an "audio
 * sprite": one file holding all sounds). We build ours from oscillators (beeps)
 * and filtered noise (whooshes, clicks), so there are no files to download.
 *
 * Browsers block sound until the player clicks or presses a key, so main.ts
 * calls `sound.unlock()` on the first interaction.
 */

type Recipe = (ctx: BaseAudioContext, out: AudioNode, t: number, level: number) => void;

/** Frequency of a note, counted in semitones from A4 (440 Hz). C5 = 3, E5 = 7, G5 = 10. */
const note = (semitones: number) => 440 * 2 ** (semitones / 12);

interface ToneOptions {
  freq: number;
  to?: number; // slide to this frequency
  type?: OscillatorType;
  dur: number;
  vol?: number;
  attack?: number;
}

/** A single beep with a quick fade-in and a smooth fade-out (an "envelope"). */
function tone(ctx: BaseAudioContext, out: AudioNode, t: number, o: ToneOptions) {
  const osc = ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.freq, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(o.vol ?? 0.3, t + (o.attack ?? 0.005));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + o.dur + 0.05);
}

interface NoiseOptions {
  dur: number;
  vol?: number;
  freq: number; // filter frequency
  to?: number; // sweep the filter to this frequency
  filter?: BiquadFilterType;
}

/** White noise through a filter: whooshes, ticks, thumps. */
function noise(ctx: BaseAudioContext, out: AudioNode, t: number, o: NoiseOptions) {
  const length = Math.ceil(ctx.sampleRate * o.dur);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = o.filter ?? 'bandpass';
  filter.frequency.setValueAtTime(o.freq, t);
  if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(o.vol ?? 0.2, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(filter).connect(gain).connect(out);
  src.start(t);
}

/** Play notes one after another (an arpeggio). */
function arpeggio(ctx: BaseAudioContext, out: AudioNode, t: number, notes: number[], step: number, o: Partial<ToneOptions> = {}) {
  notes.forEach((n, i) =>
    tone(ctx, out, t + i * step, { freq: note(n), type: o.type ?? 'triangle', dur: o.dur ?? 0.25, vol: o.vol ?? 0.22 }),
  );
}

export const RECIPES = {
  click: (ctx, out, t) => tone(ctx, out, t, { freq: 1400, to: 900, type: 'square', dur: 0.04, vol: 0.05 }),

  spinStart: (ctx, out, t) => {
    noise(ctx, out, t, { dur: 0.35, freq: 300, to: 2500, vol: 0.25 });
    tone(ctx, out, t, { freq: 180, to: 420, type: 'triangle', dur: 0.25, vol: 0.12 });
  },

  /** Played over and over while reels spin. */
  reelTick: (ctx, out, t) => noise(ctx, out, t, { dur: 0.025, freq: 3500, filter: 'highpass', vol: 0.06 }),

  /** A reel landing: low thump + short knock. */
  reelStop: (ctx, out, t) => {
    tone(ctx, out, t, { freq: 150, to: 55, dur: 0.18, vol: 0.45 });
    noise(ctx, out, t, { dur: 0.06, freq: 700, filter: 'lowpass', vol: 0.25 });
  },

  /** A scatter landing. `level` = how many have landed so far: each chime is higher. */
  scatter: (ctx, out, t, level) => {
    const base = [15, 19, 22, 27, 31][Math.min(level, 5) - 1] ?? 15;
    tone(ctx, out, t, { freq: note(base), dur: 0.7, vol: 0.18 });
    tone(ctx, out, t, { freq: note(base + 12), dur: 0.5, vol: 0.08 });
    tone(ctx, out, t + 0.06, { freq: note(base + 7), dur: 0.6, vol: 0.1 });
  },

  winSmall: (ctx, out, t) => arpeggio(ctx, out, t, [3, 7, 10], 0.08),

  winMedium: (ctx, out, t) => arpeggio(ctx, out, t, [3, 7, 10, 15, 19], 0.08, { dur: 0.3 }),

  winBig: (ctx, out, t) => {
    arpeggio(ctx, out, t, [3, 7, 10, 15, 19, 22, 27], 0.07, { dur: 0.35, vol: 0.2 });
    for (const n of [15, 19, 22]) tone(ctx, out, t + 0.55, { freq: note(n), type: 'triangle', dur: 1.2, vol: 0.12 });
    for (let i = 0; i < 8; i++) tone(ctx, out, t + 0.6 + i * 0.07, { freq: 2000 + Math.random() * 1500, dur: 0.08, vol: 0.04 });
  },

  freeSpins: (ctx, out, t) => {
    // Rising fanfare: three chords, then a sparkle.
    [[3, 7, 10], [5, 8, 12], [7, 10, 15]].forEach((chord, i) =>
      chord.forEach((n) => tone(ctx, out, t + i * 0.18, { freq: note(n), type: 'square', dur: 0.2, vol: 0.06 })),
    );
    for (const n of [15, 19, 22, 27]) tone(ctx, out, t + 0.54, { freq: note(n), type: 'triangle', dur: 1.3, vol: 0.12 });
    for (let i = 0; i < 12; i++) tone(ctx, out, t + 0.6 + i * 0.06, { freq: 2200 + Math.random() * 1800, dur: 0.08, vol: 0.04 });
  },

  /** Anticipation: a rising, wobbling tone while a reel might land the 3rd scatter. */
  tease: (ctx, out, t) => {
    tone(ctx, out, t, { freq: note(-9), to: note(10), type: 'sawtooth', dur: 1.4, vol: 0.05, attack: 0.3 });
    tone(ctx, out, t, { freq: note(-2), to: note(17), type: 'triangle', dur: 1.4, vol: 0.08, attack: 0.3 });
    for (let i = 0; i < 10; i++) noise(ctx, out, t + i * 0.13, { dur: 0.05, freq: 4000, filter: 'highpass', vol: 0.05 });
  },

  /** A wild expanding over its reel: upward sweep + sparkles. */
  expand: (ctx, out, t) => {
    noise(ctx, out, t, { dur: 0.5, freq: 400, to: 5000, vol: 0.2 });
    tone(ctx, out, t, { freq: note(3), to: note(27), type: 'triangle', dur: 0.5, vol: 0.15 });
    for (let i = 0; i < 6; i++) tone(ctx, out, t + 0.35 + i * 0.05, { freq: 2500 + Math.random() * 1500, dur: 0.08, vol: 0.05 });
  },

  cardFlip: (ctx, out, t) => noise(ctx, out, t, { dur: 0.14, freq: 1500, to: 4000, vol: 0.2 }),

  gambleWin: (ctx, out, t) => arpeggio(ctx, out, t, [7, 14, 19], 0.07, { type: 'square', vol: 0.08 }),

  gambleLose: (ctx, out, t) => {
    tone(ctx, out, t, { freq: note(-2), to: note(-5), type: 'triangle', dur: 0.3, vol: 0.25 });
    tone(ctx, out, t + 0.3, { freq: note(-5), to: note(-14), type: 'triangle', dur: 0.5, vol: 0.25 });
  },

  /** Coins dropping into the balance. */
  collect: (ctx, out, t) => {
    for (let i = 0; i < 6; i++) {
      const f = 2400 + Math.random() * 1200;
      tone(ctx, out, t + i * 0.045, { freq: f, to: f * 1.05, type: 'square', dur: 0.06, vol: 0.07 });
    }
  },
} satisfies Record<string, Recipe>;

export type SoundName = keyof typeof RECIPES;

const TICK_MS = 75;
const VOLUME = 0.7;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private loopTimer: ReturnType<typeof setInterval> | null = null;
  private music: Music | null = null;
  muted = localStorage.getItem('muted') === '1';
  /** The last sounds requested, newest last. Handy for debugging in the console. */
  readonly log: string[] = [];

  /** Must be called from a click or key press: browsers block audio before that. */
  unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : VOLUME;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  play(name: SoundName, level = 1) {
    this.log.push(level > 1 ? `${name}(${level})` : name);
    if (this.log.length > 100) this.log.shift();
    if (!this.ctx || !this.master || this.muted) return;
    RECIPES[name](this.ctx, this.master, this.ctx.currentTime + 0.01, level);
  }

  startSpinLoop() {
    this.stopSpinLoop();
    this.loopTimer = setInterval(() => {
      if (this.ctx && this.master && !this.muted) RECIPES.reelTick(this.ctx, this.master, this.ctx.currentTime);
    }, TICK_MS);
  }

  stopSpinLoop() {
    if (this.loopTimer) clearInterval(this.loopTimer);
    this.loopTimer = null;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    localStorage.setItem('muted', muted ? '1' : '0');
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : VOLUME, this.ctx.currentTime, 0.02);
  }

  /** Start the background music (needs unlock() first). */
  startMusic() {
    if (!this.ctx || !this.master || this.music) return;
    this.music = new Music(this.ctx, this.master);
    this.music.start('normal');
  }

  /** Crossfade to the normal or the free spins music. */
  setMusic(track: TrackName) {
    this.music?.setTrack(track);
  }

  get state() {
    return this.ctx?.state ?? 'not started';
  }
}

export const sound = new SoundEngine();
