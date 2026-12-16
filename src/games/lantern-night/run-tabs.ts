import { load, save } from "../core/store";
import type { RunMode, World } from "./world";

/**
 * One run, one tab. A run carries an id in its save. When another tab saves or
 * clears a save with this tab's run id, that tab now plays the run, so this tab
 * stops it and never banks its gold or task progress a second time. A different
 * run in another tab is left alone.
 */

/**
 * The first rules generation whose Daily and Weekly runs save to the race slots. A page from
 * before it would read such a run, play it by its own older rules and still post it under
 * the newer generation.
 */
export const RACE_SLOT_GEN = 9;

/**
 * The first rules generation whose Survival and Endless runs save to slots of their own. A
 * page from before it cannot resume such a run (it lacks the mastery stat), so it must not
 * start a run over it either.
 */
export const MASTERY_SLOT_GEN = 10;

/**
 * The first rules generation whose Survival and Endless runs can carry starred trinkets, and
 * so save to slots of their own again: a page on generation 10 would resume such a run
 * without the starred parts, and must not start a run over it either.
 */
export const STAR_SLOT_GEN = 11;

/**
 * The first rules generation whose Survival and Endless runs open fuller and level faster
 * (enemies.ts PACE_GEN), and so save to slots of their own once more: a page on generation
 * 11 would replay such a run at the old pace, and must not start a run over it either.
 */
export const PACE_SLOT_GEN = 12;

/**
 * The first rules generation whose Survival and Endless shadows are tougher (enemies.ts
 * TOUGH_GEN), with slots of their own again: a page on generation 12 would replay such a
 * run with the old health, and must not start a run over it either.
 */
export const TOUGH_SLOT_GEN = 13;

/**
 * The save slots of one game. Weekly runs keep a slot of their own, which a page from before
 * the Weekly never reads or overwrites; Nights 4 to 6 likewise, as a page from before them
 * would read the run as Night 1 and save over it. Daily and Weekly runs from generation 9 on
 * keep race slots of their own, which no older page reads, and Survival and Endless runs
 * from generation 10 on likewise, and again from generations 11, 12 and 13.
 */
export function saveSlots(game: string): { all: string[]; of: (m: RunMode, night?: number, gen?: number) => string } {
  const main = `save:${game}`;
  const weekly = `save-weekly:${game}`;
  const late = `save-late:${game}`;
  // One slot each, so a Daily in one tab and a Weekly in another never save over each other.
  const daily9 = `save-race-daily:${game}`;
  const weekly9 = `save-race-weekly:${game}`;
  const main10 = `save-g10:${game}`;
  const late10 = `save-g10-late:${game}`;
  const main11 = `save-g11:${game}`;
  const late11 = `save-g11-late:${game}`;
  const main12 = `save-g12:${game}`;
  const late12 = `save-g12-late:${game}`;
  const main13 = `save-g13:${game}`;
  const late13 = `save-g13-late:${game}`;
  const of = (m: RunMode, night = 1, gen = 0): string => {
    if (m === "daily" && gen >= RACE_SLOT_GEN) return daily9;
    if (m === "weekly" && gen >= RACE_SLOT_GEN) return weekly9;
    if (m !== "weekly" && gen >= TOUGH_SLOT_GEN) return night > 3 ? late13 : main13;
    if (m !== "weekly" && gen >= PACE_SLOT_GEN) return night > 3 ? late12 : main12;
    if (m !== "weekly" && gen >= STAR_SLOT_GEN) return night > 3 ? late11 : main11;
    if (m !== "weekly" && gen >= MASTERY_SLOT_GEN) return night > 3 ? late10 : main10;
    return m === "weekly" ? weekly : night > 3 ? late : main;
  };
  return { all: [main, weekly, late, daily9, weekly9, main10, late10, main11, late11, main12, late12, main13, late13], of };
}

/** When a slot was last marked replaced. Kept beside the slot, so a newer run saving there later keeps it. */
const markKey = (slot: string): string => `${slot}:replaced`;

/** Marks a slot's run replaced by a run started elsewhere, so it never comes back as Continue. */
export function markReplaced(slot: string, at: number): void {
  save(slot, { replaced: at });
  save(markKey(slot), at);
}

/**
 * True when another tab marked this slot replaced since the given time: a run started there took
 * its place, so a run still open here plays on but never saves itself back over the newer one.
 */
export function replacedSince(slot: string, since: number): boolean {
  const at = load<unknown>(markKey(slot), 0);
  return typeof at === "number" && at >= since;
}

export const newRunId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** A save from before run ids: every tab derives the same id from the same save. */
export const legacyRunId = (w: World): string => `old:${w.mode}:${w.keeper}:${w.rs}:${w.t}`;

const idOf = (raw: string | null): string | undefined => {
  try {
    return raw ? (JSON.parse(raw) as { id?: string } | null)?.id : undefined;
  } catch {
    return undefined;
  }
};

/** True when a storage change in another tab saved or cleared the run with this id. */
export function touchesRun(saveKey: string, id: string | null, e: { key: string | null; newValue: string | null; oldValue: string | null }): boolean {
  if (!id || !e.key?.endsWith(`:${saveKey}`)) return false;
  // Saved by the other tab, or cleared there when it finished this run. A
  // different run replacing the slot (old value this run's) leaves it alone.
  return idOf(e.newValue) === id || (e.newValue === null && idOf(e.oldValue) === id);
}

/** The id of a save; old saves derive one (legacyRunId). */
export const savedId = (s: { id?: string; w: World }): string => s.id ?? legacyRunId(s.w);

/**
 * live: the id of the run this tab is playing, or null when none is live.
 * stop: halts the run here and tells the player where it went.
 */
export function followRunTabs(saveKeys: readonly string[], live: () => string | null, stop: () => void): void {
  if (typeof window === "undefined") return;
  window.addEventListener("storage", (e) => {
    if (saveKeys.some((k) => touchesRun(k, live(), e))) stop();
  });
}
