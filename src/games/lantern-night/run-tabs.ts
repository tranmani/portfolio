import { load, save } from "../core/store";
import type { RunMode, World } from "./world";

/**
 * One run, one tab. A run carries an id in its save. When another tab saves or
 * clears a save with this tab's run id, that tab now plays the run, so this tab
 * stops it and never banks its gold or task progress a second time. A different
 * run in another tab is left alone.
 */

/**
 * The save slots of one game. Weekly runs keep a slot of their own, which a page from before
 * the Weekly never reads or overwrites; Nights 4 to 6 likewise, as a page from before them
 * would read the run as Night 1 and save over it.
 */
export function saveSlots(game: string): { all: string[]; of: (m: RunMode, night?: number) => string } {
  const main = `save:${game}`;
  const weekly = `save-weekly:${game}`;
  const late = `save-late:${game}`;
  return { all: [main, weekly, late], of: (m, night = 1) => (m === "weekly" ? weekly : night > 3 ? late : main) };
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
