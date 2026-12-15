import { Rand, hashString, todayKey } from "../core/rng";
import { KEEPERS, type KeeperId } from "./content";
import type { World } from "./world";

/**
 * Tasks (phase 7): three daily tasks and one weekly task, kept on this device.
 * They roll from the date (UTC, the same day key the Daily uses) and the ISO
 * week, progress at the end of every run, and pay gold on their own the moment
 * they are done. A missed day costs nothing, and nothing nags.
 */

/** What a finished run adds to the tasks. */
export interface RunFacts {
  kills: number;
  chests: number;
  bosses: number;
  /** Seconds played; 0 in Long Shadow, which always lasts three minutes. */
  time: number;
  /** Level reached; 0 in Long Shadow, where levels come from a fixed draft. */
  level: number;
  awake: number;
  casts: number;
  coins: number;
  shrines: number;
  /** Damage dealt in Long Shadow; 0 in every other mode. */
  shadow: number;
  dawn: number;
  keeper: KeeperId;
}

export type Stat = Exclude<keyof RunFacts, "keeper">;

export interface TaskDef {
  id: string;
  stat: Stat;
  n: number;
  gold: number;
  /** Best in one run instead of a running total. */
  best?: boolean;
  /** The keeper the run must be played with. */
  keeper?: boolean;
  text: (n: number, k?: string) => string;
}

const min = (s: number) => `${s / 60} ${s === 60 ? "minute" : "minutes"}`;

export const DAILY: TaskDef[] = [
  { id: "kills", stat: "kills", n: 1200, gold: 40, text: (n) => `Defeat ${n.toLocaleString("en")} shadows` },
  { id: "chests", stat: "chests", n: 5, gold: 40, text: (n) => `Open ${n} chests` },
  { id: "bosses", stat: "bosses", n: 2, gold: 50, text: (n) => `Defeat ${n} bosses` },
  { id: "time", stat: "time", n: 480, gold: 40, best: true, text: (n) => `Last ${min(n)} in one run` },
  { id: "level", stat: "level", n: 25, gold: 40, best: true, text: (n) => `Reach level ${n} in one run` },
  { id: "awake", stat: "awake", n: 1, gold: 50, text: () => "Evolve a weapon" },
  { id: "casts", stat: "casts", n: 12, gold: 30, text: (n) => `Use your Lantern skill ${n} times` },
  { id: "coins", stat: "coins", n: 40, gold: 30, text: (n) => `Pick up ${n} ember coins` },
  { id: "shrines", stat: "shrines", n: 2, gold: 40, text: (n) => `Light ${n} shrines` },
  { id: "shadow", stat: "shadow", n: 15000, gold: 50, best: true, text: (n) => `Deal ${n.toLocaleString("en")} damage in one Long Shadow` },
  { id: "keeper", stat: "time", n: 300, gold: 50, best: true, keeper: true, text: (n, k) => `Last ${min(n)} with ${k}` },
];

export const WEEKLY: TaskDef[] = [
  { id: "w-kills", stat: "kills", n: 12000, gold: 300, text: (n) => `Defeat ${n.toLocaleString("en")} shadows` },
  { id: "w-bosses", stat: "bosses", n: 15, gold: 300, text: (n) => `Defeat ${n} bosses` },
  { id: "w-dawns", stat: "dawn", n: 3, gold: 300, text: (n) => `See ${n} dawns` },
  { id: "w-chests", stat: "chests", n: 40, gold: 300, text: (n) => `Open ${n} chests` },
  { id: "w-awake", stat: "awake", n: 8, gold: 300, text: (n) => `Evolve ${n} weapons` },
  { id: "w-shadow", stat: "shadow", n: 40000, gold: 300, best: true, text: (n) => `Deal ${n.toLocaleString("en")} damage in one Long Shadow` },
];

/** One rolled task and how far it has come. */
export interface Task {
  id: string;
  /** Set for a keeper task. */
  k?: KeeperId;
  prog: number;
  paid: boolean;
}

/** The tasks for one day or one week. */
export interface TaskSet {
  key: string;
  list: Task[];
}

export const DAILY_N = 3;

/** The ISO week of a date in UTC, such as "2026-W51". Weeks start on Monday. */
export function isoWeek(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay() || 7;
  // The Thursday of this week decides the year the week belongs to.
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const y = d.getUTCFullYear();
  const week = Math.ceil(((d.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(week).padStart(2, "0")}`;
}

/** The three daily tasks for a day key, the same on every device. */
export function rollDaily(day: string): TaskSet {
  const r = new Rand(hashString(`lantern-night:tasks:${day}`));
  const pool = [...DAILY];
  const list: Task[] = [];
  while (list.length < DAILY_N && pool.length) {
    const def = pool.splice(Math.floor(r.next() * pool.length), 1)[0]!;
    list.push({ id: def.id, ...(def.keeper ? { k: r.pick(KEEPERS).id } : {}), prog: 0, paid: false });
  }
  return { key: day, list };
}

export function rollWeekly(week: string): TaskSet {
  const r = new Rand(hashString(`lantern-night:week:${week}`));
  return { key: week, list: [{ id: r.pick(WEEKLY).id, prog: 0, paid: false }] };
}

export function taskDef(id: string): TaskDef | undefined {
  return DAILY.find((d) => d.id === id) ?? WEEKLY.find((d) => d.id === id);
}

export function taskText(t: Task): string {
  const d = taskDef(t.id);
  if (!d) return t.id;
  return d.text(d.n, t.k ? KEEPERS.find((k) => k.id === t.k)?.name : undefined);
}

/** Only a well-formed set for the right key survives a load; anything else rolls fresh. */
export function cleanSet(v: unknown, key: string, roll: (key: string) => TaskSet): TaskSet {
  if (!v || typeof v !== "object") return roll(key);
  const s = v as Partial<TaskSet>;
  if (s.key !== key || !Array.isArray(s.list)) return roll(key);
  const fresh = roll(key);
  // The set must still be the one this key rolls: an older build may have had other tasks.
  const ok = fresh.list.every((t, i) => {
    const o = s.list![i] as Partial<Task> | undefined;
    return !!o && o.id === t.id && o.k === t.k && typeof o.prog === "number" && Number.isFinite(o.prog) && o.prog >= 0 && typeof o.paid === "boolean";
  });
  if (!ok || s.list.length !== fresh.list.length) return fresh;
  return { key, list: fresh.list.map((t, i) => ({ ...t, prog: s.list![i]!.prog, paid: s.list![i]!.paid })) };
}

/** What a finished run counts toward the tasks. */
export function runFacts(w: World): RunFacts {
  const shadow = w.mode === "shadow";
  return {
    kills: w.kills,
    chests: w.chests,
    bosses: w.bosses,
    time: shadow ? 0 : Math.max(0, w.t - w.t0),
    level: shadow ? 0 : w.level,
    awake: w.awake.length,
    casts: w.sk?.n ?? 0,
    coins: w.coins ?? 0,
    shrines: w.om?.lit ?? 0,
    shadow: shadow ? Math.floor(w.dmg ?? 0) : 0,
    dawn: w.dawn ? 1 : 0,
    keeper: w.keeper,
  };
}

/** A task that just got done, with what it paid. */
export interface Done {
  text: string;
  gold: number;
}

/** Adds a run to one set and returns the tasks it finished. Paid tasks stay paid. */
export function advance(set: TaskSet, f: RunFacts): Done[] {
  const done: Done[] = [];
  for (const t of set.list) {
    const d = taskDef(t.id);
    if (!d || t.paid) continue;
    if (t.k && t.k !== f.keeper) continue;
    const v = f[d.stat];
    t.prog = d.best ? Math.max(t.prog, v) : t.prog + v;
    if (t.prog >= d.n) {
      t.prog = d.n;
      t.paid = true;
      done.push({ text: taskText(t), gold: d.gold });
    }
  }
  return done;
}

/** The day and week keys right now. */
export function taskKeys(now = new Date()): { day: string; week: string } {
  return { day: todayKey(now), week: isoWeek(now) };
}

/** Time left until the daily tasks roll over (UTC midnight), or the weekly one (Monday, UTC). */
export function untilReset(now = new Date(), weekly = false): string {
  const days = weekly ? 7 - ((now.getUTCDay() + 6) % 7) : 1;
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days);
  const m = Math.max(1, Math.ceil((next - now.getTime()) / 60000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  if (d) return `${d} ${d === 1 ? "day" : "days"} ${h} h`;
  return h ? `${h} h ${m % 60} min` : `${m} min`;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** "340/1,200", "3:20/8:00", or "Done" for the panel. */
export function progText(t: Task): string {
  const d = taskDef(t.id);
  if (!d) return "";
  if (t.paid) return `Done, +${d.gold} gold`;
  const f = d.stat === "time" ? clock : (n: number) => Math.floor(n).toLocaleString("en");
  return `${f(t.prog)}/${f(d.n)}${d.best ? " (best run)" : ""} · ${d.gold} gold`;
}

/** Adds a finished run to today's and this week's tasks; returns what it finished. */
export function settle(day: TaskSet, week: TaskSet, f: RunFacts): { done: Done[]; gold: number } {
  const done = [...advance(day, f), ...advance(week, f)];
  return { done, gold: done.reduce((a, d) => a + d.gold, 0) };
}
