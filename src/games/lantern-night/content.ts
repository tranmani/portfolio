import type { Rand } from "../core/rng";

/**
 * Lantern Night's data and the rules that need no screen: keepers, weapons,
 * charms, awakenings, shadows, bosses, moons, feats and the level curve. The
 * simulation and the panels both read from here, so a number shown in a card
 * is the number the game uses.
 */

export type WeaponId = "flare" | "arrows" | "bell" | "thorns" | "fireflies" | "comet" | "kite" | "embers";
export type CharmId = "wick" | "oil" | "glass" | "wings" | "heart" | "moth" | "clock" | "echo" | "clover" | "iron";
export type KeeperId = "wren" | "oren" | "bram" | "ivy" | "sable";
export type EnemyKind = "wisp" | "shade" | "bat" | "brute" | "spitter" | "splitter" | "wraith" | "moth" | "warden" | "eclipse";

export const SLOTS = 5;
export const WEAPON_MAX = 8;
export const DAWN = 15 * 60;
export const BOSS_EVERY = 5 * 60;
export const MAX_MOON = 10;
export const REROLLS = 3;

/** One weapon's numbers at a given level. */
export interface WStat {
  dmg: number;
  /** Seconds between uses. */
  cd: number;
  /** Radius, reach or size, by weapon. */
  area: number;
  count: number;
  pierce: number;
  /** Travel speed, or turn speed for the thorns. */
  speed: number;
  /** Lifetime of what the weapon leaves behind. */
  dur: number;
  knock: number;
}

export interface Weapon {
  id: WeaponId;
  name: string;
  text: string;
  base: WStat;
  /** What each level after the first adds. */
  ups: Partial<WStat>[];
  charm: CharmId;
  awake: string;
  awakeText: string;
  color: string;
}

const W0: WStat = { dmg: 0, cd: 1, area: 0, count: 1, pierce: 0, speed: 0, dur: 0, knock: 0 };

export const WEAPONS: Weapon[] = [
  {
    id: "flare",
    name: "Lantern Flare",
    text: "Your lantern pulses and burns every shadow close by.",
    base: { ...W0, dmg: 9, cd: 1.15, area: 52, knock: 18 },
    ups: [{ area: 8 }, { dmg: 4 }, { cd: -0.12 }, { area: 10 }, { dmg: 5 }, { cd: -0.12 }, { area: 12, dmg: 6 }],
    charm: "glass",
    awake: "Sunrise",
    awakeText: "A far wider pulse that also mends you a little each time.",
    color: "#ffd77a",
  },
  {
    id: "arrows",
    name: "Ash Arrows",
    text: "Arrows fly at the nearest shadow and pass through.",
    base: { ...W0, dmg: 11, cd: 0.9, count: 1, pierce: 1, speed: 300, dur: 1.4 },
    ups: [{ count: 1 }, { dmg: 5 }, { pierce: 1 }, { count: 1 }, { cd: -0.15 }, { dmg: 6, pierce: 1 }, { count: 1 }],
    charm: "clock",
    awake: "Star Volley",
    awakeText: "Every volley also fans a ring of arrows in all directions.",
    color: "#c9f0ff",
  },
  {
    id: "bell",
    name: "Bell Toll",
    text: "A ring of sound rolls out and throws shadows back.",
    base: { ...W0, dmg: 16, cd: 3.2, area: 120, knock: 70, speed: 220 },
    ups: [{ dmg: 7 }, { area: 25 }, { cd: -0.4 }, { count: 1 }, { dmg: 9 }, { area: 30 }, { cd: -0.5, dmg: 10 }],
    charm: "heart",
    awake: "Cathedral Bell",
    awakeText: "Each toll heals you and rings twice as far.",
    color: "#ffe6a8",
  },
  {
    id: "thorns",
    name: "Thorn Ring",
    text: "Thorns circle you and cut whatever they touch.",
    base: { ...W0, dmg: 8, cd: 0.45, area: 56, count: 2, speed: 3.2 },
    ups: [{ count: 1 }, { dmg: 4 }, { area: 10 }, { count: 1 }, { speed: 0.8 }, { dmg: 5 }, { count: 1, area: 10 }],
    charm: "iron",
    awake: "Briar Crown",
    awakeText: "Shadows that touch you are cut for heavy damage.",
    color: "#9be07a",
  },
  {
    id: "fireflies",
    name: "Firefly Swarm",
    text: "Fireflies seek out shadows on their own.",
    base: { ...W0, dmg: 10, cd: 1.6, count: 2, speed: 190, dur: 3 },
    ups: [{ count: 1 }, { dmg: 4 }, { cd: -0.2 }, { count: 1 }, { dmg: 5 }, { count: 1 }, { cd: -0.25, dmg: 6 }],
    charm: "moth",
    awake: "Glow Storm",
    awakeText: "Fireflies burst on impact and burn everything near.",
    color: "#f4ff7a",
  },
  {
    id: "comet",
    name: "Falling Star",
    text: "Stars fall on shadows in view and blast the ground.",
    base: { ...W0, dmg: 24, cd: 2.4, area: 34, count: 1 },
    ups: [{ count: 1 }, { dmg: 10 }, { area: 10 }, { cd: -0.4 }, { count: 1 }, { dmg: 14 }, { count: 1, area: 12 }],
    charm: "clover",
    awake: "Meteor Shower",
    awakeText: "Four more stars fall with every shower.",
    color: "#ffb36b",
  },
  {
    id: "kite",
    name: "Paper Kite",
    text: "A kite sails out the way you face and comes back.",
    base: { ...W0, dmg: 13, cd: 1.8, area: 12, count: 1, speed: 230, pierce: 99 },
    ups: [{ dmg: 5 }, { count: 1 }, { speed: 40 }, { area: 4 }, { dmg: 6 }, { count: 1 }, { cd: -0.4, dmg: 8 }],
    charm: "wings",
    awake: "Swallow Kites",
    awakeText: "Kites fly in every direction at once.",
    color: "#ff9ac4",
  },
  {
    id: "embers",
    name: "Ember Trail",
    text: "You leave burning embers wherever you walk.",
    base: { ...W0, dmg: 5, cd: 0.32, area: 18, dur: 2.2 },
    ups: [{ dur: 0.6 }, { dmg: 2 }, { area: 5 }, { dur: 0.8 }, { dmg: 3 }, { area: 6 }, { dmg: 4, dur: 1 }],
    charm: "oil",
    awake: "Wildfire",
    awakeText: "Embers grow twice as large and burn twice as long.",
    color: "#ff7a45",
  },
];

export interface Charm {
  id: CharmId;
  name: string;
  /** What one level gives. */
  text: string;
  max: number;
}

export const CHARMS: Charm[] = [
  { id: "wick", name: "Long Wick", text: "10% more damage.", max: 5 },
  { id: "oil", name: "Clean Oil", text: "Weapons ready 7% sooner.", max: 5 },
  { id: "glass", name: "Lens Glass", text: "10% larger area.", max: 5 },
  { id: "wings", name: "Feather Boots", text: "8% faster on your feet.", max: 5 },
  { id: "heart", name: "Warm Heart", text: "20 more health, and heals 20.", max: 5 },
  { id: "moth", name: "Moth Lure", text: "Pull sparks from 30% farther.", max: 5 },
  { id: "clock", name: "Slow Clock", text: "Projectiles 10% faster, effects last 10% longer.", max: 5 },
  { id: "echo", name: "Echo Shell", text: "Every weapon fires one more.", max: 2 },
  { id: "clover", name: "Clover", text: "More chests and hearts, 10% more sparks.", max: 5 },
  { id: "iron", name: "Iron Coat", text: "Take 1 less damage from every hit.", max: 5 },
];

export interface Keeper {
  id: KeeperId;
  name: string;
  title: string;
  start: WeaponId;
  perk: string;
  color: string;
}

export const KEEPERS: Keeper[] = [
  { id: "wren", name: "Wren", title: "the lamplighter", start: "flare", perk: "Light and area reach 20% farther.", color: "#e8a040" },
  { id: "oren", name: "Oren", title: "the archer", start: "arrows", perk: "Projectiles 20% faster; arrows pierce one more.", color: "#5aa0d8" },
  { id: "bram", name: "Bram", title: "the bellringer", start: "bell", perk: "30 more health and 1 armour.", color: "#b0705a" },
  { id: "ivy", name: "Ivy", title: "the gardener", start: "thorns", perk: "Heals 1 health every 2 seconds.", color: "#5aa868" },
  { id: "sable", name: "Sable", title: "the firefly keeper", start: "fireflies", perk: "10% faster, and pulls sparks from much farther.", color: "#9a78d0" },
];

/** Player numbers after charms and the keeper's perk. */
export interface Stats {
  might: number;
  haste: number;
  area: number;
  speed: number;
  maxHp: number;
  magnet: number;
  dur: number;
  amount: number;
  luck: number;
  armor: number;
  regen: number;
  pierce: number;
}

export type Levels = Partial<Record<string, number>>;

export function lv(l: Levels, id: string): number {
  return l[id] ?? 0;
}

export function stats(keeper: KeeperId, charms: Levels): Stats {
  const c = (id: CharmId) => lv(charms, id);
  const s: Stats = {
    might: 1 + 0.1 * c("wick"),
    haste: Math.pow(0.93, c("oil")),
    area: 1 + 0.1 * c("glass"),
    speed: 1 + 0.08 * c("wings"),
    maxHp: 100 + 20 * c("heart"),
    magnet: 1 + 0.3 * c("moth"),
    dur: 1 + 0.1 * c("clock"),
    amount: c("echo"),
    luck: 1 + 0.1 * c("clover"),
    armor: c("iron"),
    regen: 0,
    pierce: 0,
  };
  if (keeper === "wren") s.area += 0.2;
  if (keeper === "oren") {
    s.dur += 0.2;
    s.pierce += 1;
  }
  if (keeper === "bram") {
    s.maxHp += 30;
    s.armor += 1;
  }
  if (keeper === "ivy") s.regen += 0.5;
  if (keeper === "sable") {
    s.speed += 0.1;
    s.magnet += 0.6;
  }
  return s;
}

export function weaponById(id: string): Weapon {
  const w = WEAPONS.find((x) => x.id === id);
  if (!w) throw new Error(`no weapon ${id}`);
  return w;
}

export function charmById(id: string): Charm {
  const c = CHARMS.find((x) => x.id === id);
  if (!c) throw new Error(`no charm ${id}`);
  return c;
}

/** A weapon's raw numbers at a level, before charms. */
export function weaponAt(id: WeaponId, level: number): WStat {
  const w = weaponById(id);
  const s = { ...w.base };
  for (let i = 0; i < Math.min(level, WEAPON_MAX) - 1; i++) {
    const u = w.ups[i];
    if (!u) continue;
    for (const k of Object.keys(u) as (keyof WStat)[]) s[k] += u[k] ?? 0;
  }
  return s;
}

/** Final numbers once charms, the keeper and an awakening are applied. */
export function weaponFinal(id: WeaponId, level: number, st: Stats, awake: boolean): WStat {
  const s = weaponAt(id, level);
  s.dmg *= st.might * (awake ? 1.6 : 1);
  s.cd = Math.max(0.12, s.cd * st.haste * (awake ? 0.85 : 1));
  s.area *= st.area * (awake ? 1.3 : 1);
  s.count += st.amount + (awake ? 1 : 0);
  s.speed *= id === "thorns" ? 1 : st.dur;
  s.dur *= st.dur;
  if (id === "arrows") s.pierce += st.pierce;
  if (awake && id === "embers") {
    s.area *= 1.6;
    s.dur *= 2;
  }
  if (awake && id === "comet") s.count += 4;
  if (awake && id === "bell") s.area *= 1.5;
  return s;
}

const UNITS: Partial<Record<WeaponId, [string, string]>> = {
  arrows: ["arrow", "arrows"],
  thorns: ["thorn", "thorns"],
  fireflies: ["firefly", "fireflies"],
  comet: ["star", "stars"],
  kite: ["kite", "kites"],
  bell: ["ring", "rings"],
  flare: ["pulse", "pulses"],
  embers: ["ember", "embers"],
};

let unitFor: WeaponId = "arrows";

const STAT_WORDS: Record<keyof WStat, (v: number) => string> = {
  dmg: (v) => `+${v} damage`,
  cd: (v) => `${Math.abs(v)}s faster`,
  area: (v) => `+${v} reach`,
  count: (v) => {
    const u = UNITS[unitFor] ?? ["shot", "shots"];
    return v === 1 ? `one more ${u[0]}` : `${v} more ${u[1]}`;
  },
  pierce: (v) => `pierces ${v} more`,
  speed: (v) => `+${v} speed`,
  dur: (v) => `lasts ${v}s longer`,
  knock: (v) => `+${v} push`,
};

/** Card text for taking a weapon to the given level. */
export function weaponUpText(id: WeaponId, nextLevel: number): string {
  const w = weaponById(id);
  if (nextLevel <= 1) return w.text;
  const u = w.ups[nextLevel - 2] ?? {};
  unitFor = id;
  const parts = (Object.keys(u) as (keyof WStat)[]).map((k) => STAT_WORDS[k](u[k] ?? 0));
  if (!parts.length) return w.text;
  const t = parts.join(", ");
  return `${t[0]!.toUpperCase()}${t.slice(1)}.`;
}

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
  wisp: { kind: "wisp", name: "Wisp", hp: 6, speed: 64, r: 7, dmg: 5, xp: 1, text: "Quick and frail. They come in clouds.", color: "#7a86d8" },
  shade: { kind: "shade", name: "Shade", hp: 15, speed: 44, r: 10, dmg: 8, xp: 1, text: "The common dark. Slow, patient, many.", color: "#3c3466" },
  bat: { kind: "bat", name: "Dusk Bat", hp: 9, speed: 105, r: 7, dmg: 6, xp: 1, text: "Flies in a straight line, in flocks.", color: "#5a4a7a" },
  brute: { kind: "brute", name: "Hulk", hp: 80, speed: 30, r: 17, dmg: 16, xp: 5, text: "Big and slow, and hard to push.", color: "#2c2450" },
  spitter: { kind: "spitter", name: "Spitter", hp: 28, speed: 40, r: 11, dmg: 9, xp: 3, text: "Keeps its distance and spits dark.", color: "#4a2a5a" },
  splitter: { kind: "splitter", name: "Mirror Shade", hp: 36, speed: 42, r: 13, dmg: 10, xp: 2, text: "Breaks into two wisps when it falls.", color: "#46407a" },
  wraith: { kind: "wraith", name: "Wraith", hp: 50, speed: 72, r: 11, dmg: 12, xp: 3, text: "Fast and late. Arrives after the eighth minute.", color: "#2a2040" },
  moth: { kind: "moth", name: "Moth Queen", hp: 2600, speed: 52, r: 34, dmg: 18, xp: 60, text: "Rises at five minutes. Calls wisps and dives.", color: "#6a4a9a", boss: true },
  warden: { kind: "warden", name: "Hollow Warden", hp: 8000, speed: 42, r: 38, dmg: 22, xp: 120, text: "Rises at ten minutes. Throws rings of dark.", color: "#3a3060", boss: true },
  eclipse: { kind: "eclipse", name: "The Eclipse", hp: 18000, speed: 46, r: 44, dmg: 28, xp: 200, text: "Rises at fifteen minutes and dims your light. Beat it to bring the dawn.", color: "#140f24", boss: true },
};

export const BOSS_ORDER: EnemyKind[] = ["moth", "warden", "eclipse"];

/** Shadows grow tougher as the night goes on. */
export function hpScale(seconds: number): number {
  const m = seconds / 60;
  return 1 + m * 0.13 + Math.pow(m / 10, 2) * 0.9;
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

/** Spawns per second, and the most shadows on the field at once. */
export function spawnRate(seconds: number, moon: number): { rate: number; cap: number } {
  const m = seconds / 60;
  return { rate: (1.3 + m * 0.5) * (1 + moon * 0.06), cap: Math.min(320, Math.floor(70 + m * 16 + moon * 6)) };
}

// ---- Moons ----

export const MOONS: string[] = [
  "Shadows have 15% more health.",
  "Shadows hit 10% harder.",
  "Elites come twice as often.",
  "Shadows move 8% faster.",
  "More shadows at once.",
  "Hearts drop half as often.",
  "Bosses have 30% more health.",
  "Shadows have 25% more health again.",
  "Spitters spit twice.",
  "No second wind.",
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
    hp: (moon >= 1 ? 1.15 : 1) * (moon >= 8 ? 1.25 : 1),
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

// ---- Levels and offers ----

/** Sparks needed to go from this level to the next. */
export function xpNeed(level: number): number {
  const k = level - 1;
  return Math.floor(5 + k * 6 + Math.pow(k, 1.5) * 1.2);
}

export type Offer =
  | { t: "weapon"; id: WeaponId; level: number }
  | { t: "charm"; id: CharmId; level: number }
  | { t: "heal" }
  | { t: "gold" };

export function offerName(o: Offer): string {
  if (o.t === "weapon") return o.level > 1 ? `${weaponById(o.id).name} ${o.level}` : `${weaponById(o.id).name} (new)`;
  if (o.t === "charm") return o.level > 1 ? `${charmById(o.id).name} ${o.level}` : `${charmById(o.id).name} (new)`;
  return o.t === "heal" ? "Warm supper" : "Bag of sparks";
}

export function offerText(o: Offer): string {
  if (o.t === "weapon") return weaponUpText(o.id, o.level);
  if (o.t === "charm") return charmById(o.id).text;
  return o.t === "heal" ? "Heal 40 health." : "500 points.";
}

/** Everything that could be offered at this level-up. */
export function offerPool(weapons: Levels, charms: Levels): Offer[] {
  const pool: Offer[] = [];
  const wCount = Object.keys(weapons).length;
  const cCount = Object.keys(charms).length;
  for (const w of WEAPONS) {
    const l = lv(weapons, w.id);
    if (l > 0 ? l < WEAPON_MAX : wCount < SLOTS) pool.push({ t: "weapon", id: w.id, level: l + 1 });
  }
  for (const c of CHARMS) {
    const l = lv(charms, c.id);
    if (l > 0 ? l < c.max : cCount < SLOTS) pool.push({ t: "charm", id: c.id, level: l + 1 });
  }
  return pool;
}

/** Three choices, four with luck. Upgrades to what you own are more likely than new things. */
export function offers(rng: Rand, weapons: Levels, charms: Levels, luck: number): Offer[] {
  const pool = offerPool(weapons, charms);
  const n = rng.chance(Math.max(0, luck - 1) * 1.5) ? 4 : 3;
  const out: Offer[] = [];
  while (out.length < n && pool.length) {
    const weights = pool.map((o): [Offer, number] => [o, o.t === "weapon" ? (o.level > 1 ? 1.6 : 1.1) : o.t === "charm" ? (o.level > 1 ? 1.2 : 0.9) : 0.3]);
    const o = rng.weighted(weights);
    out.push(o);
    pool.splice(pool.indexOf(o), 1);
  }
  if (out.length < 2) out.push({ t: "heal" }, { t: "gold" });
  return out.slice(0, Math.max(n, 2));
}

/** Weapons at their top level with their paired charm owned, not yet awakened. */
export function canAwaken(weapons: Levels, charms: Levels, awake: string[]): WeaponId[] {
  return WEAPONS.filter((w) => lv(weapons, w.id) >= WEAPON_MAX && lv(charms, w.charm) > 0 && !awake.includes(w.id)).map((w) => w.id);
}

// ---- Feats ----

export interface Feat {
  id: string;
  name: string;
  text: string;
}

export const FEATS: Feat[] = [
  { id: "dawn", name: "First light", text: "See the dawn." },
  { id: "allkeepers", name: "Whole household", text: "See the dawn with all five keepers." },
  { id: "moon5", name: "Half moon", text: "See the dawn under moon 5." },
  { id: "moon10", name: "Full moon", text: "See the dawn under moon 10." },
  { id: "k1000", name: "Lamplight", text: "Put out 1 000 shadows in one night." },
  { id: "k5000", name: "Bonfire", text: "Put out 5 000 shadows in one night." },
  { id: "awake", name: "Awakened", text: "Awaken a weapon." },
  { id: "awake3", name: "Choir", text: "Awaken three weapons in one night." },
  { id: "full", name: "Full pack", text: "Fill all ten slots." },
  { id: "endless30", name: "Long night", text: "Last 30 minutes in Endless night." },
  { id: "nowind", name: "Steady hands", text: "Beat the Eclipse without your second wind." },
  { id: "untouched", name: "Untouched", text: "Take no damage in the first three minutes." },
  { id: "lvl50", name: "Bright soul", text: "Reach level 50." },
  { id: "chests", name: "Treasure keeper", text: "Open 8 chests in one night." },
];

export function moonScore(base: number, moon: number): number {
  return Math.floor(base * moonMods(moon).score);
}
