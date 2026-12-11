/**
 * Rune Bastion data: towers and their two upgrade paths, enemies, bosses, the
 * twelve campaign maps, wave building, the rune tree and the daily modifiers.
 * Nothing here touches the page, so the tests and the simulation share it.
 */
import { Rand } from "../core/rng";

export const COLS = 8;
export const ROWS = 13;
/** One grid cell in world units. Ranges and speeds are given in cells. */
export const CELL = 45;

export type TowerKind = "archer" | "cannon" | "frost" | "arcane" | "storm" | "venom";
export type DmgType = "phys" | "magic";
export type Target = "first" | "last" | "strong" | "close";
export const TARGETS: readonly Target[] = ["first", "last", "strong", "close"];
export const TARGET_NAME: Record<Target, string> = { first: "First", last: "Last", strong: "Strongest", close: "Closest" };

export interface Branch {
  name: string;
  text: string;
  /** Level 4 and level 5 costs. */
  cost: [number, number];
}

export interface TowerDef {
  kind: TowerKind;
  name: string;
  role: string;
  cost: number;
  /** Upgrade costs to level 2 and level 3. */
  up: [number, number];
  dmg: number;
  /** Attacks per second. */
  rate: number;
  /** Range in cells. */
  range: number;
  type: DmgType;
  air: boolean;
  color: string;
  branches: [Branch, Branch];
}

export const TOWERS: readonly TowerDef[] = [
  {
    kind: "archer",
    name: "Archer",
    role: "Fast single-target physical damage. Hits air.",
    cost: 70,
    up: [60, 110],
    dmg: 9,
    rate: 1.6,
    range: 2.6,
    type: "phys",
    air: true,
    color: "#e8c46a",
    branches: [
      { name: "Ranger", text: "Fires 2 arrows (3 at level 5). 20% crit chance for 250% damage (30% at level 5).", cost: [220, 380] },
      { name: "Ballista", text: "Huge bolts that pierce every enemy in a line. Ignores 50% armor. Long range.", cost: [240, 400] },
    ],
  },
  {
    kind: "cannon",
    name: "Cannon",
    role: "Slow splash damage. Ground only.",
    cost: 110,
    up: [90, 150],
    dmg: 18,
    rate: 0.7,
    range: 2.3,
    type: "phys",
    air: false,
    color: "#d08a4a",
    branches: [
      { name: "Mortar", text: "Extreme range and a wide blast. Level 5 shells stun for 0.4 s.", cost: [260, 420] },
      { name: "Bombard", text: "Shells burst into 3 cluster bombs and leave burning ground (DoT).", cost: [250, 420] },
    ],
  },
  {
    kind: "frost",
    name: "Frost",
    role: "Slows enemies by 35%. Magic damage. Hits air.",
    cost: 90,
    up: [70, 120],
    dmg: 4,
    rate: 1.2,
    range: 2.3,
    type: "magic",
    air: true,
    color: "#8fd8ff",
    branches: [
      { name: "Glacier", text: "15% chance to Freeze for 1 s (25% at level 5). Frozen enemies take +50% damage.", cost: [200, 340] },
      { name: "Blizzard", text: "A frost pulse that hits every enemy in range, slowing them by 50%.", cost: [220, 360] },
    ],
  },
  {
    kind: "arcane",
    name: "Arcane",
    role: "Heavy magic bolts. Ignores armor. Hits air.",
    cost: 130,
    up: [100, 170],
    dmg: 30,
    rate: 0.8,
    range: 2.8,
    type: "magic",
    air: true,
    color: "#e078ff",
    branches: [
      { name: "Sunlance", text: "A constant beam whose damage ramps up to 4x while it stays on one target.", cost: [280, 460] },
      { name: "Rift", text: "Bolts have a 25% chance to Banish: the enemy is sent 2 tiles back. Not bosses.", cost: [260, 440] },
    ],
  },
  {
    kind: "storm",
    name: "Storm",
    role: "Chain lightning that jumps to 3 enemies. Hits air.",
    cost: 150,
    up: [110, 180],
    dmg: 20,
    rate: 0.9,
    range: 2.6,
    type: "magic",
    air: true,
    color: "#ffe066",
    branches: [
      { name: "Tempest", text: "Chains to 6 enemies (8 at level 5) and strikes faster.", cost: [280, 460] },
      { name: "Thunderhead", text: "Every 3rd strike calls a thunderbolt: 3x damage and a 0.8 s Stun.", cost: [280, 460] },
    ],
  },
  {
    kind: "venom",
    name: "Venom",
    role: "Poison that stacks up to 5 times (DoT). Ground only.",
    cost: 100,
    up: [80, 130],
    dmg: 6,
    rate: 1.0,
    range: 2.4,
    type: "magic",
    air: false,
    color: "#8be05a",
    branches: [
      { name: "Plague", text: "A poisoned enemy that dies spreads its poison to everything nearby.", cost: [230, 380] },
      { name: "Corrode", text: "Each poison stack shreds 8% armor and makes the enemy take 4% more damage.", cost: [230, 380] },
    ],
  },
];

export function tower(kind: TowerKind): TowerDef {
  return TOWERS.find((t) => t.kind === kind)!;
}

export type EnemyKind = "grunt" | "runner" | "brute" | "wisp" | "shaman" | "shield" | "splitter" | "imp" | "ghost" | "golem" | "wyrm" | "lich";

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  text: string;
  hp: number;
  /** Cells per second. */
  speed: number;
  /** Fraction of physical damage blocked. */
  armor: number;
  /** Fraction of magic damage blocked. */
  mr: number;
  bounty: number;
  /** Lives lost when it reaches the gate. */
  lives: number;
  /** Wave budget points. */
  pts: number;
  flying?: boolean;
  boss?: boolean;
  /** Drawn height in cells. */
  size: number;
  /** Stage where it first shows up in the campaign. */
  from: number;
}

export const ENEMIES: readonly EnemyDef[] = [
  { kind: "grunt", name: "Goblin Grunt", text: "The rank and file.", hp: 40, speed: 0.9, armor: 0, mr: 0, bounty: 5, lives: 1, pts: 1, size: 0.82, from: 0 },
  { kind: "runner", name: "Fox Scout", text: "Very fast, low HP.", hp: 26, speed: 1.75, armor: 0, mr: 0, bounty: 5, lives: 1, pts: 1, size: 0.8, from: 0 },
  { kind: "brute", name: "Iron Ogre", text: "45% armor. Costs 2 lives.", hp: 170, speed: 0.6, armor: 0.45, mr: 0, bounty: 14, lives: 2, pts: 5.5, size: 1.0, from: 1 },
  { kind: "wisp", name: "Bat Wisp", text: "Flying: Cannon and Venom cannot hit it. Archer, Frost, Arcane and Storm can.", hp: 46, speed: 1.1, armor: 0, mr: 0.1, bounty: 7, lives: 1, pts: 1.5, flying: true, size: 0.78, from: 2 },
  { kind: "splitter", name: "Jelly", text: "Splits into 3 Slimelings on death.", hp: 120, speed: 0.75, armor: 0, mr: 0.2, bounty: 8, lives: 1, pts: 4, size: 0.86, from: 3 },
  { kind: "imp", name: "Slimeling", text: "Small and quick.", hp: 22, speed: 1.3, armor: 0, mr: 0, bounty: 2, lives: 1, pts: 0.5, size: 0.6, from: 3 },
  { kind: "shaman", name: "Bone Shaman", text: "Heals nearby enemies for 6% of their max HP every 2 s.", hp: 75, speed: 0.8, armor: 0, mr: 0.3, bounty: 10, lives: 1, pts: 3.5, size: 0.86, from: 4 },
  { kind: "shield", name: "Ward Knight", text: "25% armor. Its banner gives nearby enemies +40% magic resist.", hp: 120, speed: 0.75, armor: 0.25, mr: 0.2, bounty: 12, lives: 1, pts: 4.5, size: 0.9, from: 5 },
  { kind: "ghost", name: "Phantom", text: "Phases out for 1.2 s every 3.5 s: it cannot be targeted while faded.", hp: 64, speed: 1.0, armor: 0, mr: 0, bounty: 9, lives: 1, pts: 2.5, size: 0.84, from: 6 },
  { kind: "golem", name: "Rune Golem", text: "Boss. 60% armor. Stomps to disable towers nearby for 2 s.", hp: 2600, speed: 0.4, armor: 0.6, mr: 0, bounty: 200, lives: 6, pts: 40, boss: true, size: 1.7, from: 2 },
  { kind: "wyrm", name: "Ember Wyrm", text: "Boss. Flying, 30% magic resist. Dashes forward every 5 s.", hp: 1900, speed: 0.7, armor: 0.1, mr: 0.3, bounty: 220, lives: 6, pts: 40, flying: true, boss: true, size: 1.6, from: 5 },
  { kind: "lich", name: "Lich King", text: "Final boss. 50% magic resist. Raises Phantoms every 7 s.", hp: 4400, speed: 0.45, armor: 0.2, mr: 0.5, bounty: 400, lives: 10, pts: 60, boss: true, size: 1.8, from: 8 },
];

export function enemy(kind: EnemyKind): EnemyDef {
  return ENEMIES.find((e) => e.kind === kind)!;
}

export type Biome = "meadow" | "desert" | "snow" | "ash";
export const BIOME_NAME: Record<Biome, string> = { meadow: "Greenreach", desert: "Sunscar", snow: "Frostmarch", ash: "Emberwaste" };

export interface MapDef {
  name: string;
  biome: Biome;
  /** One or more roads, each a list of corner cells [col, row]. Roads may merge. */
  paths: [number, number][][];
  waves: number;
  /** Boss on the final wave. */
  boss?: EnemyKind;
}

export const MAPS: readonly MapDef[] = [
  { name: "Greenhollow", biome: "meadow", waves: 15, paths: [[[3, 0], [3, 3], [6, 3], [6, 6], [1, 6], [1, 9], [5, 9], [5, 12]]] },
  { name: "Millbrook", biome: "meadow", waves: 15, paths: [[[0, 1], [6, 1], [6, 4], [1, 4], [1, 7], [6, 7], [6, 10], [2, 10], [2, 12]]] },
  {
    name: "Twin Fords",
    biome: "meadow",
    waves: 16,
    boss: "golem",
    paths: [
      [[1, 0], [1, 5], [4, 5], [4, 12]],
      [[7, 2], [6, 2], [6, 7], [4, 7], [4, 12]],
    ],
  },
  { name: "Sunscar Road", biome: "desert", waves: 18, paths: [[[7, 0], [7, 2], [1, 2], [1, 5], [6, 5], [6, 8], [2, 8], [2, 11], [7, 11]]] },
  { name: "Dune Spiral", biome: "desert", waves: 18, paths: [[[0, 11], [0, 1], [7, 1], [7, 11], [2, 11], [2, 3], [5, 3], [5, 9], [4, 9]]] },
  {
    name: "Oasis Fork",
    biome: "desert",
    waves: 18,
    boss: "wyrm",
    paths: [
      [[3, 0], [3, 4], [1, 4], [1, 9], [3, 9], [3, 12]],
      [[3, 0], [3, 4], [6, 4], [6, 9], [3, 9], [3, 12]],
    ],
  },
  { name: "Frostmere", biome: "snow", waves: 20, paths: [[[7, 1], [2, 1], [2, 4], [5, 4], [5, 7], [1, 7], [1, 10], [6, 10], [6, 12]]] },
  { name: "Pine Pass", biome: "snow", waves: 20, paths: [[[4, 0], [4, 2], [1, 2], [1, 5], [6, 5], [6, 8], [3, 8], [3, 10], [0, 10]]] },
  {
    name: "Glacier Split",
    biome: "snow",
    waves: 20,
    boss: "golem",
    paths: [
      [[0, 1], [5, 1], [5, 6], [2, 6], [2, 12]],
      [[7, 4], [7, 9], [2, 9], [2, 12]],
    ],
  },
  { name: "Ember Rise", biome: "ash", waves: 22, paths: [[[0, 6], [2, 6], [2, 1], [6, 1], [6, 4], [4, 4], [4, 11], [7, 11]]] },
  {
    name: "Cinder Maze",
    biome: "ash",
    waves: 24,
    boss: "wyrm",
    paths: [[[0, 12], [0, 9], [3, 9], [3, 11], [6, 11], [6, 7], [1, 7], [1, 4], [6, 4], [6, 1], [2, 1], [2, 0]]],
  },
  {
    name: "Lich Throne",
    biome: "ash",
    waves: 25,
    boss: "lich",
    paths: [
      [[0, 0], [0, 2], [5, 2], [5, 4], [1, 4], [1, 8], [3, 8], [3, 12]],
      [[7, 0], [7, 10], [3, 10], [3, 12]],
    ],
  },
];

/** Every cell a road passes through, as "c,r" keys. */
export function roadCells(m: MapDef): Set<string> {
  const out = new Set<string>();
  for (const p of m.paths) {
    for (let i = 1; i < p.length; i++) {
      const [c0, r0] = p[i - 1]!;
      const [c1, r1] = p[i]!;
      const n = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0));
      for (let k = 0; k <= n; k++) out.add(`${c0 + Math.sign(c1 - c0) * k},${r0 + Math.sign(r1 - r0) * k}`);
    }
  }
  return out;
}

/** Rocks and trees: a few seeded cells per map that cannot hold a tower. */
export function blockedCells(m: MapDef, idx: number): Set<string> {
  const road = roadCells(m);
  const rng = new Rand(9001 + idx * 131);
  const out = new Set<string>();
  let tries = 0;
  while (out.size < 5 && tries++ < 200) {
    const c = rng.int(0, COLS - 1);
    const r = rng.int(0, ROWS - 1);
    const k = `${c},${r}`;
    if (!road.has(k)) out.add(k);
  }
  return out;
}

export type Diff = 0 | 1 | 2;
export const DIFF_NAME = ["Normal", "Heroic", "Nightmare"] as const;
export const DIFF_TEXT = [
  "20 lives. Earn up to 3 stars.",
  "Enemies +40% HP, 10 lives. Clear for a 4th star.",
  "Enemies +90% HP and +15% armor, 5 lives, no Gold Rush. Clear for a 5th star.",
] as const;

export interface ModDef {
  id: string;
  name: string;
  text: string;
}
/** Daily modifiers. */
export const MODS: readonly ModDef[] = [
  { id: "armored", name: "Armored", text: "Enemies have +20% armor" },
  { id: "swift", name: "Swift", text: "Enemies move 20% faster" },
  { id: "horde", name: "Horde", text: "30% more enemies with 20% less HP" },
  { id: "sky", name: "Skyborne", text: "Many more flyers" },
  { id: "lean", name: "Lean Times", text: "Bounties -30%, +150 starting gold" },
  { id: "glass", name: "Glass Gate", text: "Only 5 lives, score x1.5" },
];

export interface Group {
  kind: EnemyKind;
  count: number;
  /** Seconds between spawns. */
  gap: number;
  /** Seconds after the wave starts. */
  delay: number;
  /** Road index; -1 alternates. */
  path: number;
}

export interface WaveCtx {
  /** Campaign stage index, or the matching tier for Endless and Daily. */
  tier: number;
  /** Highest campaign stage whose enemies may appear. */
  pool: number;
  wave: number;
  paths: number;
  final: boolean;
  boss?: EnemyKind;
  mods: readonly string[];
}

/** HP multiplier for a wave: grows with the wave number and the stage tier. */
export function hpMul(tier: number, wave: number, endless = false): number {
  const w = wave - 1;
  let m = (1 + 0.07 * w + 0.0026 * w * w) * (1 + 0.05 * tier);
  if (endless && wave > 30) m *= Math.pow(1.055, wave - 30);
  return m;
}

/** Builds one wave from a budget, so every stage mixes its own enemies differently. */
export function makeWave(ctx: WaveCtx, rng: Rand): Group[] {
  const horde = ctx.mods.includes("horde") ? 1.3 : 1;
  const sky = ctx.mods.includes("sky");
  // Forked maps split the defense, so their waves are a little smaller.
  let budget = (5 + ctx.wave * 2.1 + ctx.wave * ctx.wave * 0.07) * horde * (ctx.paths > 1 ? 0.86 : 1);
  const pool = ENEMIES.filter((e) => !e.boss && e.kind !== "imp" && e.from <= ctx.pool);
  // New arrivals wait a few waves into their own stage, so each one is introduced, not dumped.
  // Heavy enemies (3+ points) wait for wave 3 on every stage, so each stage opens gently.
  const open = pool.filter((e) => (e.from < ctx.pool || ctx.wave >= 4 || e.from === 0) && (e.pts < 3 || ctx.wave >= 3));
  const groups: Group[] = [];
  let delay = 0;
  const alt = ctx.paths > 1 ? -1 : 0;
  if (ctx.final && ctx.boss) {
    groups.push({ kind: ctx.boss, count: 1, gap: 1, delay: 6, path: 0 });
    budget *= 0.6;
  }
  let n = 0;
  while (budget > 0.9 && n < 4) {
    let pick = open[rng.int(0, open.length - 1)]!;
    if (sky && rng.next() < 0.45) pick = enemy("wisp");
    if (n === 0 && ctx.wave <= 2) pick = enemy("grunt");
    const share = n === 3 ? budget : budget * (0.35 + rng.next() * 0.4);
    const count = Math.max(1, Math.min(40, Math.round(share / pick.pts)));
    const gap = pick.kind === "runner" || pick.kind === "imp" ? 0.45 : pick.pts >= 3 ? 1.4 : 0.8;
    groups.push({ kind: pick.kind, count, gap: gap / Math.max(1, horde), delay, path: alt });
    budget -= count * pick.pts;
    delay += count * gap * 0.6 + 1.5;
    n++;
  }
  return groups;
}

export interface RuneDef {
  id: string;
  name: string;
  text: string;
  ranks: number;
}

/** The rune tree: stars earned in the campaign and Endless buy permanent ranks. Rank r costs r stars. */
export const RUNES: readonly RuneDef[] = [
  { id: "gold", name: "Deep Pockets", text: "+30 starting gold per rank", ranks: 3 },
  { id: "lives", name: "Stone Walls", text: "+3 lives per rank (Normal only)", ranks: 2 },
  { id: "archer", name: "Fletching", text: "Archer +10% damage per rank", ranks: 3 },
  { id: "cannon", name: "Black Powder", text: "Cannon +10% damage per rank", ranks: 3 },
  { id: "frost", name: "Hoarfrost", text: "Frost +10% damage and +3% slow per rank", ranks: 3 },
  { id: "arcane", name: "Spellweave", text: "Arcane +10% damage per rank", ranks: 3 },
  { id: "storm", name: "Conductor", text: "Storm +10% damage per rank", ranks: 3 },
  { id: "venom", name: "Toxicology", text: "Venom +10% damage per rank", ranks: 3 },
  { id: "mason", name: "Masonry", text: "Towers and upgrades cost 4% less per rank", ranks: 3 },
  { id: "salvage", name: "Salvage", text: "Selling refunds 80%, then 90% (base 70%)", ranks: 2 },
  { id: "bank", name: "Banker", text: "Interest cap +25 gold per rank", ranks: 2 },
  { id: "meteor", name: "Starfall", text: "Meteor +25% damage and 10% faster cooldown per rank", ranks: 2 },
  { id: "nova", name: "Winter's Grip", text: "Frost Nova lasts 0.5 s longer per rank", ranks: 2 },
  { id: "rush", name: "Tithe", text: "Gold Rush pays 40% more per rank", ranks: 2 },
  { id: "sight", name: "Keen Eyes", text: "All towers +5% range per rank", ranks: 2 },
];

export type Runes = { [id: string]: number };

export function runeCost(ranks: Runes): number {
  let n = 0;
  for (const r of RUNES) {
    const k = Math.max(0, Math.min(r.ranks, ranks[r.id] ?? 0));
    n += (k * (k + 1)) / 2;
  }
  return n;
}

export interface SpellDef {
  id: "meteor" | "nova" | "rush";
  name: string;
  text: string;
  cd: number;
  /** Needs a spot on the map. */
  aim: boolean;
}
export const SPELLS: readonly SpellDef[] = [
  { id: "meteor", name: "Meteor", text: "Tap the map: a meteor hits everything in a wide circle.", cd: 40, aim: true },
  { id: "nova", name: "Frost Nova", text: "Freezes every enemy on the map for 2.5 s.", cd: 60, aim: false },
  { id: "rush", name: "Gold Rush", text: "Instant gold that grows with the wave.", cd: 80, aim: false },
];

/** Stars for a cleared stage on Normal by lives kept. */
export function starsFor(lives: number, max: number): number {
  if (lives >= max * 0.9) return 3;
  if (lives >= max * 0.5) return 2;
  return 1;
}
