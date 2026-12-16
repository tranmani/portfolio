import { MAX_MOON } from "./content";
import { MILE_WIN, NIGHTS, mileKey, nightsOpen } from "./nights";
import type { Meta } from "./meta";
import type { World } from "./world";

/**
 * The ladder as a campaign (gap plan L2). Every Night at every difficulty is a
 * stage: 6 Nights by 11 difficulties, 66 stages. A stage's stars are its three
 * milestone lanterns (5 minutes, 10 minutes, the win), which the profile already
 * keeps. The first win of a stage readies its chest, which the player opens on
 * the stage map: gold that grows with the Night and the difficulty, and shards
 * from difficulty 3 up. A chest pays once; stages won before the map existed
 * have their chests waiting too.
 *
 * Saves from before the lanterns (night1) recorded no win on any stage. A
 * Survival win at the highest difficulty unlocked raises it by one, so every
 * difficulty below it was won on some Night; a difficulty with no recorded win
 * on any Night was won before the lanterns, when the Meadow was the only Night.
 * The top difficulty raises nothing, but its win earns the "moon10" feat, and
 * only Survival runs at difficulty 10. meta.ts works this out once and keeps it
 * in depth.old.
 */
type Progress = Pick<Meta, "miles" | "depth">;

/** The Meadow stages an old save's difficulty unlock proves it won: "1:moon" keys. Empty for a newer save. */
export function oldMeadowWins(meta: Pick<Meta, "miles" | "moon" | "night1" | "feats">): string[] {
  if (!meta.night1) return [];
  const out: string[] = [];
  const top = meta.feats.includes("moon10") ? MAX_MOON + 1 : meta.moon;
  for (let m = 0; m < top; m++) if (!NIGHTS.some((d) => (meta.miles[mileKey(d.n, m)] ?? 0) & MILE_WIN)) out.push(mileKey(1, m));
  return out;
}

/** Whether a stage was won: its lantern, or for an old save a Meadow win recorded in depth.old. */
function stageWon(meta: Progress, night: number, moon: number): boolean {
  const key = mileKey(night, moon);
  return !!((meta.miles[key] ?? 0) & MILE_WIN) || !!meta.depth.old?.includes(key);
}

export const STAGE_COUNT = NIGHTS.length * (MAX_MOON + 1);
/** The first difficulty whose chests hold shards. */
export const SHARD_MOON = 3;

export interface Loot {
  gold: number;
  shards: number;
}

/** A stage chest's contents: 35 gold for the Meadow at Normal, up to 235 gold and 9 shards for the Dark Throne at 10. */
export function stageChest(night: number, moon: number): Loot {
  return { gold: 25 + 10 * night + 15 * moon, shards: moon >= SHARD_MOON ? moon - 1 : 0 };
}

/** Every chest together, for the plan and the tests. */
export function allChests(): Loot {
  const sum = { gold: 0, shards: 0 };
  for (const d of NIGHTS) for (let m = 0; m <= MAX_MOON; m++) {
    const c = stageChest(d.n, m);
    sum.gold += c.gold;
    sum.shards += c.shards;
  }
  return sum;
}

/** Lanterns lit on a stage, 0 to 3. */
export function stageStars(miles: Record<string, number>, night: number, moon: number): number {
  const v = miles[mileKey(night, moon)] ?? 0;
  return (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1);
}

export type ChestState = "shut" | "ready" | "open";

/** shut: not won yet; ready: won, chest not opened; open: chest already opened. */
export function chestState(meta: Progress, night: number, moon: number): ChestState {
  const key = mileKey(night, moon);
  if (meta.depth.chests.includes(key)) return "open";
  return stageWon(meta, night, moon) ? "ready" : "shut";
}

/** Chests waiting to be opened, Night by Night and difficulty by difficulty. */
export function readyChests(meta: Progress): [number, number][] {
  const out: [number, number][] = [];
  for (const d of NIGHTS) for (let m = 0; m <= MAX_MOON; m++) if (chestState(meta, d.n, m) === "ready") out.push([d.n, m]);
  return out;
}

/** Opens a ready chest and pays it into the profile. Null when it is not ready (never won, or opened already). */
export function openChest(meta: Meta, night: number, moon: number): Loot | null {
  if (chestState(meta, night, moon) !== "ready") return null;
  const loot = stageChest(night, moon);
  meta.depth.chests.push(mileKey(night, moon));
  meta.embers += loot.gold;
  meta.depth.shards += loot.shards;
  return loot;
}

/** The map's totals: stars lit, chests opened, chests ready. */
export function stageTotals(meta: Progress): { stars: number; opened: number; ready: number } {
  let stars = 0;
  let opened = 0;
  let ready = 0;
  for (const d of NIGHTS) for (let m = 0; m <= MAX_MOON; m++) {
    stars += stageStars(meta.miles, d.n, m);
    const s = chestState(meta, d.n, m);
    if (s === "open") opened++;
    else if (s === "ready") ready++;
  }
  return { stars, opened, ready };
}

/** Stars lit on one Night, out of 33. */
export function nightStars(miles: Record<string, number>, night: number): number {
  let n = 0;
  for (let m = 0; m <= MAX_MOON; m++) n += stageStars(miles, night, m);
  return n;
}

export const diffLabel = (moon: number): string => (moon === 0 ? "Normal" : `difficulty ${moon}`);

/** The run's end line for a first win: its chest now waits on the map. Null for any other run. */
export function chestFact(meta: Progress, ww: World): [string, string] | null {
  // Every Survival Night runs as "dusk"; the Night itself is kept beside it, absent on the Meadow.
  const night = ww.night ?? 1;
  if (ww.mode !== "dusk" || !ww.dawn || chestState(meta, night, ww.moon) !== "ready") return null;
  const c = stageChest(night, ww.moon);
  return ["Stage chest", `Night ${night} at ${diffLabel(ww.moon)} cleared: its chest (${c.gold} gold${c.shards ? `, ${c.shards} shards` : ""}) waits on the stage map.`];
}

/** Nights a player can open on the map: the same as the Night list. */
export const mapNights = (meta: Pick<Meta, "miles" | "night1">): number => nightsOpen(meta.miles, meta.night1);

/** Bosses a run pays shards for: the three before dawn and the first two of overtime. */
export const SHARD_BOSSES = 5;

/** Shards one Survival boss pays at a difficulty: 1 from difficulty 3, 2 from 6, 3 from 9. */
export const bossShard = (moon: number): number => Math.floor(Math.max(0, moon) / SHARD_MOON);

/**
 * Pays a finished Survival run's boss shards into the profile and returns the
 * run's end line, or null when it pays none. Races, Endless and Long Shadow pay none.
 */
export function payBossShards(meta: Pick<Meta, "depth">, ww: World): [string, string] | null {
  const each = ww.mode === "dusk" ? bossShard(ww.moon) : 0;
  const felled = Math.min(SHARD_BOSSES, ww.bosses);
  if (!each || !felled) return null;
  const n = each * felled;
  meta.depth.shards += n;
  return ["Shards", `+${n} from ${felled} ${felled === 1 ? "boss" : "bosses"} (${meta.depth.shards} held). They buy starred trinket ranks.`];
}
