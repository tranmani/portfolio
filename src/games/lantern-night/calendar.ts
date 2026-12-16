import { todayKey } from "../core/rng";
import { flameById, type FlameId } from "./flames";
import type { Meta } from "./meta";

/**
 * The lantern calendar (gap plan L4). Every day with a finished run of a
 * minute or more lights the next of seven lamps. It counts days played, never
 * a streak: a missed day, or a missed month, costs nothing and nothing resets.
 * Days are UTC dates, the same days as the Daily.
 */
export const LAMPS = 7;
export const LAMP_MIN_SECONDS = 60;
/** Gold for lamps 1 to 7 of every loop: 800 a loop. */
export const LAMP_GOLD: readonly number[] = [40, 60, 80, 100, 120, 150, 250];
/** Shards for the seventh lamp of every loop. */
export const LAMP_SHARDS = 10;
/** Every fourth loop's seventh lamp opens a flame for every hero, in this order. */
export const FLAME_LOOP = 4;
export const CAL_FLAMES: readonly FlameId[] = ["dawn", "violet", "frost", "gold"];
/** Once every calendar flame is open, a flame loop's seventh lamp pays these shards on top instead. */
export const SPENT_FLAME_SHARDS = 20;

/** The calendar as stored in the depth record: the last UTC day that lit a lamp ("" for none) and the lamps lit in all. */
export interface Cal {
  day: string;
  lamps: number;
}

/** What one lamp paid. lamp: 1 to 7 within its loop; loop: 1 for the first seven days played. */
export interface Lamp {
  lamp: number;
  loop: number;
  gold: number;
  shards: number;
  flame?: FlameId;
}

/** The reward of the n-th lamp ever lit, counting from 1. */
export function lampReward(n: number): Lamp {
  const lamp = ((n - 1) % LAMPS) + 1;
  const loop = Math.ceil(n / LAMPS);
  const flameLoop = lamp === LAMPS && loop % FLAME_LOOP === 0;
  const flame = flameLoop ? CAL_FLAMES[loop / FLAME_LOOP - 1] : undefined;
  const shards = lamp === LAMPS ? LAMP_SHARDS + (flameLoop && !flame ? SPENT_FLAME_SHARDS : 0) : 0;
  return { lamp, loop, gold: LAMP_GOLD[lamp - 1], shards, ...(flame ? { flame } : {}) };
}

/** The calendar flames opened after this many lamps. */
export const calFlames = (lamps: number): FlameId[] => CAL_FLAMES.slice(0, Math.floor(lamps / (LAMPS * FLAME_LOOP)));

/**
 * Whether today's lamp is already lit. A stored day later than today (the
 * clock was moved back) counts as lit too, so turning the clock forward and
 * back again never lights extra lamps.
 */
export const litToday = (cal: Cal, today = todayKey()): boolean => cal.day !== "" && cal.day >= today;

/** Lamps lit in the loop the calendar shows: all seven on the day a loop is finished, then none until the next day played. */
export function litInLoop(cal: Cal, today = todayKey()): number {
  const r = cal.lamps % LAMPS;
  return r === 0 && cal.lamps > 0 && litToday(cal, today) ? LAMPS : r;
}

/** Lights today's lamp after a run of a minute or more, and pays it. Changes memory only; null when nothing was lit. */
export function lightLamp(meta: Pick<Meta, "embers" | "depth">, seconds: number, today = todayKey()): Lamp | null {
  const cal = meta.depth.cal;
  if (seconds < LAMP_MIN_SECONDS || litToday(cal, today)) return null;
  const r = lampReward(cal.lamps + 1);
  meta.depth.cal = { day: today, lamps: cal.lamps + 1 };
  meta.embers += r.gold;
  meta.depth.shards += r.shards;
  return r;
}

/** Takes a lamp back when it could not be saved, so the next run today lights it again. */
export function unlight(meta: Pick<Meta, "embers" | "depth">, before: Cal, r: Lamp): void {
  meta.depth.cal = before;
  meta.embers -= r.gold;
  meta.depth.shards -= r.shards;
}

/** The results line for a lamp; saved false when storage was full and the lamp was taken back. */
export function lampFact(r: Lamp | null, saved: boolean): [string, string] | null {
  if (!r) return null;
  if (!saved) return ["Lantern calendar", `Lamp ${r.lamp} was lit but not saved: your browser storage is full. Free some space, then finish another run today to light it.`];
  const pay = r.shards ? `+${r.gold} gold and ${r.shards} shards` : `+${r.gold} gold`;
  const flame = r.flame ? ` The ${flameById(r.flame)!.name} is open for every hero.` : "";
  const next = r.lamp === LAMPS ? "The next day you play starts a new loop." : `Lamp ${r.lamp + 1} lights on the next day you play.`;
  return ["Lantern calendar", `Lamp ${r.lamp} of ${LAMPS} lit: ${pay}.${flame} ${next}`];
}
