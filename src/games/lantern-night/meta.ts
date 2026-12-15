import { load, save } from "../core/store";
import { KEEPERS, MAX_MOON, type KeeperId, type WorkId } from "./content";
import type { World } from "./world";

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
  shop: Partial<Record<WorkId, number>>;
  /** Milestone lanterns lit, a bit mask per "night:moon" (nights.ts). */
  miles: Record<string, number>;
  /**
   * Night 1 counts as won: the save is from before the Nights and some keeper
   * had already seen a dawn. Set once, when such a save is first loaded.
   */
  night1: boolean;
}

const KEY = "lantern-night:meta";

export function loadMeta(): Meta {
  const m = load<Partial<Meta>>(KEY, {});
  return {
    moon: typeof m.moon === "number" ? Math.max(0, Math.min(MAX_MOON, m.moon)) : 0,
    dawns: m.dawns ?? {},
    feats: Array.isArray(m.feats) ? m.feats : [],
    codex: m.codex ?? {},
    met: Array.isArray(m.met) ? m.met.filter((k): k is string => typeof k === "string") : [],
    bestTime: m.bestTime ?? 0,
    embers: typeof m.embers === "number" && m.embers >= 0 ? Math.floor(m.embers) : 0,
    shop: m.shop && typeof m.shop === "object" ? m.shop : {},
    miles: cleanMiles(m.miles),
    night1: m.night1 === true || (m.miles === undefined && Object.values(m.dawns ?? {}).some((v) => typeof v === "number" && v > 0)),
  };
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

export function storeMeta(meta: Meta): void {
  save(KEY, meta);
}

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
  give("full", Object.keys(w.weapons).length >= 5 && Object.keys(w.charms).length >= 5);
  give("endless30", w.mode === "endless" && w.t - w.t0 >= 1800);
  give("nowind", w.dawn && !w.windUsed && !w.lampUsed);
  give("untouched", (w.mode === "dusk" || w.mode === "daily" || w.mode === "shadow") && w.t >= 180 && (w.firstHurt < 0 || w.firstHurt >= 180));
  give("lvl50", w.level >= 50);
  give("chests", w.chests >= 8);
  give("shrines", (w.om?.lit ?? 0) >= 3);
  give("moth", (w.om?.moths ?? 0) >= 1);
  return got;
}
