import type { Rand } from "../core/rng";

/**
 * Orbit Leap rules, without drawing. The world is a vertical strip of planets
 * in plain units; the ship circles one, flies straight when let go, and is
 * caught by the next orbit it passes through.
 */
export const FIELD = 3.1;

export interface Planet {
  i: number;
  /** Difficulty index: the planet number plus the head start of the mode. */
  k: number;
  bx: number;
  y: number;
  r: number;
  orbit: number;
  /** Forced spin: 0 follows the ship's approach, 1 or -1 overrides it. */
  spin: number;
  amp: number;
  freq: number;
  phase: number;
  /** How much the orbit breathes in and out, 0 for steady. */
  pulse: number;
  /** Laps the ship may make before the orbit lets go of it. */
  laps: number;
  color: number;
  ringed: boolean;
  star: { x: number; y: number } | null;
}

export const ZONES = [
  { from: 0, name: "Inner belt", bg: 0x0f2537 },
  { from: 15, name: "Violet drift", bg: 0x241a3d },
  { from: 35, name: "Glass nebula", bg: 0x0d3033 },
  { from: 60, name: "Ember reach", bg: 0x33160f },
  { from: 90, name: "The deep", bg: 0x07070f },
  { from: 130, name: "Far shore", bg: 0x1d0d2a },
  { from: 180, name: "Edge of everything", bg: 0x000000 },
] as const;

/** Deep start begins at this difficulty, the Ember reach. */
export const DEEP_START = 60;

export function zoneAt(i: number): number {
  let z = 0;
  ZONES.forEach((zz, k) => {
    if (i >= zz.from) z = k;
  });
  return z;
}

export function planetX(p: Planet, t: number): number {
  return p.amp ? p.bx + p.amp * Math.sin(t * p.freq + p.phase) : p.bx;
}

export function orbitAt(p: Planet, t: number): number {
  return p.pulse ? p.orbit * (1 - p.pulse * (0.5 + 0.5 * Math.sin(t * 1.3 + p.phase))) : p.orbit;
}

/** Ship speed in units per second; it creeps up with height. */
export function speedAt(i: number): number {
  return 5.2 + Math.min(3, i * 0.035);
}

export function makePlanet(rng: Rand, i: number, prev: Planet | null, head = 0): Planet {
  const k = i + head;
  const d = Math.min(1, k / 80);
  // Past planet 100 the climb keeps tightening: shorter holds and longer gaps.
  const e = Math.min(1, Math.max(0, (k - 100) / 60));
  const r = i === 0 ? 0.75 : rng.range(0.45, 0.8) * (1 - d * 0.3);
  const orbit = r + rng.range(0.55, 0.85) * (1 - d * 0.25);
  const gap = i === 0 ? 0 : rng.range(2.7, 3.4) + d * 1.4 + e * 0.5;
  const y = prev ? prev.y + gap : 0;
  let bx = i === 0 ? 0 : rng.range(-FIELD + orbit, FIELD - orbit);
  if (prev && Math.abs(bx - prev.bx) < 0.6) bx = prev.bx + (bx < prev.bx ? -1 : 1) * rng.range(0.8, 1.8);
  bx = Math.max(-FIELD + orbit, Math.min(FIELD - orbit, bx));
  const moving = i > 0 && k > 8 && rng.chance(0.15 + d * 0.45 + e * 0.2);
  const amp = moving ? Math.min(rng.range(0.6, 1.6), FIELD - orbit - Math.abs(bx) + 0.6) : 0;
  return {
    i,
    k,
    bx,
    y,
    r,
    orbit,
    spin: i > 0 && k > 20 && rng.chance(0.15 + d * 0.3) ? (rng.chance(0.5) ? 1 : -1) : 0,
    amp: Math.max(0, amp),
    freq: rng.range(0.6, 1.2) * (1 + d * 0.5),
    phase: rng.range(0, Math.PI * 2),
    pulse: i > 0 && k > 30 && rng.chance(0.15 + d * 0.3) ? rng.range(0.15, 0.3) : 0,
    laps: Math.max(1, 3 - d * 1.75 - e * 0.25),
    color: rng.int(0, 7),
    ringed: rng.chance(0.25),
    star: prev && rng.chance(0.55) ? { x: (prev.bx + bx) / 2 + rng.range(-0.6, 0.6), y: prev.y + gap * rng.range(0.4, 0.6) } : null,
  };
}

/**
 * How cleanly a straight flight meets an orbit: the distance between the
 * planet centre and the flight line, compared with the orbit radius. 0 is a
 * perfect tangent; 1 is a dead-centre hit or a graze at the edge of the catch.
 */
export function catchQuality(px: number, py: number, vx: number, vy: number, cx: number, cy: number, orbit: number): number {
  const l = Math.hypot(vx, vy) || 1;
  const perp = Math.abs((cx - px) * vy - (cy - py) * vx) / l;
  return Math.min(1, Math.abs(perp - orbit) / orbit);
}

/** Which way the ship goes round once caught: the way it was already moving. */
export function spinFor(px: number, py: number, vx: number, vy: number, cx: number, cy: number): number {
  return (px - cx) * vy - (py - cy) * vx >= 0 ? 1 : -1;
}

export const PERFECT = 0.28;

/** How far out an orbit reaches to catch a passing ship: generous low down, tighter higher up. */
export function catchRadius(p: Planet, t: number): number {
  return orbitAt(p, t) * (1.8 - 0.4 * Math.min(1, p.k / 80));
}

/** Length of the aim line ahead of the ship; it fades out as you climb. */
export function aimLength(i: number): number {
  return Math.max(0, 2.4 - i * 0.04);
}

export function points(height: number, mult: number): number {
  return 10 * mult + Math.floor(height / 10) * 5;
}
