/**
 * Skyrift's data: the field, biomes, ships, weapons, modules, mods, enemies
 * and difficulty rules. Plain numbers and words only; sim.ts plays them and
 * the scene draws them, so a change here is a balance change everywhere.
 */

/** Half width and half height of the flight field, in world units. */
export const XL = 5;
export const YL = 4;
export const SHIP_R = 0.45;
/** Lock-on reach: homing weapons only pick targets this close to the ship's line, across the flight plane. */
export const LOCK_R = 2;
/** Sectors in a full run; every fourth ends in a boss. Past the last the run goes on as Endless. */
export const SECTORS = 16;
/** Seconds of flight in a normal sector before the gate opens. */
export const SECTOR_TIME = 48;
export const MAX_LV = 5;
export const MAX_WEAPONS = 3;
export const MAX_MODULES = 3;

/** Seconds of small waves before a boss arrives. */
export const BOSS_LEAD = 12;
/** Elite cores that each count as an extra upgrade pick, per sector. */
export const CORE_CAP = 1;
/** DMG a gunship takes while it warps in. */
export const WARP_GUARD = 0.2;

export const isBossSector = (s: number): boolean => s % 4 === 0;

// ---- Biomes ----

export interface Biome {
  id: "canyon" | "caves" | "storm" | "void";
  name: string;
  /** Sky top, horizon (also the fog), ground low, ground high, accent light. */
  sky: number;
  fog: number;
  low: number;
  high: number;
  accent: number;
}

export const BIOMES: readonly Biome[] = [
  { id: "canyon", name: "Ember Canyon", sky: 0x2b1d3f, fog: 0xe58a5c, low: 0x7a3b2e, high: 0xd9824f, accent: 0xffc27a },
  { id: "caves", name: "Crystal Deep", sky: 0x0b1830, fog: 0x2a5a7a, low: 0x1c2f4a, high: 0x3f86a8, accent: 0x8ff3ff },
  { id: "storm", name: "Storm Shelf", sky: 0x1d1636, fog: 0x5b4f86, low: 0x3a3366, high: 0x8a7fc4, accent: 0xd5b8ff },
  { id: "void", name: "The Void", sky: 0x05040c, fog: 0x1a0f2a, low: 0x150c22, high: 0x452a6a, accent: 0xff5fd2 },
];

export function biomeOf(sector: number): Biome {
  return BIOMES[Math.floor((sector - 1) / 4) % BIOMES.length]!;
}

/** Speed the world rushes at the ship, in units per second. */
export function scrollSpeed(sector: number): number {
  return Math.min(40, 26 + 0.7 * (sector - 1));
}

// ---- Weapons, modules, mods ----

export type WeaponId = "pulse" | "seeker" | "rail" | "aegis" | "arc" | "flak" | "drones";
export type ModuleId = "capacitor" | "payload" | "lens" | "plating" | "reactor" | "barrier" | "magnet" | "thrusters";

export interface WeaponDef {
  id: WeaponId;
  name: string;
  text: string;
  /** The module that, held alongside a level 5 weapon, lets it evolve. */
  pair: ModuleId;
  evo: string;
  evoText: string;
}

export const WEAPONS: readonly WeaponDef[] = [
  { id: "pulse", name: "Pulse Cannon", text: "Rapid twin shots straight ahead. Levels add DMG, fire rate and shots.", pair: "capacitor", evo: "Storm Pulse", evoText: "Five shots that pierce two enemies each." },
  { id: "seeker", name: "Seeker Missiles", text: "Homing missiles for foes lined up ahead of you. They explode on impact (area DMG).", pair: "payload", evo: "Swarm Rack", evoText: "Twice the missiles and a wider blast." },
  { id: "rail", name: "Rail Lance", text: "A charged beam that pierces every enemy in its line.", pair: "lens", evo: "Sunspear", evoText: "Always crits, twice as wide, fires 30% faster." },
  { id: "aegis", name: "Aegis Orbs", text: "Orbs circle your ship, destroy enemy bullets and hit anything close.", pair: "plating", evo: "Mirror Halo", evoText: "Six orbs. Bullets they catch fly back at enemies." },
  { id: "arc", name: "Arc Coil", text: "Lightning that chains from enemy to enemy.", pair: "reactor", evo: "Tempest", evoText: "Chains to 10 targets and stuns them briefly." },
  { id: "flak", name: "Flak Burst", text: "Shells burst near enemies: area DMG that also clears bullets.", pair: "thrusters", evo: "Starburst", evoText: "Each burst sets off two more around it." },
  { id: "drones", name: "Wing Drones", text: "Two drones fly beside you and fire at the nearest enemy.", pair: "magnet", evo: "Squadron", evoText: "Four drones that fire twice as fast and pull in scrap." },
];

export interface ModuleDef {
  id: ModuleId;
  name: string;
  text: string;
}

export const MODULES: readonly ModuleDef[] = [
  { id: "capacitor", name: "Capacitor", text: "-8% Cooldown on every weapon per level." },
  { id: "payload", name: "Payload", text: "+12% Area per level." },
  { id: "lens", name: "Focus Lens", text: "+5% Crit Chance, +15% Crit DMG and 10% wider Lock-on per level." },
  { id: "plating", name: "Plating", text: "+1 Armor and +10 Max HP per level." },
  { id: "reactor", name: "Reactor", text: "+12% DMG per level." },
  { id: "barrier", name: "Barrier", text: "+10 Shield per level. Shield recharges after 3 s without a hit." },
  { id: "magnet", name: "Magnet", text: "+35% pickup range and +8% Scrap per level." },
  { id: "thrusters", name: "Thrusters", text: "+10% move speed and +15% Graze range per level." },
];

export type ModId =
  | "ricochet" | "graze" | "glass" | "chain" | "leech" | "lucky"
  | "second" | "chrono" | "battery" | "salvager" | "spikes" | "heavy";

export interface ModDef {
  id: ModId;
  name: string;
  text: string;
}

export const MODS: readonly ModDef[] = [
  { id: "ricochet", name: "Ricochet Rounds", text: "Pulse and drone shots bounce to a second enemy." },
  { id: "graze", name: "Graze Engine", text: "Every Graze restores 1 HP." },
  { id: "glass", name: "Glass Cannon", text: "+40% DMG, -30% Max HP." },
  { id: "chain", name: "Chain Reaction", text: "Kills explode for 30% of the enemy's Max HP." },
  { id: "leech", name: "Leech Core", text: "Kills restore 1 HP, elites 10." },
  { id: "lucky", name: "Lucky Star", text: "+8% Crit Chance. Upgrade picks show 4 choices." },
  { id: "second", name: "Second Wind", text: "Once per run: revive with 50% HP instead of dying." },
  { id: "chrono", name: "Chrono Field", text: "Enemy bullets fly 18% slower." },
  { id: "battery", name: "Overdrive Battery", text: "Overdrive charges 40% faster and lasts 2 s longer." },
  { id: "salvager", name: "Salvager", text: "+40% Scrap. Shop prices -15%." },
  { id: "spikes", name: "Spiked Hull", text: "Ramming deals 150 DMG; you take half contact DMG." },
  { id: "heavy", name: "Heavy Rounds", text: "+30% DMG against elites and bosses." },
];

export const weaponDef = (id: string): WeaponDef => WEAPONS.find((w) => w.id === id) ?? WEAPONS[0]!;
export const moduleDef = (id: string): ModuleDef => MODULES.find((m) => m.id === id) ?? MODULES[0]!;
export const modDef = (id: string): ModDef => MODS.find((m) => m.id === id) ?? MODS[0]!;

// ---- Ships ----

export type ShipId = "wisp" | "bulwark" | "viper" | "halo";

export interface ShipDef {
  id: ShipId;
  name: string;
  text: string;
  hp: number;
  armor: number;
  shield: number;
  crit: number;
  critDmg: number;
  speed: number;
  weapons: WeaponId[];
  /** Achievement that opens it; none for the starter. */
  feat?: string;
  color: number;
  trim: number;
}

export const SHIPS: readonly ShipDef[] = [
  { id: "wisp", name: "Wisp", text: "Balanced starter. Pulse Cannon.", hp: 100, armor: 0, shield: 0, crit: 0.05, critDmg: 1.5, speed: 1, weapons: ["pulse"], color: 0xf2efe6, trim: 0x46c6ff },
  { id: "bulwark", name: "Bulwark", text: "+20 HP, 1 Armor, slower. Pulse Cannon and Aegis Orbs.", hp: 120, armor: 1, shield: 0, crit: 0.05, critDmg: 1.5, speed: 0.88, weapons: ["pulse", "aegis"], feat: "boss1", color: 0x9aa7b4, trim: 0xffb547 },
  { id: "viper", name: "Viper", text: "70 HP, +10% Crit Chance, +25% Crit DMG, fast. Pulse Cannon and Rail Lance.", hp: 70, armor: 0, shield: 0, crit: 0.15, critDmg: 1.75, speed: 1.15, weapons: ["pulse", "rail"], feat: "sector8", color: 0x2b2d36, trim: 0xff4f6d },
  { id: "halo", name: "Halo", text: "85 HP, 20 Shield. Arc Coil and Wing Drones.", hp: 85, armor: 0, shield: 20, crit: 0.05, critDmg: 1.5, speed: 1, weapons: ["arc", "drones"], feat: "win", color: 0xfff4c9, trim: 0xb07cff },
];

export const shipDef = (id: string): ShipDef => SHIPS.find((s) => s.id === id) ?? SHIPS[0]!;

// ---- Enemies ----

export type EnemyKind = "dart" | "drone" | "spinner" | "lancer" | "mine" | "brute" | "rock" | "weaver";

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  hp: number;
  r: number;
  score: number;
  scrap: number;
  /** DMG dealt when it rams the ship. */
  ram: number;
}

export const ENEMIES: Readonly<Record<EnemyKind, EnemyDef>> = {
  dart: { kind: "dart", name: "Dart", hp: 14, r: 0.7, score: 10, scrap: 1, ram: 14 },
  drone: { kind: "drone", name: "Drone", hp: 30, r: 0.8, score: 25, scrap: 2, ram: 12 },
  spinner: { kind: "spinner", name: "Spinner", hp: 46, r: 0.9, score: 40, scrap: 3, ram: 12 },
  lancer: { kind: "lancer", name: "Lancer", hp: 56, r: 0.85, score: 45, scrap: 3, ram: 12 },
  mine: { kind: "mine", name: "Mine", hp: 18, r: 0.7, score: 12, scrap: 1, ram: 22 },
  brute: { kind: "brute", name: "Brute", hp: 190, r: 1.35, score: 120, scrap: 8, ram: 25 },
  rock: { kind: "rock", name: "Rock", hp: 40, r: 1.05, score: 8, scrap: 2, ram: 18 },
  weaver: { kind: "weaver", name: "Weaver", hp: 34, r: 0.8, score: 35, scrap: 2, ram: 12 },
};

/** Enemy HP grows about 16% a sector (your build grows faster than that), and much faster past the last boss. */
export function hpScale(sector: number): number {
  const s = sector - 1;
  return 1.5 * Math.pow(1.17, s) * (1 + 0.06 * s) * (1 + Math.pow(Math.max(0, sector - SECTORS) / 6, 2));
}

/** Enemy bullet and ram DMG. */
export function dmgScale(sector: number): number {
  return (1 + 0.09 * (sector - 1)) * (1 + Math.max(0, sector - SECTORS) * 0.05);
}

export function bulletSpeed(sector: number): number {
  return Math.min(30, 18 + 0.55 * (sector - 1));
}

// ---- Difficulty ----

export const MAX_DIFF = 10;

export const DIFF_RULES: readonly string[] = [
  "Base difficulty",
  "Enemies +15% HP",
  "Enemy bullets +10% speed",
  "More elites",
  "Enemies +15% DMG",
  "Shop prices +25%",
  "Enemies fire 15% faster",
  "Bosses +25% HP",
  "Less repair between sectors",
  "Enemies +20% HP again",
  "Start with 25% less Max HP",
];

export interface DiffMods {
  hp: number;
  bossHp: number;
  dmg: number;
  shot: number;
  fire: number;
  elite: number;
  price: number;
  repair: number;
  maxHp: number;
  /** Score multiplier. */
  pay: number;
}

export function diffMods(d: number): DiffMods {
  return {
    hp: (d >= 1 ? 1.15 : 1) * (d >= 9 ? 1.2 : 1),
    bossHp: d >= 7 ? 1.25 : 1,
    shot: d >= 2 ? 1.1 : 1,
    elite: d >= 3 ? 1.6 : 1,
    dmg: d >= 4 ? 1.15 : 1,
    price: d >= 5 ? 1.25 : 1,
    fire: d >= 6 ? 0.85 : 1,
    repair: d >= 8 ? 0.5 : 1,
    maxHp: d >= 10 ? 0.75 : 1,
    pay: 1 + d * 0.15,
  };
}

// ---- Bosses ----

export type PatternKind = "aim" | "ring" | "spiral" | "curtain" | "laser" | "summon";

export interface Pattern {
  k: PatternKind;
  /** Seconds between volleys (spiral: between bullets). */
  every: number;
  n?: number;
  spread?: number;
  /** Speed factor against the sector's bullet speed. */
  speed?: number;
  /** Spiral and ring turn, in radians per second. */
  spin?: number;
  /** Fired from this part; the core when unset. */
  from?: string;
  summon?: EnemyKind;
}

export interface BossPartDef {
  id: string;
  x: number;
  y: number;
  r: number;
  hp: number;
}

export interface BossDef {
  id: string;
  name: string;
  hp: number;
  r: number;
  parts: BossPartDef[];
  /** Patterns per phase; the phase moves on at 66% and 33% core HP. */
  phases: Pattern[][];
  /** Parts orbit the core instead of staying put. */
  orbit?: number;
}

export const BOSSES: readonly BossDef[] = [
  {
    id: "eye",
    name: "Warden Eye",
    hp: 1000,
    r: 2.1,
    parts: [
      { id: "l", x: -3.4, y: 0.4, r: 0.95, hp: 240 },
      { id: "r", x: 3.4, y: 0.4, r: 0.95, hp: 240 },
    ],
    phases: [
      [{ k: "aim", every: 1.5, n: 3, spread: 0.22, from: "l" }, { k: "aim", every: 1.5, n: 3, spread: 0.22, from: "r" }, { k: "ring", every: 3.2, n: 12, speed: 0.75 }],
      [{ k: "spiral", every: 0.11, n: 3, spin: 1.7, speed: 0.7 }, { k: "aim", every: 2.2, n: 5, spread: 0.3 }],
      [{ k: "spiral", every: 0.09, n: 4, spin: -2.1, speed: 0.72 }, { k: "laser", every: 4.2, n: 2 }, { k: "ring", every: 4, n: 16, speed: 0.6 }],
    ],
  },
  {
    id: "hydra",
    name: "Prism Hydra",
    hp: 1500,
    r: 1.9,
    parts: [
      { id: "a", x: -3.2, y: 2.2, r: 1, hp: 330 },
      { id: "b", x: 0, y: 3.2, r: 1, hp: 330 },
      { id: "c", x: 3.2, y: 2.2, r: 1, hp: 330 },
    ],
    phases: [
      [{ k: "laser", every: 3.4, n: 1, from: "a" }, { k: "laser", every: 3.4, n: 1, from: "c" }, { k: "aim", every: 1.2, n: 1, from: "b" }, { k: "ring", every: 3.6, n: 10, speed: 0.7 }],
      [{ k: "laser", every: 2.8, n: 2 }, { k: "aim", every: 1.4, n: 4, spread: 0.35 }, { k: "spiral", every: 0.16, n: 2, spin: 1.2, speed: 0.6 }],
      [{ k: "curtain", every: 3.6, n: 11 }, { k: "laser", every: 3, n: 3 }, { k: "aim", every: 1.3, n: 3, spread: 0.25 }],
    ],
  },
  {
    id: "carrier",
    name: "Storm Carrier",
    hp: 2100,
    r: 2.4,
    parts: [
      { id: "l", x: -3.6, y: -1.2, r: 1.1, hp: 420 },
      { id: "r", x: 3.6, y: -1.2, r: 1.1, hp: 420 },
    ],
    phases: [
      [{ k: "summon", every: 4, n: 3, summon: "dart", from: "l" }, { k: "summon", every: 4.6, n: 1, summon: "drone", from: "r" }, { k: "curtain", every: 4.2, n: 11 }],
      [{ k: "curtain", every: 3.2, n: 12 }, { k: "ring", every: 2.4, n: 14, speed: 0.7, spin: 0.6 }, { k: "summon", every: 5, n: 2, summon: "weaver" }],
      [{ k: "spiral", every: 0.08, n: 3, spin: 2.4, speed: 0.65 }, { k: "curtain", every: 3.4, n: 13 }, { k: "laser", every: 4, n: 2 }],
    ],
  },
  {
    id: "heart",
    name: "Void Heart",
    hp: 3000,
    r: 2.3,
    orbit: 0.9,
    parts: [
      { id: "n", x: 0, y: 3.4, r: 0.85, hp: 380 },
      { id: "e", x: 3.4, y: 0, r: 0.85, hp: 380 },
      { id: "s", x: 0, y: -3.4, r: 0.85, hp: 380 },
      { id: "w", x: -3.4, y: 0, r: 0.85, hp: 380 },
    ],
    phases: [
      [{ k: "aim", every: 1.6, n: 2, spread: 0.15, from: "n" }, { k: "aim", every: 1.6, n: 2, spread: 0.15, from: "s" }, { k: "ring", every: 2.6, n: 14, speed: 0.7, spin: 0.9 }],
      [{ k: "spiral", every: 0.07, n: 5, spin: 1.4, speed: 0.6 }, { k: "laser", every: 3.6, n: 2 }],
      [{ k: "spiral", every: 0.07, n: 4, spin: -2.6, speed: 0.66 }, { k: "curtain", every: 3.2, n: 12 }, { k: "laser", every: 3.2, n: 3 }, { k: "aim", every: 1.1, n: 3, spread: 0.2 }],
    ],
  },
];

export function bossFor(sector: number): BossDef {
  return BOSSES[(Math.floor(sector / 4) - 1) % BOSSES.length]!;
}
