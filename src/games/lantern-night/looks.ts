import type { KeeperId } from "./content";
import { calFlames, CAL_FLAMES } from "./calendar";
import { FLAMES, flameById, type Flame, type FlameId } from "./flames";
import { FLAME_LEVELS, flamesAt, progressOf } from "./mastery";
import type { Meta } from "./meta";
import { SEASON_FLAMES } from "./season";

/**
 * Looks (gap plan L6): the flame a keeper wears colours its lantern and the warm
 * core of its light. Purely visual: no flame changes a number in a run.
 */
export const DEFAULT_FLAME: FlameId = "lamp";

/** Every flame this keeper may wear: Lamplight, its mastery flames, and the calendar and season flames every keeper shares. */
export function openFlames(meta: Pick<Meta, "mxp" | "depth">, keeper: KeeperId): FlameId[] {
  const own = flamesAt(progressOf(meta.mxp[keeper] ?? 0).level);
  const shared = [...calFlames(meta.depth.cal.lamps), ...meta.depth.sflames.filter((f): f is FlameId => !!flameById(f))];
  return [...new Set<FlameId>([DEFAULT_FLAME, ...own, ...shared])];
}

/** The flame a keeper wears: its choice while that flame is open to it, else Lamplight. */
export function wornFlame(meta: Pick<Meta, "mxp" | "depth">, keeper: KeeperId): Flame {
  const id = meta.depth.worn[keeper];
  return flameById(id && openFlames(meta, keeper).includes(id as FlameId) ? id : DEFAULT_FLAME)!;
}

/** Puts a flame on a keeper, in memory only. Lamplight is stored as no choice. False when the flame is not open to it. */
export function wearFlame(meta: Pick<Meta, "mxp" | "depth">, keeper: KeeperId, id: FlameId): boolean {
  if (!openFlames(meta, keeper).includes(id)) return false;
  const worn = { ...meta.depth.worn };
  if (id === DEFAULT_FLAME) delete worn[keeper];
  else worn[keeper] = id;
  meta.depth.worn = worn;
  return true;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** How a flame that is not open yet is opened, in a few words. */
export function flameSource(id: FlameId): string {
  const lv = FLAME_LEVELS.find(([, f]) => f === id);
  if (lv) return `this hero's mastery level ${lv[0]}`;
  const c = CAL_FLAMES.indexOf(id);
  if (c >= 0) return `the lantern calendar, ${28 * (c + 1)} days played`;
  const s = SEASON_FLAMES.indexOf(id);
  if (s >= 0) return `tier 15 of a ${MONTHS[s]} or ${MONTHS[s + SEASON_FLAMES.length]} season`;
  return "";
}

/** Every flame in the order the chooser lists them. */
export const ALL_FLAMES: readonly FlameId[] = FLAMES.map((f) => f.id);

/** The warm core of the light in a flame's colour, as faint as the night's own warm tint. */
export function flameTint(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},0.2)`;
}
