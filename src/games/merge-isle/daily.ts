/**
 * Merge Isle's daily layer: the tide calendar and three daily tasks. Pure data
 * and small helpers; rules.ts pays the rewards, so this file never imports it.
 *
 * The calendar counts days played, never a streak: every day the player opens
 * their islands they collect the next of seven tide shells, and a missed day
 * (or a missed month) costs nothing. The tasks are the same three for every
 * player on a UTC date and pay Pearls the moment they are done. Days turn at
 * midnight UTC, with the weekly festival and Island Rush.
 */
import { Rand, hashString, todayKey } from "../core/rng";
import type { Tier } from "./endgame";
import type { Daily, DTask, Game, TaskStat } from "./state";

// ---- The tide calendar ----

export const SHELLS = 7;
/** Every fourth loop's seventh shell also holds a Tide Relic, so a relic comes every 28 days played. */
export const RELIC_LOOP = 4;

/** "1 Pearl", "3 Pearls". */
export const pearlsText = (n: number): string => `${n} Pearl${n === 1 ? "" : "s"}`;

/** What shells 1 to 7 of a loop hold. Pearls grow with the island the player is on. */
const SHELL_PAY: readonly Tier[] = [
  { at: 0, pearls: 2 },
  { at: 0, crates: 2 },
  { at: 0, pearls: 3 },
  { at: 0, gull: 120 },
  { at: 0, pearls: 4 },
  { at: 0, crates: 3 },
  { at: 0, pearls: 6 },
];

/**
 * Daily Pearl rewards grow with the Pearls earned in all (Fame), like the
 * Pearls a sail pays, so a shell still matters a hundred islands in:
 * one share up to 63 Fame, two from 64, five from 1000, 23 from 100K.
 */
export const pearlScale = (g: Pick<Game, "fame">): number => Math.max(1, Math.floor(Math.cbrt(Math.max(0, g.fame)) / 2));

/** The n-th shell ever collected (from 1): its place in the loop, the loop, and what it holds. */
export function shellPay(n: number, scale: number): { shell: number; loop: number; pay: Tier } {
  const shell = ((n - 1) % SHELLS) + 1;
  const loop = Math.ceil(n / SHELLS);
  const base = SHELL_PAY[shell - 1]!;
  const pay: Tier = { ...base, ...(base.pearls ? { pearls: base.pearls * scale } : {}) };
  if (shell === SHELLS && loop % RELIC_LOOP === 0) pay.relic = 1;
  return { shell, loop, pay };
}

// ---- Daily tasks ----

export interface TaskDef {
  id: TaskStat;
  n: number;
  /** Pearls before the island scale. */
  pearls: number;
  text: (n: number) => string;
  /** Kept only so a day already dealt it still reads; never drawn again (a maxed shop could not finish it). */
  retired?: boolean;
}

export const TASKS: readonly TaskDef[] = [
  { id: "merge", n: 40, pearls: 1, text: (n) => `Make ${n} merges` },
  { id: "big", n: 8, pearls: 2, text: (n) => `Merge into a Cottage or bigger ${n} times` },
  { id: "order", n: 3, pearls: 2, text: (n) => `Ship ${n} orders` },
  { id: "gull", n: 2, pearls: 1, text: (n) => `Catch ${n} golden gulls` },
  { id: "tap", n: 60, pearls: 1, text: (n) => `Tap buildings ${n} times` },
  { id: "build", n: 25, pearls: 1, text: (n) => `Buy ${n} buildings` },
  { id: "shop", n: 8, pearls: 1, text: (n) => `Buy ${n} shop upgrades`, retired: true },
  { id: "fest", n: 60, pearls: 1, text: (n) => `Earn ${n} festival points` },
];
export const DAILY_TASKS = 3;
/** Pearls (before the island scale) for finishing all three tasks of a day. */
export const SWEEP_PEARLS = 3;

export const taskDef = (id: TaskStat): TaskDef => TASKS.find((t) => t.id === id)!;

/** The three tasks of a UTC date, the same for every player. */
export function rollTasks(day: string): DTask[] {
  const r = new Rand(hashString(`merge-isle:tasks:${day}`));
  return r
    .shuffle(TASKS.filter((t) => !t.retired).map((t) => t.id))
    .slice(0, DAILY_TASKS)
    .map((id) => ({ id, prog: 0, paid: false }));
}

/** The game's own UTC date, from its clock, so a merge just after midnight counts for the new day. */
export const gameDay = (g: Pick<Game, "seen">): string => todayKey(new Date(g.seen));

/**
 * The daily record, with today's tasks rolled when a new day began. A stored
 * date later than today (the clock was moved back) keeps its tasks, so moving
 * the clock back and forth never deals extra tasks.
 */
export function dailyNow(g: Game): Daily {
  const day = gameDay(g);
  const d = (g.daily ??= { day: "", shells: 0, tday: "", tasks: [], swept: false });
  if (d.tday < day) {
    d.tday = day;
    d.tasks = rollTasks(day);
    d.swept = false;
  }
  return d;
}

/** True when today's shell has not been collected. A later stored date counts as collected. `now` defaults to the game's clock. */
export function shellReady(g: Game, now = g.seen): boolean {
  if (g.mode !== "run") return false;
  const d = g.daily;
  return !d || d.day === "" || d.day < todayKey(new Date(now));
}

/** Collects today's shell into the record and returns what it holds, or null. rules.ts pays it. */
export function takeShell(g: Game): { shell: number; loop: number; pay: Tier } | null {
  if (!shellReady(g)) return null;
  const d = dailyNow(g);
  d.day = gameDay(g);
  d.shells++;
  return shellPay(d.shells, pearlScale(g));
}

/** The shells on show: collected ones in this loop, all seven on the day a loop is finished. */
export function shellsInLoop(g: Game): number {
  const d = g.daily;
  if (!d) return 0;
  const r = d.shells % SHELLS;
  return r === 0 && d.shells > 0 && !shellReady(g) ? SHELLS : r;
}

/** Adds progress to today's tasks of one kind. Returns the tasks this finished, unpaid; the caller pays them. */
export function bumpTasks(g: Game, stat: TaskStat, n: number): DTask[] {
  if (g.mode !== "run" || n <= 0) return [];
  const done: DTask[] = [];
  for (const t of dailyNow(g).tasks) {
    if (t.id !== stat || t.paid) continue;
    const goal = taskDef(t.id).n;
    t.prog = Math.min(goal, t.prog + n);
    if (t.prog >= goal) {
      t.paid = true;
      done.push(t);
    }
  }
  return done;
}

/** True once, the moment every task of the day is done: marks the sweep as paid. */
export function takeSweep(g: Game): boolean {
  const d = dailyNow(g);
  if (d.swept || d.tasks.length < DAILY_TASKS || !d.tasks.every((t) => t.paid)) return false;
  d.swept = true;
  return true;
}

/** Milliseconds until the next UTC midnight, when new tasks come and a new shell can be collected. */
export function untilTomorrow(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - ms;
}

/**
 * Time until the next tasks and shell: the next UTC midnight, or the end of a
 * later stored day when the clock was moved back (that day's record stays).
 */
export function untilNewDay(g: Pick<Game, "seen" | "daily">): number {
  const d = g.daily;
  const last = d ? (d.day > d.tday ? d.day : d.tday) : "";
  if (last > gameDay(g)) return Date.parse(`${last}T00:00:00Z`) + 86_400_000 - g.seen;
  return untilTomorrow(g.seen);
}

/** "5 h 12 min" or "12 min". */
export function hoursMinutes(ms: number): string {
  const m = Math.max(1, Math.ceil(ms / 60_000));
  const hrs = Math.floor(m / 60);
  return hrs ? `${hrs} h ${m % 60} min` : `${m} min`;
}

// ---- Saves ----

const DAY_RE = /^(\d{4}-\d{2}-\d{2})?$/;

/** True when the daily record is absent (older saves) or well formed. */
export function validDaily(d: Daily | undefined): boolean {
  if (d === undefined) return true;
  return (
    !!d &&
    typeof d.day === "string" &&
    DAY_RE.test(d.day) &&
    typeof d.tday === "string" &&
    DAY_RE.test(d.tday) &&
    Number.isInteger(d.shells) &&
    d.shells >= 0 &&
    typeof d.swept === "boolean" &&
    Array.isArray(d.tasks) &&
    d.tasks.every((t) => !!t && TASKS.some((k) => k.id === t.id) && Number.isFinite(t.prog) && t.prog >= 0 && typeof t.paid === "boolean")
  );
}
