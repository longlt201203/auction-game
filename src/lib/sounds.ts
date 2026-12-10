// The game's sound effects, as small Web Audio recipes (played through playSound in src/lib/sound.ts).
// Each recipe schedules its oscillators and noise bursts on `out` from time `at`, and returns its length in
// seconds. Levels are relative to each other; the player's volume is applied on the master bus.
import type { ItemRarity } from "@/shared/game-constants";

export interface SoundEnv {
  ctx: AudioContext;
  out: AudioNode;
  /** Start time, in the context's clock. */
  at: number;
}

export interface SoundOptions {
  /** `item`: the revealed item's rarity. */
  rarity?: ItemRarity;
  /** `charge`: how long the build-up lasts, in ms. */
  durationMs?: number;
}

type Recipe = (env: SoundEnv, options: SoundOptions) => number;

interface ToneOptions {
  at: number;
  dur: number;
  gain: number;
  attack?: number;
  /** Glide to this frequency over the tone. */
  to?: number;
  /** Low-pass the tone (softens square and sawtooth waves). */
  lowpass?: number;
}

function tone({ ctx, out }: SoundEnv, type: OscillatorType, freq: number, o: ToneOptions) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, o.at);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, o.at + o.dur);
  const env = ctx.createGain();
  const attack = o.attack ?? 0.005;
  env.gain.setValueAtTime(0, o.at);
  env.gain.linearRampToValueAtTime(o.gain, o.at + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, o.at + Math.max(o.dur, attack + 0.01));
  let node: AudioNode = osc;
  if (o.lowpass) {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = o.lowpass;
    node = node.connect(filter);
  }
  node.connect(env).connect(out);
  osc.start(o.at);
  osc.stop(o.at + o.dur + 0.05);
}

const noiseBuffers = new WeakMap<AudioContext, AudioBuffer>();

function noiseBuffer(ctx: AudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

interface NoiseOptions {
  at: number;
  dur: number;
  gain: number;
  attack?: number;
  filter: BiquadFilterType;
  freq: number;
  /** Sweep the filter to this frequency over the burst. */
  to?: number;
  q?: number;
}

function noise({ ctx, out }: SoundEnv, o: NoiseOptions) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = o.filter;
  filter.frequency.setValueAtTime(o.freq, o.at);
  if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, o.at + o.dur);
  filter.Q.value = o.q ?? 1;
  const env = ctx.createGain();
  const attack = o.attack ?? 0.003;
  env.gain.setValueAtTime(0, o.at);
  env.gain.linearRampToValueAtTime(o.gain, o.at + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, o.at + Math.max(o.dur, attack + 0.01));
  src.connect(filter).connect(env).connect(out);
  src.start(o.at, Math.random());
  src.stop(o.at + o.dur + 0.05);
}

/** A struck bell: a sine with two quieter inharmonic partials. */
function bell(env: SoundEnv, freq: number, at: number, gain: number, dur = 1.2) {
  tone(env, "sine", freq, { at, dur, gain });
  tone(env, "sine", freq * 2.76, { at, dur: dur * 0.35, gain: gain * 0.3 });
  tone(env, "sine", freq * 5.4, { at, dur: dur * 0.15, gain: gain * 0.12 });
}

/** A high, airy shimmer. */
function shimmer(env: SoundEnv, at: number, dur: number, gain: number) {
  noise(env, { at, dur, gain, attack: dur * 0.3, filter: "highpass", freq: 6000 });
}

const ITEM: Record<ItemRarity, Recipe> = {
  C: (env) => {
    tone(env, "sine", 700, { at: env.at, dur: 0.08, gain: 0.12 });
    return 0.1;
  },
  B: (env) => {
    tone(env, "triangle", 784, { at: env.at, dur: 0.12, gain: 0.13 });
    tone(env, "sine", 1175, { at: env.at + 0.05, dur: 0.18, gain: 0.08 });
    return 0.25;
  },
  A: (env) => {
    bell(env, 1047, env.at, 0.16, 0.9);
    tone(env, "triangle", 1319, { at: env.at + 0.06, dur: 0.3, gain: 0.07 });
    return 1;
  },
  S: (env) => {
    tone(env, "sine", 98, { at: env.at, dur: 0.45, gain: 0.3 });
    [784, 988, 1175].forEach((f, i) => bell(env, f, env.at + i * 0.04, 0.12, 1.4));
    shimmer(env, env.at, 0.7, 0.05);
    return 1.5;
  },
  Z: (env) => {
    tone(env, "sine", 110, { at: env.at, dur: 1, gain: 0.55, to: 40 });
    noise(env, { at: env.at, dur: 0.7, gain: 0.25, filter: "lowpass", freq: 400 });
    [523, 659, 784, 1047, 1319].forEach((f, i) =>
      tone(env, "triangle", f, { at: env.at + 0.05 + i * 0.03, dur: 1.8, gain: 0.07, attack: 0.02 }),
    );
    bell(env, 2093, env.at + 0.2, 0.08, 1.6);
    shimmer(env, env.at + 0.1, 1.5, 0.06);
    return 2;
  },
};

export const SOUNDS = {
  /** A countdown second (last 5 s of a timed step). */
  tick: (env) => {
    tone(env, "sine", 1000, { at: env.at, dur: 0.05, gain: 0.22 });
    tone(env, "triangle", 2000, { at: env.at, dur: 0.02, gain: 0.04 });
    return 0.1;
  },
  /** The very last seconds. */
  tickUrgent: (env) => {
    tone(env, "sine", 1400, { at: env.at, dur: 0.07, gain: 0.28 });
    tone(env, "square", 700, { at: env.at, dur: 0.05, gain: 0.04, lowpass: 2500 });
    return 0.1;
  },
  /** A new phase starts. */
  phase: (env) => {
    noise(env, { at: env.at, dur: 0.35, gain: 0.12, attack: 0.12, filter: "bandpass", freq: 500, to: 2500, q: 0.8 });
    return 0.4;
  },
  /** Bought a clue. */
  coin: (env) => {
    tone(env, "square", 988, { at: env.at, dur: 0.08, gain: 0.08, lowpass: 4000 });
    tone(env, "square", 1319, { at: env.at + 0.07, dur: 0.3, gain: 0.08, lowpass: 4000 });
    return 0.4;
  },
  /** Bought a buff. */
  buff: (env) => {
    [1047, 1319, 1568, 2093].forEach((f, i) => {
      tone(env, "triangle", f, { at: env.at + i * 0.05, dur: 0.25, gain: 0.11 });
      tone(env, "sine", f * 2, { at: env.at + i * 0.05, dur: 0.15, gain: 0.025 });
    });
    shimmer(env, env.at, 0.45, 0.035);
    return 0.5;
  },
  /** The shared clue is turned over. */
  reveal: (env) => {
    noise(env, { at: env.at, dur: 0.06, gain: 0.14, filter: "bandpass", freq: 2000, q: 1.5 });
    bell(env, 880, env.at + 0.05, 0.16);
    return 1.3;
  },
  /** The sealed bids are shown: cards flipped over. */
  cards: (env) => {
    for (let i = 0; i < 3; i++) {
      noise(env, { at: env.at + i * 0.09, dur: 0.05, gain: 0.13, filter: "bandpass", freq: 1800, to: 3000, q: 1.2 });
    }
    return 0.3;
  },
  /** Someone else raised. */
  bid: (env) => {
    tone(env, "triangle", 520, { at: env.at, dur: 0.09, gain: 0.2, to: 470 });
    noise(env, { at: env.at, dur: 0.02, gain: 0.06, filter: "bandpass", freq: 1500 });
    return 0.12;
  },
  /** Your raise went through. */
  bidOwn: (env) => {
    tone(env, "triangle", 660, { at: env.at, dur: 0.07, gain: 0.18 });
    tone(env, "triangle", 990, { at: env.at + 0.06, dur: 0.12, gain: 0.16 });
    return 0.2;
  },
  /** You were the highest bidder, and someone raised. */
  outbid: (env) => {
    tone(env, "square", 494, { at: env.at, dur: 0.1, gain: 0.08, lowpass: 2200 });
    tone(env, "square", 370, { at: env.at + 0.11, dur: 0.22, gain: 0.08, lowpass: 2200 });
    return 0.35;
  },
  /** An auction ends: the gavel comes down. */
  gavel: (env) => {
    tone(env, "sine", 160, { at: env.at, dur: 0.25, gain: 0.5, attack: 0.002, to: 55 });
    noise(env, { at: env.at, dur: 0.05, gain: 0.25, filter: "bandpass", freq: 1200, q: 2 });
    return 0.3;
  },
  /** You won an auction. */
  win: (env) => {
    [523, 659, 784, 1047].forEach((f, i) => tone(env, "triangle", f, { at: env.at + i * 0.08, dur: 0.35, gain: 0.14 }));
    [523, 659, 784].forEach((f) => tone(env, "sine", f, { at: env.at + 0.32, dur: 0.9, gain: 0.06, attack: 0.02 }));
    return 1.3;
  },
  /** Someone called the final auction. */
  alarm: (env) => {
    for (let i = 0; i < 4; i++) {
      tone(env, "sawtooth", i % 2 ? 554 : 440, { at: env.at + i * 0.18, dur: 0.17, gain: 0.07, lowpass: 1800 });
    }
    return 0.75;
  },
  /** A player joined the lobby. */
  join: (env) => {
    tone(env, "sine", 500, { at: env.at, dur: 0.08, gain: 0.15, to: 900 });
    return 0.1;
  },
  /** You won the game. */
  fanfare: (env) => {
    const lead: [number, number, number][] = [
      [392, 0, 0.12],
      [523, 0.12, 0.12],
      [659, 0.24, 0.12],
      [784, 0.36, 0.3],
      [659, 0.7, 0.12],
      [784, 0.82, 0.7],
    ];
    for (const [f, t, d] of lead) tone(env, "square", f, { at: env.at + t, dur: d, gain: 0.07, lowpass: 2500 });
    [523, 659, 784, 1047].forEach((f) =>
      tone(env, "triangle", f, { at: env.at + 0.82, dur: 1.3, gain: 0.06, attack: 0.03 }),
    );
    shimmer(env, env.at + 0.82, 1, 0.04);
    return 2.2;
  },
  /** The game ended and you didn't win. */
  gameOver: (env) => {
    tone(env, "triangle", 440, { at: env.at, dur: 0.3, gain: 0.12 });
    tone(env, "triangle", 349, { at: env.at + 0.28, dur: 0.7, gain: 0.12 });
    return 1;
  },
  /** Every remaining item appears at once (the reveal was skipped). */
  whoosh: (env) => {
    noise(env, { at: env.at, dur: 0.5, gain: 0.15, attack: 0.2, filter: "bandpass", freq: 300, to: 3000, q: 0.7 });
    return 0.55;
  },
  /** A buff changes the opened box. */
  buffApply: (env) => {
    [1568, 2093, 2637].forEach((f, i) => tone(env, "sine", f, { at: env.at + i * 0.04, dur: 0.3, gain: 0.1 }));
    shimmer(env, env.at, 0.35, 0.04);
    return 0.45;
  },
  /** An item of the opened box appears; louder and longer the rarer it is. */
  item: (env, { rarity = "C" }) => ITEM[rarity](env, {}),
  /** The build-up before a rare item appears; stop it early if the reveal is skipped. */
  charge: ({ ctx, out, at }, { durationMs = 1000 }) => {
    const dur = Math.max(0.2, durationMs / 1000);
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(110, at);
    osc.frequency.exponentialRampToValueAtTime(440, at + dur);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(300, at);
    filter.frequency.exponentialRampToValueAtTime(2500, at + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.06, at + dur);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur + 0.08);
    osc.connect(filter).connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + dur + 0.1);
    return dur + 0.1;
  },
} satisfies Record<string, Recipe>;

export type SoundName = keyof typeof SOUNDS;
