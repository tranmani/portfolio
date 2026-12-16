/**
 * What the long-term layers keep (gap plan section 8). It is stored beside the
 * profile, not in it (meta.ts), so a page from before a layer cannot erase it.
 * Later layers add their fields here.
 */
export interface Depth {
  /** Shards, from stage chests: they buy starred trinket ranks. */
  shards: number;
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

/** Only well-formed values survive a load; a missing record is a fresh one. */
export function cleanDepth(v: unknown): Depth {
  const o = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const n = o.shards;
  const keys = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((k): k is string => typeof k === "string" && STAGE_KEY.test(k)))] : []);
  return {
    shards: typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0,
    chests: keys(o.chests),
    old: Array.isArray(o.old) ? keys(o.old) : null,
  };
}
