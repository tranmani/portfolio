/**
 * The shadows of the night and how they scale: every enemy and boss, the
 * spawn mix and rate by minute, and the difficulty (moon) modifiers.
 */

export type EnemyKind = "wisp" | "shade" | "bat" | "brute" | "spitter" | "splitter" | "wraith" | "moth" | "warden" | "eclipse" | "ferryman" | "wyrm" | "gargoyle" | "king" | "cinder" | "bellman" | "umbra";

// ---- Shadows ----

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  hp: number;
  speed: number;
  r: number;
  dmg: number;
  xp: number;
  text: string;
  color: string;
  boss?: boolean;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  wisp: { kind: "wisp", name: "Wisp", hp: 6, speed: 64, r: 7, dmg: 5, xp: 1, text: "Fast, low HP. Spawns in swarms.", color: "#7a86d8" },
  shade: { kind: "shade", name: "Shade", hp: 15, speed: 44, r: 10, dmg: 8, xp: 1, text: "Basic enemy. Slow, spawns in numbers.", color: "#3c3466" },
  bat: { kind: "bat", name: "Dusk Bat", hp: 9, speed: 105, r: 7, dmg: 6, xp: 1, text: "Fast flyer. Charges in a straight line, in packs.", color: "#5a4a7a" },
  brute: { kind: "brute", name: "Hulk", hp: 80, speed: 30, r: 17, dmg: 16, xp: 5, text: "Tank. High HP, slow, knockback resistant.", color: "#2c2450" },
  spitter: { kind: "spitter", name: "Spitter", hp: 28, speed: 40, r: 11, dmg: 9, xp: 3, text: "Ranged. Keeps its distance and shoots.", color: "#4a2a5a" },
  splitter: { kind: "splitter", name: "Mirror Shade", hp: 36, speed: 42, r: 13, dmg: 10, xp: 2, text: "Splits into two Wisps on death.", color: "#46407a" },
  wraith: { kind: "wraith", name: "Wraith", hp: 50, speed: 72, r: 11, dmg: 12, xp: 3, text: "Fast, high DMG. Spawns after minute 8.", color: "#2a2040" },
  moth: { kind: "moth", name: "Moth Queen", hp: 2600, speed: 52, r: 34, dmg: 18, xp: 60, text: "Summons Wisps and dive-attacks.", color: "#6a4a9a", boss: true },
  warden: { kind: "warden", name: "Hollow Warden", hp: 8000, speed: 42, r: 38, dmg: 22, xp: 120, text: "Fires bullet rings and leaps.", color: "#3a3060", boss: true },
  eclipse: { kind: "eclipse", name: "The Eclipse", hp: 18000, speed: 46, r: 44, dmg: 28, xp: 200, text: "Shrinks your vision.", color: "#140f24", boss: true },
  ferryman: { kind: "ferryman", name: "The Ferryman", hp: 8000, speed: 44, r: 38, dmg: 22, xp: 120, text: "Beams of lantern light and a boat full of Wisps.", color: "#2a5a5e", boss: true },
  wyrm: { kind: "wyrm", name: "River Wyrm", hp: 18000, speed: 48, r: 42, dmg: 28, xp: 200, text: "Charges along the bridge.", color: "#1f4a5a", boss: true },
  gargoyle: { kind: "gargoyle", name: "The Gargoyle", hp: 8000, speed: 40, r: 40, dmg: 22, xp: 120, text: "Leaps, then sprays stone.", color: "#4a4058", boss: true },
  king: { kind: "king", name: "The Hollow King", hp: 18000, speed: 46, r: 44, dmg: 28, xp: 200, text: "Spirals, leaps and calls Wraiths.", color: "#3a1a4a", boss: true },
  cinder: { kind: "cinder", name: "The Cinder Queen", hp: 18000, speed: 48, r: 42, dmg: 28, xp: 200, text: "Rains fire and leaps through the ash.", color: "#5a2a1a", boss: true },
  bellman: { kind: "bellman", name: "The Bell Ringer", hp: 18000, speed: 44, r: 46, dmg: 30, xp: 200, text: "Rings out bullet rings and calls Dusk Bats.", color: "#4a3420", boss: true },
  umbra: { kind: "umbra", name: "Umbra", hp: 18000, speed: 50, r: 44, dmg: 30, xp: 200, text: "Beams, spirals and Wraiths from the dark.", color: "#1a0f2a", boss: true },
};

/** Shadows that fly: they cross water and walls, and cast no foot shadow. */
export const FLIES: Partial<Record<EnemyKind, true>> = { wisp: true, bat: true, wraith: true, moth: true, eclipse: true, ferryman: true, king: true, umbra: true };

export const BOSS_ORDER: EnemyKind[] = ["moth", "warden", "eclipse"];

/** Shadows grow tougher as the night goes on. */
/** Enemy DMG over the night: a slow climb, then a steep one past minute 25 (Overtime and Endless). */
export function dmgScale(seconds: number): number {
  const m = seconds / 60;
  return (1 + m / 30) * (1 + Math.pow(Math.max(0, m - 25) / 10, 2));
}

export function hpScale(seconds: number): number {
  const m = seconds / 60;
  // The cube term only bites past ten minutes: it is what keeps Overtime and Endless honest.
  return 1 + m * 0.13 + Math.pow(m / 10, 2) * 0.9 + Math.pow(m / 10, 3) * 0.35;
}

/** Weighted mix of shadows for a minute of the night. */
export function waveMix(seconds: number): [EnemyKind, number][] {
  const m = seconds / 60;
  const mix: [EnemyKind, number][] = [
    ["wisp", m < 3 ? 3 : 1.5],
    ["shade", 3],
  ];
  if (m >= 1.5) mix.push(["bat", 1]);
  if (m >= 3) mix.push(["brute", 0.5 + m * 0.04]);
  if (m >= 4) mix.push(["spitter", 0.6]);
  if (m >= 6) mix.push(["splitter", 0.9]);
  if (m >= 8) mix.push(["wraith", 1 + (m - 8) * 0.1]);
  return mix;
}

/**
 * The first rules generation with the fuller opening (plan 7b): on a phone the first minutes
 * read as a few loose shadows. A Survival Night spawns faster and holds more shadows at the
 * start, easing back to the old curve by 5:00; elites also drop a magnet; and the first levels
 * cost fewer sparks (content.ts xpNeed). The races and Long Shadow keep their own generations.
 */
export const PACE_GEN = 12;

/**
 * Rules generation 13: tougher shadows in Survival and Endless. On generation 12 about
 * three in five shadows died to a single hit all night long, even with an empty workshop,
 * so on 13 every shadow but a boss has 25% more health, and 40% more at the start of the
 * night, fading to the 25% by minute 6. Bosses keep their health. A stronger rise (40%, 80%
 * at the start) cost Sable on Night 3 half her wins in the first minutes.
 */
export const TOUGH_GEN = 13;

/** The generation 13 health factor for a shadow spawned at this time of the night. */
export function toughHp(seconds: number): number {
  return 1.25 + 0.15 * Math.max(0, 1 - seconds / 360);
}
/** How much faster a generation-12 Night spawns at 0:00 (fading to nothing at 5:00), and how many more shadows it holds. */
const OPEN_RATE = 0.6;
const OPEN_CAP = 40;

/** Spawns per second, and the most shadows on the field at once. open: a generation-12 Survival Night. */
export function spawnRate(seconds: number, moon: number, open = false): { rate: number; cap: number } {
  const m = seconds / 60;
  const e = open ? Math.max(0, 1 - m / 5) : 0;
  return { rate: (1.3 + m * 0.5) * (1 + moon * 0.06) * (1 + OPEN_RATE * e), cap: Math.min(320, Math.floor(70 + m * 16 + moon * 6 + OPEN_CAP * e)) };
}

// ---- Moons ----

export const MOONS: string[] = [
  "Enemies +15% HP.",
  "Enemies +10% DMG.",
  "2x Elite spawns.",
  "Enemies +8% Move Speed.",
  "+25% Spawn rate.",
  "-50% Heal drops.",
  "Bosses +30% HP.",
  "Enemies +25% HP again.",
  "Spitters fire twice.",
  "No free Revive (Ever Lamp still works).",
];

export interface MoonMods {
  hp: number;
  dmg: number;
  speed: number;
  eliteEvery: number;
  spawn: number;
  heart: number;
  boss: number;
  doubleSpit: boolean;
  secondWind: boolean;
  score: number;
}

export function moonMods(moon: number): MoonMods {
  return {
    hp: (moon >= 1 ? 1.15 : 1) * (moon >= 8 ? 1.25 : 1) * (1 + 0.04 * moon),
    dmg: moon >= 2 ? 1.1 : 1,
    speed: moon >= 4 ? 1.08 : 1,
    eliteEvery: moon >= 3 ? 30 : 60,
    spawn: moon >= 5 ? 1.25 : 1,
    heart: moon >= 6 ? 0.5 : 1,
    boss: moon >= 7 ? 1.3 : 1,
    doubleSpit: moon >= 9,
    secondWind: moon < 10,
    score: 1 + 0.2 * moon,
  };
}
