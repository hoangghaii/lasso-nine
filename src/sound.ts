/** All sound is synthesised here; there are no audio files. */
import { prng } from './core/random';
import { HOLD, type Kind } from './core/scoring';
import { W } from './core/world';
import { loadMusicOn, loadMuted, saveMusicOn, saveMuted } from './storage';

/** How present the music is: silent, end screen and menus, counting, drawing, normal. */
export type Mood = 'off' | 'low' | 'hush' | 'dim' | 'on';

const BPM = 104;
const VOLUME = 0.6;
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const panOf = (x: number) => ((x / W) * 2 - 1) * 0.6;

/** Partials of one mallet note: [frequency ratio, level, length]. */
const PARTIALS = [[1, 1, 1], [3.93, 0.24, 0.2], [9.2, 0.06, 0.07]] as const;
/** Counting climbs a C major chord; note 8 is the leading tone and still waits, note 9 lands on the tonic. */
const STEPS = [60, 64, 67, 72, 74, 76, 79, 83, 84] as const;
/** Clouds entering the loop. */
const LIT = [67, 69, 72, 74, 76, 79] as const;

/** Background music: four bars of chords (bass first) and a pentatonic tune that changes every lap. */
const CHORDS = [
  [48, 60, 64, 67, 74],
  [45, 60, 64, 67, 69],
  [41, 60, 65, 67, 69],
  [43, 59, 62, 67, 74],
] as const;
const ARPEGGIO = [0, 2, 1, 3, 2, 1, 3, 2] as const;
const MELODY = [72, 74, 76, 79, 81, 84] as const;
/** Music gain and low-pass frequency for each mood. */
const MIX: Record<Mood, readonly [gain: number, cutoff: number]> = {
  off: [0, 800],
  low: [0.45, 2500],
  hush: [0.18, 500],
  dim: [0.7, 1800],
  on: [1, 9000],
};

interface Mixer {
  ac: AudioContext;
  master: GainNode;
  sfx: GainNode;
  tune: GainNode;
  tuneFilter: BiquadFilterNode;
  reverb: GainNode;
  noise: AudioBuffer;
}

interface NoteOptions {
  at?: number;
  pan?: number;
  long?: number;
  to?: 'sfx' | 'tune';
  send?: number;
}

function createMixer(volume: number): Mixer {
  const ac = new AudioContext();
  // Room echo that gets darker as it fades, like a real room.
  const length = (ac.sampleRate * 2.2) | 0;
  const echo = ac.createBuffer(2, length, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = echo.getChannelData(c);
    let y = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      y += (Math.random() * 2 - 1 - y) * (0.5 * (1 - t) ** 2 + 0.04);
      data[i] = y * (1 - t) ** 3.2 * Math.min(1, i / 200);
    }
  }
  const noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const hiss = noise.getChannelData(0);
  for (let i = 0; i < hiss.length; i++) hiss[i] = Math.random() * 2 - 1;

  const compressor = ac.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.ratio.value = 6;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.18;
  const master = ac.createGain();
  master.gain.value = volume;
  const sfx = ac.createGain();
  sfx.gain.value = 2.4;
  const tune = ac.createGain();
  tune.gain.value = 0;
  const tuneFilter = ac.createBiquadFilter();
  tuneFilter.type = 'lowpass';
  tuneFilter.frequency.value = 8000;
  const reverb = ac.createGain();
  const convolver = ac.createConvolver();
  convolver.buffer = echo;
  const wet = ac.createGain();
  wet.gain.value = 0.9;

  sfx.connect(compressor);
  tune.connect(tuneFilter).connect(compressor);
  reverb.connect(convolver).connect(wet).connect(compressor);
  compressor.connect(master).connect(ac.destination);
  return { ac, master, sfx, tune, tuneFilter, reverb, noise };
}

export class Sound {
  muted = loadMuted();
  musicOn = loadMusicOn();
  private mixer: Mixer | null = null;
  private mood: Mood | null = null;
  private beatCount = 0;
  /** When the next eighth note is due; 0 while the music is off. */
  private nextBeat = 0;
  private note = 2;
  private readonly tuneRandom = prng(9);

  /** Browsers only allow sound after a click, so every press calls this. */
  wake(): void {
    this.mixer ??= createMixer(this.muted ? 0 : VOLUME);
    void this.mixer.ac.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    saveMuted(muted);
    if (this.mixer)
      this.mixer.master.gain.setTargetAtTime(muted ? 0 : VOLUME, this.mixer.ac.currentTime, 0.03);
  }

  setMusicOn(on: boolean): void {
    this.musicOn = on;
    saveMusicOn(on);
    this.mood = null;
  }

  // ----- Effects -----

  start(): void {
    [67, 72, 76].forEach((m, i) => this.pluck(m, 0.2, { at: i * 0.09 }));
  }

  /** The `k`-th cloud entered the loop at `x`. */
  lit(k: number, x: number): void {
    this.pluck(LIT[Math.min(k, 6) - 1]!, 0.13, { pan: panOf(x), long: 0.6 });
  }

  shut(): void {
    this.effect((_, now) => this.puff(now, 0.22, 0.16, 'bandpass', 500, 2600, this.lane(0, 0.2), 0.8));
  }

  /** Dot number `i` lights up at `x`. The suspense after dot 8 fills the freeze of `hold` seconds. */
  count(i: number, x: number, hold = HOLD): void {
    const pan = panOf(x);
    if (i < 10) this.pluck(STEPS[i - 1]!, 0.2 + 0.012 * i, { pan, long: i > 7 ? 1.3 : 0.8 });
    else this.pluck(Math.max(58, 82 - 3 * (i - 10)), 0.18, { pan, long: 0.6 });
    if (i === 8) {
      this.pad([67, 71, 77], 0.05, hold + 0.15, { attack: 0.8 });
      for (let at = 0; at < hold; at += HOLD) {
        this.thump(at + 0.08, 0.14);
        this.thump(at + 0.24, 0.1);
        this.thump(at + 0.48, 0.17);
      }
    }
  }

  result(kind: Kind, streak: number): void {
    if (kind === 'nine') this.nine(Math.max(1, streak));
    else if (kind === 'near') this.near();
    else if (kind === 'miss') [[67, 0], [62, 0.16]].forEach(([m, at]) => this.pluck(m!, 0.18, { at: at! }));
    else this.bad();
  }

  private nine(streak: number): void {
    [72, 76, 79, 84, 88, 91, 96]
      .slice(0, Math.min(7, 3 + streak))
      .forEach((m, i) => this.pluck(m, 0.21, { at: 0.05 + i * 0.065, pan: i % 2 ? 0.35 : -0.35, long: 1.5 }));
    this.pad([60, 64, 67, 72, 74], 0.05, 1.7, { attack: 0.08 });
    this.thump(0, 0.16);
    this.effect((_, now) => this.puff(now + 0.05, 0.7, 0.035, 'highpass', 4000, 9000, this.lane(0, 0.6)));
  }

  private near(): void {
    [[76, 0], [75, 0.14], [74, 0.28]].forEach(([m, at]) => this.pluck(m!, 0.17, { at: at!, long: 0.7 }));
    this.pad([62, 65, 69], 0.035, 0.8, { at: 0.25 });
  }

  private bad(): void {
    this.effect((_, now) => {
      this.puff(now, 0.25, 0.2, 'lowpass', 2400, 200, this.lane(0, 0.2));
      this.tone('triangle', 190, now, 0.35, this.envelope(now, 0.25, 0.004, 0.35, this.lane(0, 0.2)), 0, 70);
      this.pluck(51, 0.16, { at: 0.1 });
    });
  }

  /** The last five seconds. */
  tick(left: number): void {
    this.pluck(left < 2 ? 84 : 79, 0.16, { long: 0.6 });
  }

  end(good: boolean): void {
    (good ? [60, 67, 72, 76, 79, 84] : [67, 64, 60]).forEach((m, i) =>
      this.pluck(m, 0.2, { at: 0.1 + i * 0.11, pan: i % 2 ? 0.3 : -0.3, long: 1.6 }),
    );
    this.pad(good ? [60, 64, 67, 71, 74] : [57, 60, 64], 0.05, 2.6, { at: 0.2 });
  }

  // ----- Music -----

  /** Called every frame; schedules notes 0.25 s ahead. `fast` is the last ten seconds. */
  music(wanted: Mood, fast: boolean): void {
    if (this.mixer?.ac.state !== 'running') return;
    const { ac, tune, tuneFilter } = this.mixer;
    const mood = this.musicOn ? wanted : 'off';
    const now = ac.currentTime;
    if (mood !== this.mood) {
      this.mood = mood;
      const [gain, cutoff] = MIX[mood];
      tune.gain.setTargetAtTime(gain, now, mood === 'hush' ? 0.05 : 0.25);
      tuneFilter.frequency.setTargetAtTime(cutoff, now, 0.15);
    }
    if (mood === 'off') {
      this.nextBeat = 0;
      return;
    }
    if (this.nextBeat < now - 0.05) {
      this.nextBeat = now + 0.08;
      if (mood !== 'low') this.beatCount = 0;
    }
    while (this.nextBeat < now + 0.25) {
      this.beat(this.beatCount++, Math.max(0, this.nextBeat - now), fast);
      this.nextBeat += 30 / (BPM * (fast ? 1.15 : 1));
    }
  }

  private beat(k: number, at: number, fast: boolean): void {
    if (!this.mixer) return;
    const [bass, ...chord] = CHORDS[(k >> 3) % 4]!;
    const q = k % 8;
    const lap = (k >> 5) % 4;
    const n = this.mixer.ac.currentTime + at;
    if (q === 0 || q === 5)
      this.tone('sine', hz(bass - (bass > 46 ? 12 : 0)), n, 0.5, this.envelope(n, 0.2, 0.012, 0.45, this.lane(0, 0, 'tune')));
    if (q === 0) this.pad(chord.slice(0, 3), 0.022, (60 / BPM) * 4.2, { at, to: 'tune', attack: 0.3 });
    this.pluck(chord[ARPEGGIO[q]!]!, q % 2 ? 0.045 : 0.06, { at, to: 'tune', pan: q % 2 ? 0.4 : -0.4, long: 0.7 });
    if (lap && (q % 2 === 0 || lap === 3) && this.tuneRandom() < (q % 4 ? 0.45 : 0.75)) {
      this.note = Math.max(0, Math.min(5, this.note + Math.floor(this.tuneRandom() * 5) - 2));
      this.pluck(MELODY[this.note]!, 0.075, { at, to: 'tune', pan: 0.1 });
    }
    if (q % 2 || fast) this.puff(n, 0.05, 0.022, 'highpass', 6500, 7500, this.lane(0.25, 0, 'tune'));
  }

  // ----- Building blocks -----

  /** Run only when sound is available. */
  private effect(run: (mixer: Mixer, now: number) => void): void {
    if (this.mixer) run(this.mixer, this.mixer.ac.currentTime);
  }

  private get on(): Mixer {
    if (!this.mixer) throw new Error('sound used before the first click');
    return this.mixer;
  }

  /** A stereo position, with some echo for effects. */
  private lane(pan: number, send: number, to: 'sfx' | 'tune' = 'sfx'): AudioNode {
    const { ac, sfx, tune, reverb } = this.on;
    const panner = ac.createStereoPanner();
    panner.pan.value = Math.max(-0.7, Math.min(0.7, pan));
    panner.connect(to === 'sfx' ? sfx : tune);
    if (to === 'sfx') {
      const wet = ac.createGain();
      wet.gain.value = send;
      panner.connect(wet).connect(reverb);
    }
    return panner;
  }

  private envelope(n: number, level: number, attack: number, decay: number, to: AudioNode): GainNode {
    const e = this.on.ac.createGain();
    e.gain.setValueAtTime(0, n);
    e.gain.linearRampToValueAtTime(level, n + attack);
    e.gain.exponentialRampToValueAtTime(0.0001, n + attack + decay);
    e.connect(to);
    return e;
  }

  private tone(type: OscillatorType, f: number, n: number, t: number, to: AudioNode, cents = 0, glideTo?: number): void {
    const o = this.on.ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, n);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, n + t);
    o.detune.value = cents;
    o.connect(to);
    o.start(n);
    o.stop(n + t + 0.1);
  }

  /** A short breath of filtered noise. */
  private puff(n: number, t: number, level: number, type: BiquadFilterType, from: number, to: number, out: AudioNode, q = 1): void {
    const { ac, noise } = this.on;
    const source = ac.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ac.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, n);
    filter.frequency.exponentialRampToValueAtTime(to, n + t);
    source.connect(filter).connect(this.envelope(n, level, t * 0.25, t * 0.75, out));
    source.start(n, Math.random() * 0.8);
    source.stop(n + t + 0.1);
  }

  /** One mallet note. */
  private pluck(midi: number, level: number, { at = 0, pan = 0, long = 1, to = 'sfx', send = 0.3 }: NoteOptions = {}): void {
    this.effect((_, now) => {
      const n = now + Math.max(0, at);
      const f = hz(midi);
      const out = this.lane(pan, send, to);
      const k = long * (440 / f) ** 0.25;
      for (const [x, a, t] of PARTIALS)
        if (f * x < 15000) this.tone('sine', f * x, n, t * k, this.envelope(n, level * a, 0.003, t * k, out));
      this.puff(n, 0.03, level * 0.25, 'bandpass', f * 4, f * 3, out, 2);
    });
  }

  /** A soft sustained chord. */
  private pad(
    notes: readonly number[],
    level: number,
    t: number,
    { at = 0, to = 'sfx', attack = 0.25, send = 0.4 }: Omit<NoteOptions, 'pan' | 'long'> & { attack?: number } = {},
  ): void {
    this.effect(({ ac }, now) => {
      const n = now + at;
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      const e = ac.createGain();
      e.gain.setValueAtTime(0, n);
      e.gain.linearRampToValueAtTime(level, n + t * attack);
      e.gain.linearRampToValueAtTime(0, n + t);
      filter.connect(e).connect(this.lane(0, send, to));
      for (const m of notes) for (const cents of [-6, 6]) this.tone('triangle', hz(m), n, t, filter, cents);
    });
  }

  private thump(at: number, level: number): void {
    this.effect((_, now) => {
      const n = now + at;
      this.tone('sine', 105, n, 0.16, this.envelope(n, level, 0.004, 0.2, this.lane(0, 0.05)), 0, 44);
    });
  }
}
