import type { TrinketId } from "./trinkets";
import type { Cal } from "./calendar";
import type { Season } from "./season";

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
  /** The lantern calendar: the last UTC day that lit a lamp, and the lamps lit in all (calendar.ts). */
  cal: Cal;
  /** This season's month and points (season.ts); an older month reads as a fresh season. */
  season: Season;
  /**
   * Flames opened by a season's fifteenth tier, for every keeper. An id this page
   * does not know (from a newer page) is kept, like the stars.
   */
  sflames: string[];
  /** Months whose season reached its last tier, as "YYYY-MM": each is a title. */
  titles: string[];
  /**
   * The flame each keeper wears (looks.ts), by keeper id. Lamplight is no entry. A flame
   * that is not open to the keeper is kept but not worn, so a newer page's choice survives.
   */
  worn: Record<string, string>;
}

const STAGE_KEY = /^\d{1,2}:\d{1,2}$/;
const STAR_ID = /^[a-z][a-z0-9]{0,23}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LAMPS = 100_000;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
/** A month's points past any real play: a broken save, not progress. */
const MAX_SEASON_PTS = 1_000_000;

/** Only well-formed values survive a load; a missing record is a fresh one. */
export function cleanDepth(v: unknown): Depth {
  const o = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const n = o.shards;
  const keys = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((k): k is string => typeof k === "string" && STAGE_KEY.test(k)))] : []);
  const st = o.stars && typeof o.stars === "object" && !Array.isArray(o.stars) ? (o.stars as Record<string, unknown>) : {};
  const stars: Record<string, number> = {};
  for (const [id, s] of Object.entries(st)) if (STAR_ID.test(id) && (s === 1 || s === 2)) stars[id] = s;
  const c = o.cal && typeof o.cal === "object" ? (o.cal as Record<string, unknown>) : {};
  // A count past any real play (about 270 years of days) is a broken save, not progress.
  const lamps = typeof c.lamps === "number" && c.lamps >= 0 && c.lamps <= MAX_LAMPS ? Math.floor(c.lamps) : 0;
  // Only a real date gates the next lamp: a malformed one such as 2026-99-99 would read as a future day and hold it back.
  const real = (d: unknown): d is string => typeof d === "string" && DAY.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
  const day = real(c.day) && lamps > 0 ? c.day : "";
  const se = o.season && typeof o.season === "object" ? (o.season as Record<string, unknown>) : {};
  const key = typeof se.key === "string" && MONTH.test(se.key) ? se.key : "";
  const pts = key && typeof se.pts === "number" && se.pts >= 0 && se.pts <= MAX_SEASON_PTS ? Math.floor(se.pts) : 0;
  const wo = o.worn && typeof o.worn === "object" && !Array.isArray(o.worn) ? (o.worn as Record<string, unknown>) : {};
  const worn: Record<string, string> = {};
  for (const [id, f] of Object.entries(wo)) if (STAR_ID.test(id) && typeof f === "string" && STAR_ID.test(f)) worn[id] = f;
  const list = (v: unknown, ok: RegExp) => (Array.isArray(v) ? [...new Set(v.filter((k): k is string => typeof k === "string" && ok.test(k)))] : []);
  return {
    shards: typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0,
    stars,
    chests: keys(o.chests),
    old: Array.isArray(o.old) ? keys(o.old) : null,
    cal: { day, lamps },
    season: se.fl === true && key ? { key, pts, fl: true } : { key, pts },
    sflames: list(o.sflames, STAR_ID),
    titles: list(o.titles, MONTH),
    worn,
  };
}
