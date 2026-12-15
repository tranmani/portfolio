import { ENEMIES, type EnemyKind } from "./enemies";
import type { Mode } from "../core/ui";

/**
 * The Nights: Survival's campaign. Each Night has its own floor, light, map
 * shape, enemy mix, three bosses and one rule. Winning a Night (at any moon)
 * opens the next one; the moons stay the difficulty inside every Night.
 *
 * Night 1 is the original meadow, unchanged, so its saves, dailies and replays
 * play exactly as before. A World without a night field is on Night 1.
 */

export type ShapeId = "open" | "bridge" | "court";

export interface NightDef {
  /** 1-based, as stored on the World and in the milestone keys. */
  n: number;
  name: string;
  /** One line for the Night card. */
  blurb: string;
  /** The Night's rule, said on its card and at the start of the run. Empty for none. */
  rule: string;
  shape: ShapeId;
  /** Floor tile art. A bridge also has water under it. */
  floor: string;
  /** The darkness outside the light, and the tint inside it. */
  dark: string;
  tint: string;
  /** Multipliers on the usual spawn weights. */
  mix: Partial<Record<EnemyKind, number>>;
  /** The bosses at 5, 10 and 15 minutes; the third one ends the Night. */
  bosses: readonly [EnemyKind, EnemyKind, EnemyKind];
  /** Light reach and elite interval, as multipliers. */
  light: number;
  elite: number;
  /** Shadow health and damage, as multipliers: each Night is a step up from the one before. */
  hp: number;
  dmg: number;
  /** The leaderboard this Night's Survival runs post to. */
  board: string;
}

export const NIGHTS: readonly NightDef[] = [
  {
    n: 1,
    name: "The Meadow",
    blurb: "Open grass under a quiet moon. Where every keeper starts.",
    rule: "",
    shape: "open",
    floor: "ground",
    dark: "rgba(10,8,26,0.8)",
    tint: "rgba(255,200,110,0.18)",
    mix: {},
    bosses: ["moth", "warden", "eclipse"],
    light: 1,
    elite: 1,
    hp: 1,
    dmg: 1,
    board: "dusk",
  },
  {
    n: 2,
    name: "Mistbridge",
    blurb: "A long stone bridge over a dark river. Shadows come from both ends; bats cross the water.",
    rule: "River mist: your light reaches 20% less far.",
    shape: "bridge",
    floor: "bridge",
    dark: "rgba(6,16,26,0.82)",
    tint: "rgba(150,225,235,0.16)",
    mix: { bat: 2, wisp: 1.5, brute: 0.5 },
    bosses: ["moth", "ferryman", "wyrm"],
    light: 0.8,
    elite: 1,
    hp: 1.25,
    dmg: 1.1,
    board: "dusk2",
  },
  {
    n: 3,
    name: "Hollow Court",
    blurb: "A walled castle yard full of broken pillars. Nowhere to run far.",
    rule: "Old stone: marked elites come twice as often.",
    shape: "court",
    floor: "court",
    dark: "rgba(16,8,26,0.82)",
    tint: "rgba(210,180,255,0.16)",
    mix: { brute: 1.6, splitter: 1.5, wisp: 0.6 },
    bosses: ["warden", "gargoyle", "king"],
    light: 1,
    elite: 0.5,
    hp: 1.5,
    dmg: 1.2,
    board: "dusk3",
  },
];

/** Boss health by slot (5, 10 and 15 minutes), whatever the boss: a Night's bosses are as tough as the meadow's. */
export const SLOT_HP = [2600, 8000, 18000] as const;

/** The Night a run is on. Old saves and Endless have no night field: Night 1. */
export function nightDef(n: number | undefined): NightDef {
  return NIGHTS[(n ?? 1) - 1] ?? NIGHTS[0]!;
}

/** The boss for a slot of a Night (wrapping round after the third), and its health scale. */
export function slotBoss(n: number | undefined, slot: number): [EnemyKind, number] {
  const i = ((slot % 3) + 3) % 3;
  const k = nightDef(n).bosses[i];
  return [k, SLOT_HP[i] / ENEMIES[k].hp];
}

/** The boss whose fall is the dawn. */
export function finalBoss(n: number | undefined): EnemyKind {
  return nightDef(n).bosses[2];
}

/** The spawn mix with the Night's multipliers. Night 1 gets its own list back untouched. */
export function nightMix(n: number | undefined, mix: [EnemyKind, number][]): [EnemyKind, number][] {
  const m = nightDef(n).mix;
  if (!Object.keys(m).length) return mix;
  return mix.map(([k, v]) => [k, v * (m[k] ?? 1)]);
}

/** The Night's toughness for its card, or "" on the meadow. */
export function toughText(n: number): string {
  const d = nightDef(n);
  return d.hp === 1 ? "" : `Shadows have ${Math.round((d.hp - 1) * 100)}% more health and hit ${Math.round((d.dmg - 1) * 100)}% harder.`;
}

/** The board a Survival run on this Night posts to. */
export function nightBoard(n: number | undefined): string {
  return nightDef(n).board;
}

/** Survival on a Night, as a menu mode: its id is the Night's board, so Again and the boards follow the Night. */
export function nightMode(n: number): Mode {
  const d = nightDef(n);
  return d.n === 1 ? { id: d.board, label: "Survival", blurb: "Survive 15 minutes" } : { id: d.board, label: `Survival: ${d.name}`, blurb: d.blurb };
}

/** The Night a Survival mode id plays, or 0 for a mode that is not Survival. */
export function nightOfMode(id: string): number {
  return NIGHTS.find((d) => d.board === id)?.n ?? 0;
}

// ---- Milestones: first-time embers for 5:00, 10:00 and the dawn, per Night and moon ----

/** Bits of a milestone mask. */
export const MILE_5 = 1;
export const MILE_10 = 2;
export const MILE_WIN = 4;
const MILE_AT = [
  { bit: MILE_5, t: 300, base: 40, label: "5 min" },
  { bit: MILE_10, t: 600, base: 80, label: "10 min" },
  { bit: MILE_WIN, t: Infinity, base: 150, label: "Win" },
] as const;

export const mileKey = (night: number, moon: number) => `${night}:${moon}`;

/** A milestone's embers at a moon: harder moons pay more. */
export function mileEmbers(base: number, moon: number): number {
  return Math.round(base * (1 + 0.25 * moon));
}

export interface MileGain {
  label: string;
  embers: number;
}

/**
 * The milestones a finished run reached for the first time, and the new mask.
 * t is the clock at the end; won is true for a dawn.
 */
export function milestones(mask: number, moon: number, t: number, won: boolean): { mask: number; got: MileGain[] } {
  const got: MileGain[] = [];
  let m = mask;
  for (const x of MILE_AT) {
    const reached = x.bit === MILE_WIN ? won : t >= x.t || won;
    if (!reached || m & x.bit) continue;
    m |= x.bit;
    got.push({ label: x.label, embers: mileEmbers(x.base, moon) });
  }
  return { mask: m, got };
}

/** The three milestones of a Night at a moon, for the cards: label, embers and whether it is lit. */
export function mileList(mask: number, moon: number): { label: string; embers: number; lit: boolean }[] {
  return MILE_AT.map((x) => ({ label: x.label, embers: mileEmbers(x.base, moon), lit: !!(mask & x.bit) }));
}

/**
 * Nights open to play. Night 1 always; Night n+1 once Night n was won in
 * Survival at any moon. night1 marks a save from before the Nights that had
 * seen a dawn (meta.ts), which counts as a Meadow win. A Daily dawn does not.
 */
export function nightsOpen(miles: Record<string, number>, night1: boolean): number {
  const won = (n: number) => (n === 1 && night1) || Object.entries(miles).some(([k, v]) => k.startsWith(`${n}:`) && v & MILE_WIN);
  let open = 1;
  while (open < NIGHTS.length && won(open)) open++;
  return open;
}

/** The art a Night needs beyond the meadow's: its floors, its bosses and the court's pillars. */
export function nightArt(n: number): string[] {
  const d = NIGHTS[n - 1];
  if (!d || n === 1) return [];
  const names: string[] = [d.floor, ...d.bosses];
  if (d.shape === "bridge") names.push("water");
  if (d.shape === "court") names.push("pillar");
  return names;
}

/**
 * When a boss comes, for the Bestiary, read from the Nights so it stays true
 * on every map: "Boss at 10:00 on The Meadow, at 5:00 on Hollow Court."
 * Empty for a shadow that is no Night's boss.
 */
export function bossWhen(k: EnemyKind): string {
  const at: string[] = [];
  let last = false;
  NIGHTS.forEach((d) => {
    const i = d.bosses.indexOf(k);
    if (i < 0) return;
    at.push(`at ${(i + 1) * 5}:00 on ${d.name}`);
    if (i === 2) last = true;
  });
  if (!at.length) return "";
  return `${last ? "Final boss" : "Boss"} ${at.join(", ")}.${last ? " Kill it to win." : ""}`;
}
