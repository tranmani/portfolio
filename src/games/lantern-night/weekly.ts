import { Rand, hashString, weekKey } from "../core/rng";
import type { Stats } from "./content";
import { RACE_NIGHTS } from "./nights";
import { TOUGH_GEN } from "./enemies";

/**
 * The Weekly challenge: one Night and three edicts, drawn from the week's key,
 * the same for everyone from Monday 00:00 UTC to Sunday night. Edicts are rule
 * changes the run keeps in its save (World.edicts), so a run begun on Sunday
 * finishes by the rules it was dealt. Like the Daily it is a shared race: the
 * workshop and trinkets stay home, skills play at level 1 and the view is fixed.
 * The player picks the keeper, so a week is also a puzzle of which hero fits.
 */

export type Edict = "swarm" | "marked" | "glass" | "drought" | "restless" | "narrow" | "bulwark";

export const EDICTS: Record<Edict, { name: string; text: string }> = {
  swarm: { name: "Swarm", text: "50% more shadows, each with 30% less HP." },
  marked: { name: "Marked", text: "Elites come twice as often." },
  glass: { name: "Glass Lantern", text: "Half Max HP, +30% DMG." },
  drought: { name: "Drought", text: "No hearts drop and nothing restores HP over time." },
  restless: { name: "Restless", text: "Shadows move 20% faster; you gain 25% more XP." },
  narrow: { name: "Narrow Light", text: "Pickup range halved, -15% Cooldown." },
  bulwark: { name: "Bulwark", text: "You take 25% less damage; shadows have 50% more HP." },
};
const EDICT_IDS = Object.keys(EDICTS) as Edict[];

/** How many edicts a week deals. */
export const EDICT_COUNT = 3;
/** The Weekly's fixed difficulty: lower than the Daily's 3, since the edicts are the challenge. */
export const WEEKLY_MOON = 2;

/** Pairs never dealt together: both take away the same safety net. */
const CLASH: [Edict, Edict][] = [["glass", "drought"]];

function clashes(list: readonly Edict[], e: Edict): boolean {
  return CLASH.some(([a, b]) => (e === a && list.includes(b)) || (e === b && list.includes(a)));
}

export interface WeeklyDraw {
  week: string;
  night: number;
  edicts: Edict[];
}

/** The week's Night and edicts, from its key alone, so every device deals the same. */
export function weeklyDraw(week: string = weekKey()): WeeklyDraw {
  const r = new Rand(hashString(`lantern-night:weekly:${week}`));
  const night = r.int(1, RACE_NIGHTS);
  const edicts: Edict[] = [];
  const pool = [...EDICT_IDS];
  while (edicts.length < EDICT_COUNT && pool.length) {
    const e = pool.splice(r.int(0, pool.length - 1), 1)[0]!;
    if (!clashes(edicts, e)) edicts.push(e);
  }
  return { week, night, edicts };
}

/** Only edicts this build knows; a save from a newer build that named another plays without it. */
export function cleanEdicts(raw: unknown): Edict[] {
  return Array.isArray(raw) ? raw.filter((e): e is Edict => typeof e === "string" && e in EDICTS) : [];
}

const has = (w: { edicts?: readonly Edict[] }, e: Edict) => !!w.edicts?.includes(e);

/** The keeper's own numbers under the edicts. */
/** True under Drought: nothing heals over time, so blessings and perks that would are shown without it. */
export const drought = (w: { edicts?: readonly Edict[] }): boolean => has(w, "drought");

/** What an edict changes in an evolution's text: under Drought, Sunrise heals only when its pulse hits. */
/** A line added after an evolution's text: how a Weekly edict or the run's rules change it. */
export function awakeNote(w: { edicts?: readonly Edict[]; gen?: number }, id: string): string {
  if (drought(w) && id === "flare") return " Under Drought it heals only when the pulse hits.";
  if (id === "beam" && (w.gen ?? 0) >= TOUGH_GEN) return " But a beam never lasts past the next volley, and the cross fires sooner, so with a short cooldown its beams can even end sooner than before.";
  return "";
}

export function edictStats(w: { edicts?: readonly Edict[] }, s: Stats): Stats {
  if (!w.edicts?.length) return s;
  if (has(w, "glass")) {
    s.maxHp *= 0.5;
    s.might *= 1.3;
  }
  if (has(w, "drought")) s.regen = 0;
  if (has(w, "narrow")) {
    s.magnet *= 0.5;
    s.haste *= 0.85;
  }
  return s;
}

export interface EdictMods {
  /** Spawn rate and crowd cap. */
  spawn: number;
  /** HP of shadows that are not bosses. */
  hp: number;
  bossHp: number;
  speed: number;
  /** XP from every gem picked up. */
  xp: number;
  /** Seconds between elites. */
  elite: number;
  /** Chance that a heart drops at all. */
  heart: number;
  /** Damage the keeper takes. */
  hurt: number;
}

const NONE: EdictMods = { spawn: 1, hp: 1, bossHp: 1, speed: 1, xp: 1, elite: 1, heart: 1, hurt: 1 };

/** What the edicts do to the shadows and the night, read where each thing happens. */
export function edictMods(w: { edicts?: readonly Edict[] }): EdictMods {
  if (!w.edicts?.length) return NONE;
  return {
    spawn: has(w, "swarm") ? 1.5 : 1,
    hp: (has(w, "swarm") ? 0.7 : 1) * (has(w, "bulwark") ? 1.5 : 1),
    bossHp: has(w, "bulwark") ? 1.5 : 1,
    speed: has(w, "restless") ? 1.2 : 1,
    xp: has(w, "restless") ? 1.25 : 1,
    elite: has(w, "marked") ? 0.5 : 1,
    heart: has(w, "drought") ? 0 : 1,
    hurt: has(w, "bulwark") ? 0.75 : 1,
  };
}

/** "Swarm, Marked and Narrow Light" for toasts and result cards. */
export function edictNames(list: readonly Edict[]): string {
  const n = list.map((e) => EDICTS[e].name);
  return n.length > 1 ? `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}` : n.join("");
}

/** "Week 51" from "2026-W51". */
export function weekLabel(week: string): string {
  return `Week ${Number(week.slice(6)) || week}`;
}
