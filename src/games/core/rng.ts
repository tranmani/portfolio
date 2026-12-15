/**
 * Seeded random numbers. Every game draws from a Rand rather than Math.random,
 * so a daily challenge deals the same run to every player, and a saved run can
 * carry its generator state and carry on exactly where it stopped.
 */
export class Rand {
  /** The whole generator state. Store it to resume a run. */
  s: number;

  constructor(seed: number) {
    this.s = seed >>> 0;
  }

  /** mulberry32: small, fast and good enough for games. Returns [0, 1). */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [a, b], both ends included. */
  int(a: number, b: number): number {
    return a + Math.floor(this.next() * (b - a + 1));
  }

  range(a: number, b: number): number {
    return a + this.next() * (b - a);
  }

  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)] as T;
  }

  /** Picks by weight. Weights need not sum to 1. */
  weighted<T>(items: readonly (readonly [T, number])[]): T {
    let total = 0;
    for (const [, w] of items) total += w;
    let r = this.next() * total;
    for (const [v, w] of items) {
      r -= w;
      if (r < 0) return v;
    }
    return items[items.length - 1]![0];
  }

  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j]!, arr[i]!];
    }
    return arr;
  }
}

/** FNV-1a, to turn a string such as "orbit:2026-12-11" into a seed. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Today's date in UTC, so the daily challenge changes at the same moment for everyone. */
export function todayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function dailySeed(game: string, now = new Date()): number {
  return hashString(`${game}:${todayKey(now)}`);
}

export function randomSeed(): number {
  return (Math.random() * 4294967296) >>> 0;
}

/**
 * The ISO week of a moment in UTC, such as "2026-W51". Weeks start on Monday
 * 00:00 UTC, and the Thursday of a week decides the year it belongs to.
 */
export function weekKey(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const y = d.getUTCFullYear();
  const week = Math.ceil(((d.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(week).padStart(2, "0")}`;
}

/** True for a day key in this week, or in last week while today is still Monday: a weekly run dealt late on Sunday can be finished. */
export function weekStillOpen(dayKey: string, now = new Date()): boolean {
  const w = weekKey(dayOf(dayKey));
  return w === weekKey(now) || w === weekKey(new Date(now.getTime() - 86400000));
}

/** True for today's or yesterday's daily key: a daily run dealt before midnight can still be finished. */
export function dailyStillOpen(key: string, now = new Date()): boolean {
  const y = new Date(now.getTime() - 86400000);
  return key === todayKey(now) || key === todayKey(y);
}

/** Noon UTC on a daily key, the date to file the run's score under. */
export function dayOf(key: string): Date {
  const d = new Date(`${key}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}
