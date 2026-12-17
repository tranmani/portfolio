import { settings } from "./store";
import { muted } from "./demo";

/**
 * Sound effects, synthesised on the fly with WebAudio. No audio files to
 * download, and every sound can vary a little in pitch so a repeated action
 * never sounds like a loop. Browsers only allow audio after a user gesture, so
 * unlock() is called from the first tap.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let voices = 0;
const MAX_VOICES = 14;

export function unlock(): void {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
}

function ready(): AudioContext | null {
  if (!ctx || !master || ctx.state !== "running" || !settings().sound || voices >= MAX_VOICES || muted()) return null;
  return ctx;
}

export interface ToneOpts {
  type?: OscillatorType;
  vol?: number;
  /** Frequency to glide to by the end of the note. */
  to?: number;
  delay?: number;
  /** Random pitch spread, 0.05 = up to 5% either way. */
  vary?: number;
}

export function tone(freq: number, dur: number, o: ToneOpts = {}): void {
  const c = ready();
  if (!c || !master) return;
  const t = c.currentTime + (o.delay ?? 0);
  const v = 1 + (o.vary ?? 0) * (Math.random() * 2 - 1);
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(freq * v, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to * v), t + dur);
  const vol = o.vol ?? 0.2;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  voices++;
  osc.onended = () => voices--;
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function noise(dur: number, vol = 0.2, cutoff = 1800, delay = 0): void {
  const c = ready();
  if (!c || !master) return;
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = cutoff;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  voices++;
  src.onended = () => voices--;
  src.start(t);
  src.stop(t + dur + 0.02);
}

/** A rising arpeggio for good news: a level up, a record, a clear. */
export function chime(base = 523, steps = 3, gap = 0.07): void {
  const ratios = [1, 1.25, 1.5, 2, 2.5];
  for (let i = 0; i < steps; i++) tone(base * ratios[i % ratios.length]!, 0.18, { type: "triangle", vol: 0.14, delay: i * gap });
}
