/**
 * BACKGROUND MUSIC — a little jazz band, composed live in code (Web Audio API).
 *
 *   normal     "Velvet Lounge"  — calm swing: electric piano, walking bass, brushes, vibraphone
 *   freeSpins  "Big Band Rush"  — fast swing, a key higher: brass stabs, snare, ride cymbal
 *
 * SWING: jazz eighth notes are played long-short. So instead of 16 even steps
 * per bar we use 12: each beat is split into 3 (a triplet), and the "and" of
 * the beat falls on the 3rd part. That one change is what makes it feel jazzy.
 *
 * Timing uses "lookahead scheduling": every 25 ms a timer schedules the notes
 * that fall in the next 0.15 s at exact AudioContext times, so the rhythm stays
 * steady even if the timer itself is a bit late.
 */

export type TrackName = 'normal' | 'freeSpins';

interface Bar {
  /** Chord voicing for piano/brass (MIDI notes, 60 = middle C). */
  chord: number[];
  /** Bass root note. */
  root: number;
  /** 3 = minor third, 4 = major third (used by the walking bass). */
  third: number;
}

interface Track {
  bpm: number;
  bars: Bar[];
  comp: 'piano' | 'brass';
  drums: 'brushes' | 'bigband';
  /** Chance (0–1) the vibraphone plays on each eighth note. */
  melody: number;
}

// ii–V–I–vi in F, then ii–V–iii–VI to lead back to the start.
const LOUNGE: Bar[] = [
  { chord: [58, 62, 65, 69], root: 43, third: 3 }, // Gm9
  { chord: [58, 62, 64, 69], root: 48, third: 4 }, // C13
  { chord: [57, 60, 64, 67], root: 41, third: 4 }, // Fmaj9
  { chord: [53, 57, 60, 64], root: 38, third: 3 }, // Dm9
  { chord: [58, 62, 65, 69], root: 43, third: 3 }, // Gm9
  { chord: [58, 62, 64, 69], root: 48, third: 4 }, // C13
  { chord: [55, 60, 64, 67], root: 45, third: 3 }, // Am7
  { chord: [54, 57, 60, 64], root: 38, third: 4 }, // D7
];

/** The same progression moved up 5 semitones (from F to B-flat). */
const transpose = (bars: Bar[], semitones: number): Bar[] =>
  bars.map((b) => ({ chord: b.chord.map((n) => n + semitones), root: b.root + semitones, third: b.third }));

const TRACKS: Record<TrackName, Track> = {
  normal: { bpm: 96, bars: LOUNGE, comp: 'piano', drums: 'brushes', melody: 0.32 },
  freeSpins: { bpm: 152, bars: transpose(LOUNGE, 5), comp: 'brass', drums: 'bigband', melody: 0.45 },
};

const STEPS_PER_BAR = 12; // 4 beats × 3 triplet steps
const LOOKAHEAD_S = 0.15;
const TIMER_MS = 25;
const MUSIC_VOLUME = 0.34;
/** Ratios of the six square waves that make a metallic cymbal sound. */
const CYMBAL_RATIOS = [2, 3, 4.16, 5.43, 6.79, 8.21];

const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export class Music {
  private readonly ctx: AudioContext;
  private readonly out: GainNode;
  private readonly echoIn: GainNode;
  private readonly noise: AudioBuffer;
  private track: Track = TRACKS.normal;
  private step = 0;
  private nextTime = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private melodyIndex = 4;

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(destination);

    // A soft echo for the vibraphone: delay → filter → feedback.
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.28;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.3;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2500;
    this.echoIn = ctx.createGain();
    this.echoIn.gain.value = 0.3;
    this.echoIn.connect(delay);
    delay.connect(tone).connect(feedback).connect(delay);
    tone.connect(this.out);

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  start(track: TrackName) {
    this.track = TRACKS[track];
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.out.gain.setTargetAtTime(MUSIC_VOLUME, this.ctx.currentTime, 0.8);
    this.timer = setInterval(() => this.schedule(), TIMER_MS);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
  }

  /** Crossfade to another track: fade out, switch at the top of the form, fade in. */
  setTrack(name: TrackName) {
    const next = TRACKS[name];
    if (next === this.track) return;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setTargetAtTime(0, now, 0.15);
    setTimeout(() => {
      this.track = next;
      this.step = 0;
      this.nextTime = this.ctx.currentTime + 0.05;
      this.out.gain.setTargetAtTime(MUSIC_VOLUME, this.ctx.currentTime, 0.4);
    }, 500);
  }

  private get stepSeconds() {
    return 60 / this.track.bpm / 3; // one triplet eighth
  }

  private schedule() {
    while (this.nextTime < this.ctx.currentTime + LOOKAHEAD_S) {
      this.playStep(this.step, this.nextTime);
      this.nextTime += this.stepSeconds;
      this.step++;
    }
  }

  private playStep(step: number, t: number) {
    const tr = this.track;
    const barIndex = Math.floor(step / STEPS_PER_BAR) % tr.bars.length;
    const bar = tr.bars[barIndex];
    const nextBar = tr.bars[(barIndex + 1) % tr.bars.length];
    const s = step % STEPS_PER_BAR;
    const beat = Math.floor(s / 3);
    const onBeat = s % 3 === 0;
    const swungAnd = s % 3 === 2; // the late "and" that makes it swing
    const beatLen = this.stepSeconds * 3;

    // Walking bass: root, third, fifth, then a note a semitone next to the next chord's root.
    if (onBeat) {
      const approach = nextBar.root > bar.root ? nextBar.root - 1 : nextBar.root + 1;
      const walk = [bar.root, bar.root + bar.third, bar.root + 7, approach];
      this.bass(freq(walk[beat]), t, beatLen);
    }

    // Comping: the "Charleston" rhythm (beat 1, and the "and" of 2), sometimes a push on 4.
    const charleston = (beat === 0 && onBeat) || (beat === 1 && swungAnd);
    const push = beat === 3 && swungAnd && Math.random() < 0.3;
    if (charleston || push) {
      const length = beat === 0 ? beatLen * 0.8 : beatLen * 1.6;
      if (tr.comp === 'piano') for (const n of bar.chord) this.epiano(freq(n), t, length);
      else for (const n of bar.chord) this.brass(freq(n), t, length * 0.7);
    }

    // Drums.
    const rideHit = onBeat || ((beat === 1 || beat === 3) && swungAnd); // "ding, ding-da-ding"
    if (rideHit) this.cymbal(t, onBeat ? 0.05 : 0.035, 0.5);
    if (onBeat && (beat === 1 || beat === 3)) this.cymbal(t, 0.03, 0.05); // hi-hat with the foot on 2 and 4
    if (tr.drums === 'brushes' && onBeat) this.brush(t, beatLen);
    if (tr.drums === 'bigband') {
      if (onBeat && (beat === 1 || beat === 3)) this.snare(t);
      if (onBeat && (beat === 0 || beat === 2)) this.kick(t);
    }

    // Vibraphone: a little improvised melody, walking up and down the chord.
    if ((onBeat || swungAnd) && Math.random() < tr.melody) {
      const tones = [...bar.chord, ...bar.chord.map((n) => n + 12)];
      this.melodyIndex = Math.max(0, Math.min(tones.length - 1, this.melodyIndex + [-2, -1, 1, 2][Math.floor(Math.random() * 4)]));
      this.vibes(freq(tones[this.melodyIndex] + 12), t);
    }
  }

  // ---- instruments -------------------------------------------------------

  /** Electric piano: FM synthesis (one sine wave wobbling another's pitch). */
  private epiano(f: number, t: number, length: number) {
    const carrier = this.ctx.createOscillator();
    carrier.frequency.value = f;
    const modulator = this.ctx.createOscillator();
    modulator.frequency.value = f;
    const depth = this.ctx.createGain();
    depth.gain.setValueAtTime(f * 1.6, t);
    depth.gain.exponentialRampToValueAtTime(f * 0.15, t + 0.4);
    modulator.connect(depth).connect(carrier.frequency);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.045, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.02, t + 0.3);
    env.gain.setValueAtTime(0.02, t + length);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length + 0.25);
    carrier.connect(env).connect(this.out);
    for (const osc of [carrier, modulator]) {
      osc.start(t);
      osc.stop(t + length + 0.3);
    }
  }

  /** Brass: two detuned saws; the filter opens quickly, like a horn's "blat". */
  private brass(f: number, t: number, length: number) {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400, t);
    filter.frequency.exponentialRampToValueAtTime(2600, t + 0.05);
    filter.frequency.exponentialRampToValueAtTime(1100, t + 0.25);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.03, t + 0.03);
    env.gain.setValueAtTime(0.03, t + length);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length + 0.12);
    filter.connect(env).connect(this.out);
    for (const detune of [-6, 6]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + length + 0.15);
    }
  }

  /** Upright bass: a round tone with a tiny pitch "thump" at the start. */
  private bass(f: number, t: number, length: number) {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.2, t + 0.012);
    env.gain.exponentialRampToValueAtTime(0.07, t + 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length * 0.95);
    filter.connect(env).connect(this.out);
    for (const [type, vol] of [['triangle', 1], ['sine', 0.8]] as const) {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(f * 1.03, t);
      osc.frequency.exponentialRampToValueAtTime(f, t + 0.04);
      const g = this.ctx.createGain();
      g.gain.value = vol;
      osc.connect(g).connect(filter);
      osc.start(t);
      osc.stop(t + length);
    }
  }

  /** Vibraphone: pure tone + a quiet overtone, with the "motor" tremolo. */
  private vibes(f: number, t: number) {
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.05, t + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    const tremolo = this.ctx.createGain();
    tremolo.gain.value = 0.75;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 5.5;
    const lfoDepth = this.ctx.createGain();
    lfoDepth.gain.value = 0.25;
    lfo.connect(lfoDepth).connect(tremolo.gain);
    env.connect(tremolo);
    tremolo.connect(this.out);
    tremolo.connect(this.echoIn);
    for (const [mult, vol] of [[1, 1], [4, 0.12]] as const) {
      const osc = this.ctx.createOscillator();
      osc.frequency.value = f * mult;
      const g = this.ctx.createGain();
      g.gain.value = vol;
      osc.connect(g).connect(env);
      osc.start(t);
      osc.stop(t + 1.5);
    }
    lfo.start(t);
    lfo.stop(t + 1.5);
  }

  /** Ride cymbal / hi-hat: six square waves at odd ratios = a metallic shimmer. */
  private cymbal(t: number, vol: number, decay: number) {
    const bandpass = this.ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 9000;
    const highpass = this.ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 6000;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(vol, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    bandpass.connect(highpass).connect(env).connect(this.out);
    for (const ratio of CYMBAL_RATIOS) {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 40 * ratio;
      osc.connect(bandpass);
      osc.start(t);
      osc.stop(t + decay);
    }
  }

  private noiseHit(t: number, type: BiquadFilterType, f: number, vol: number, length: number, attack = 0.001) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = f;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(vol, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(filter).connect(env).connect(this.out);
    src.start(t, Math.random() * 0.5, length + 0.05);
  }

  /** Brushes: a soft "swish" swept across the snare on every beat. */
  private brush(t: number, beatLen: number) {
    this.noiseHit(t, 'bandpass', 3500, 0.025, beatLen * 0.9, 0.06);
  }

  private snare(t: number) {
    this.noiseHit(t, 'bandpass', 1900, 0.1, 0.16);
  }

  private kick(t: number) {
    const osc = this.ctx.createOscillator();
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.18, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(env).connect(this.out);
    osc.start(t);
    osc.stop(t + 0.22);
  }
}
