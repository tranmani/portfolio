import { load, save } from "../core/store";
import { KEEPERS, MAX_MOON, type KeeperId, type WorkId } from "./content";
import type { World } from "./world";
import { weaponSlots } from "./constellations";
import { FORKS, type ForkId, type Path } from "./workshop";
import { TRINKETS, TRINKET_MAX, type TrinketId } from "./trinkets";
import { isPal, type PalId } from "./pals";
import { cleanSet, rollDaily, rollWeekly, taskKeys, type TaskSet } from "./tasks";
import { mileKey, milestones, type MileGain } from "./nights";
import { cleanXp } from "./mastery";
import { cleanDepth, type Depth } from "./depth";
import { oldMeadowWins } from "./stages";

/** What Lantern Night remembers between runs on this device. */
export interface Meta {
  moon: number;
  dawns: Partial<Record<KeeperId, number>>;
  feats: string[];
  codex: Partial<Record<string, number>>;
  /** Bosses met that no run could kill (the Long Shadow's Eclipse), so the Bestiary still opens their entry. */
  met: string[];
  bestTime: number;
  /** Embers to spend in the Lantern Workshop, and the ranks already bought. */
  embers: number;
  shop: Partial<Record<WorkId | ForkId, number>>;
  /** The path each forked workshop row took at rank 3 (workshop.ts). */
  forks: Partial<Record<ForkId, Path>>;
  /** Trinket ranks bought past the first (trinkets.ts); a won trinket is rank 1. */
  trk: Partial<Record<TrinketId, number>>;
  /** Trinkets worn into runs, in the order put on. */
  worn: TrinketId[];
  /** Won trinkets the player has already seen in the Trinkets panel. */
  seenT: TrinketId[];
  /** The companion taken into runs (companions.ts), or null for none. */
  pal: PalId | null;
  /** Won companions the player has already seen in the Companion panel. */
  seenP: PalId[];
  /** Today's tasks and this week's task (tasks.ts). */
  tasks: TaskSet;
  week: TaskSet;
  /** Milestone lanterns lit, a bit mask per "night:moon" (nights.ts). */
  miles: Record<string, number>;
  /**
   * Night 1 counts as won: the save is from before the Nights and some keeper
   * had already seen a dawn. Set once, when such a save is first loaded.
   */
  night1: boolean;
  /** Mastery XP per keeper (mastery.ts). */
  mxp: Partial<Record<KeeperId, number>>;
  /** Shards, stage chests and the later long-term layers (depth.ts). */
  depth: Depth;
}

const KEY = "lantern-night:meta";
/**
 * Records kept beside the profile, not in it: a page from before them rewrites
 * the whole profile without fields it does not know, which would erase them.
 * Such a page never touches these keys. Each is written only when it changed
 * here, merged over the stored copy, so fields a newer page added survive.
 */
const SIDES = { mxp: "lantern-night:mastery", depth: "lantern-night:depth" } as const;
type Side = keyof typeof SIDES;
const SIDE_IDS = Object.keys(SIDES) as Side[];
/** Each record as this tab last read or wrote it, cleaned: a save that did not change it leaves it alone. */
const lastSide: Record<Side, string> = { mxp: "{}", depth: "{}" };
/** Each record as it stands in storage after this tab's last read or write, for the stamp. */
const storedSide: Record<Side, unknown> = { mxp: {}, depth: {} };
const loadSides = (): Record<Side, unknown> => ({ mxp: load<unknown>(SIDES.mxp, {}), depth: load<unknown>(SIDES.depth, {}) });
const asObj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** The stored profile and side records as one string, to spot a write from another tab. */
const stamp = (m: unknown, sides: Record<Side, unknown>): string => JSON.stringify([m, ...SIDE_IDS.map((s) => sides[s])]);

export function loadMeta(now = new Date()): Meta {
  const m = load<Partial<Meta>>(KEY, {});
  const raw = loadSides();
  lastJson = stamp(m, raw);
  Object.assign(storedSide, raw);
  const mxp = cleanXp(raw.mxp, KEEPERS.map((k) => k.id));
  const depth = cleanDepth(raw.depth);
  // The cleaned records, so a stored copy in another key order never counts as a change.
  lastSide.mxp = JSON.stringify(mxp);
  lastSide.depth = JSON.stringify(depth);
  const keys = taskKeys(now);
  const meta: Meta = {
    moon: typeof m.moon === "number" ? Math.max(0, Math.min(MAX_MOON, m.moon)) : 0,
    dawns: m.dawns ?? {},
    feats: Array.isArray(m.feats) ? m.feats : [],
    codex: m.codex ?? {},
    met: Array.isArray(m.met) ? m.met.filter((k): k is string => typeof k === "string") : [],
    bestTime: m.bestTime ?? 0,
    embers: typeof m.embers === "number" && m.embers >= 0 ? Math.floor(m.embers) : 0,
    shop: m.shop && typeof m.shop === "object" ? m.shop : {},
    forks: cleanForks(m.forks),
    trk: cleanRanks(m.trk),
    worn: trinketIds(m.worn),
    seenT: trinketIds(m.seenT),
    pal: isPal(m.pal) ? m.pal : null,
    seenP: Array.isArray(m.seenP) ? [...new Set(m.seenP.filter(isPal))] : [],
    tasks: cleanSet(m.tasks, keys.day, rollDaily),
    week: cleanSet(m.week, keys.week, rollWeekly),
    miles: cleanMiles(m.miles),
    mxp,
    depth,
    night1: m.night1 === true || (m.miles === undefined && Object.values(m.dawns ?? {}).some((v) => typeof v === "number" && v > 0)),
  };
  // Worked out once and kept: the next save stores it, since lastSide still holds the record without it.
  // An empty answer is not stored, so an ordinary save never waits on it: later wins can only shrink
  // the answer, so working it out again gives the same empty list.
  if (depth.old === null) {
    depth.old = oldMeadowWins(meta);
    if (!depth.old.length) lastSide.depth = JSON.stringify(depth);
  }
  return meta;
}

const isTrinket = (v: unknown): v is TrinketId => typeof v === "string" && TRINKETS.some((t) => t.id === v);

/** Known trinket ids, each once. */
function trinketIds(v: unknown): TrinketId[] {
  return Array.isArray(v) ? [...new Set(v.filter(isTrinket))] : [];
}

function cleanRanks(v: unknown): Partial<Record<TrinketId, number>> {
  const out: Partial<Record<TrinketId, number>> = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
    if (isTrinket(k) && typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= TRINKET_MAX) out[k] = n;
  }
  return out;
}

function cleanForks(v: unknown): Partial<Record<ForkId, Path>> {
  const out: Partial<Record<ForkId, Path>> = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  const o = v as Record<string, unknown>;
  for (const f of FORKS) if (o[f.id] === "a" || o[f.id] === "b") out[f.id] = o[f.id] as Path;
  return out;
}

/**
 * Rolls the tasks over when the day or week changed while the page stayed
 * open. Returns true when it did, so the caller can store the meta.
 */
export function freshTasks(meta: Meta, now = new Date()): boolean {
  const keys = taskKeys(now);
  let changed = false;
  if (meta.tasks.key !== keys.day) {
    meta.tasks = rollDaily(keys.day);
    changed = true;
  }
  if (meta.week.key !== keys.week) {
    meta.week = rollWeekly(keys.week);
    changed = true;
  }
  return changed;
}

/** Only well-formed "night:moon" keys with a small bit mask survive a load. */
function cleanMiles(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
    if (/^\d{1,2}:\d{1,2}$/.test(k) && typeof n === "number" && Number.isInteger(n) && n > 0 && n < 8) out[k] = n;
  }
  return out;
}

/** False when storage refused the save (full): nothing new was kept, and the caller may take a reward back. */
export function storeMeta(meta: Meta): boolean {
  const { mxp, depth, ...rest } = meta;
  const now: Record<Side, object> = { mxp, depth };
  // A side record is written only when it changed here, so a gold or gear save never puts back XP or
  // chests another tab has since added.
  const changed = SIDE_IDS.filter((s) => JSON.stringify(now[s]) !== lastSide[s]);
  // A reward and its gold land together or not at all: if any write fails (storage full), the ones
  // before it are taken back, so nothing pays twice or goes unpaid. The tab keeps it all in memory and
  // the next save tries again, unless the caller takes the reward back. The profile goes first: another
  // tab reading between the writes then sees the gold before the chest or level that paid it, and
  // cannot save the old balance over a reward already marked as paid.
  const oldProfile = changed.length ? load<unknown>(KEY, {}) : undefined;
  if (!save(KEY, rest)) return false;
  const done: [Side, unknown, unknown][] = [];
  const undo = () => {
    for (const [s, prev] of done) save(SIDES[s], prev);
    save(KEY, oldProfile);
    return false;
  };
  for (const s of changed) {
    const prev = load<unknown>(SIDES[s], {});
    const next = { ...asObj(prev), ...now[s] };
    if (!save(SIDES[s], next)) return undo();
    done.push([s, prev, next]);
  }
  for (const [s, , next] of done) {
    storedSide[s] = next;
    lastSide[s] = JSON.stringify(now[s]);
  }
  // Stamped with the records as stored, which keep their own key order when this save left them alone.
  lastJson = stamp(rest, storedSide);
  return true;
}

/** The profile as this tab last read or wrote it, to spot a newer one from another tab. */
let lastJson = "";

/**
 * Takes the stored profile if another tab wrote it since this tab last read or
 * wrote it. Called right before a purchase or a payout, so the change builds on
 * the newest gold and progress even when the other tab's storage event has not
 * arrived yet. True when the profile changed.
 */
export function syncMeta(meta: Meta): boolean {
  if (stamp(load<unknown>(KEY, {}), loadSides()) === lastJson) return false;
  Object.assign(meta, loadMeta());
  rev++;
  return true;
}

/**
 * Keeps this tab's profile in step with saves made in another tab. The other
 * tab's copy is newer, so this one takes it at once; a later purchase, menu
 * visit or run's end here then builds on it instead of writing an older copy
 * over newer gold, gear or task progress. The object is refreshed in place,
 * because the menus and the run hold it by reference.
 */
export function followOtherTabs(meta: Meta): void {
  if (typeof window === "undefined") return;
  window.addEventListener("storage", (e) => {
    // A null key means the whole store was cleared.
    if (e.key !== null && ![KEY, ...Object.values(SIDES)].some((k) => e.key!.endsWith(`:${k}`))) return;
    syncMeta(meta);
  });
}

let rev = 0;
/**
 * Counts the profiles taken from other tabs. A panel notes it when drawn; a
 * purchase made from a panel drawn before the latest one is stale (its rank
 * and price may have changed), so the panel is redrawn instead of charging.
 */
export const metaRev = (): number => rev;

/** Marks every achievement this run has now earned, and returns the ids that are new. */
export function unlockFeats(meta: Meta, w: World): string[] {
  const got: string[] = [];
  const give = (id: string, ok: boolean) => {
    if (ok && !meta.feats.includes(id)) {
      meta.feats.push(id);
      got.push(id);
    }
  };
  give("dawn", w.dawn);
  give("allkeepers", KEEPERS.every((k) => (meta.dawns[k.id] ?? 0) > 0));
  give("moon5", w.dawn && w.moon >= 5);
  give("moon10", w.dawn && w.moon >= 10);
  give("k1000", w.kills >= 1000);
  give("k5000", w.kills >= 5000);
  give("awake", w.awake.length >= 1);
  give("awake3", w.awake.length >= 3);
  give("star", !!w.star);
  give("throne", w.dawn && w.mode === "dusk" && w.night === 6);
  // A constellation fills one slot with two weapons, so slots are counted, not weapons.
  give("full", weaponSlots(w) >= 5 && Object.keys(w.charms).length >= 5);
  give("endless30", w.mode === "endless" && w.t - w.t0 >= 1800);
  // The Candle Stub's save counts as a revive too.
  give("nowind", w.dawn && !w.windUsed && !w.lampUsed && !w.stubUsed);
  give("untouched", (w.mode === "dusk" || w.mode === "daily" || w.mode === "weekly" || w.mode === "shadow") && w.t >= 180 && (w.firstHurt < 0 || w.firstHurt >= 180));
  give("lvl50", w.level >= 50);
  give("chests", w.chests >= 8);
  give("shrines", (w.om?.lit ?? 0) >= 3);
  give("moth", (w.om?.moths ?? 0) >= 1);
  return got;
}

/**
 * Survival's milestone lanterns: gold the first time a run on a Night reaches
 * 5 minutes, 10 minutes and the win, at each difficulty. Called at the win and
 * again at the end; a lantern already lit pays nothing twice.
 */
export function lightLanterns(meta: Meta, ww: World): MileGain[] {
  if (ww.mode !== "dusk") return [];
  const key = mileKey(ww.night ?? 1, ww.moon);
  const r = milestones(meta.miles[key] ?? 0, ww.moon, ww.t, ww.dawn);
  if (!r.got.length) return [];
  meta.miles[key] = r.mask;
  meta.embers += r.got.reduce((a, g) => a + g.embers, 0);
  return r.got;
}

export const lanternText = (got: MileGain[]) => got.map((g) => `${g.label} +${g.embers} gold`).join(", ");
