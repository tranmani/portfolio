import type { TrinketId } from "./trinkets";

/**
 * What the long-term layers keep (gap plan section 8). It is stored beside the
 * profile, not in it (meta.ts), so a page from before a layer cannot erase it.
 * Later layers add their fields here.
 */
export interface Depth {
  /** Shards, from stage chests and bosses at difficulty 3 and up: they buy starred trinket ranks. */
  shards: number;
  /**
   * Stars bought per trinket, 1 or 2: rank 4 or 5 once its gold ranks are done (loadout.ts).
   * An id this page does not know (a trinket from a newer page) is kept as it is, so saving
   * here never erases it; only known trinkets are ever looked up.
   */
  stars: Partial<Record<TrinketId, number>>;
  /** Stages whose chest was opened, as "night:moon" keys (stages.ts). */
  chests: string[];
  /**
   * Meadow stages an old save won before the lanterns recorded wins, worked
   * out once when the stage map first loads the save and kept from then on, so
   * a later win elsewhere cannot take the proof away (stages.ts). Null until then.
   */
  old: string[] | null;
}

const STAGE_KEY = /^\d{1,2}:\d{1,2}$/;
const STAR_ID = /^[a-z][a-z0-9]{0,23}$/;

/** Only well-formed values survive a load; a missing record is a fresh one. */
export function cleanDepth(v: unknown): Depth {
  const o = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const n = o.shards;
  const keys = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((k): k is string => typeof k === "string" && STAGE_KEY.test(k)))] : []);
  const st = o.stars && typeof o.stars === "object" && !Array.isArray(o.stars) ? (o.stars as Record<string, unknown>) : {};
  const stars: Record<string, number> = {};
  for (const [id, s] of Object.entries(st)) if (STAR_ID.test(id) && (s === 1 || s === 2)) stars[id] = s;
  return {
    shards: typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0,
    stars,
    chests: keys(o.chests),
    old: Array.isArray(o.old) ? keys(o.old) : null,
  };
}
