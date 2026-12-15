import type { Rand } from "../core/rng";
import { BONDS, LIMIT_MAX, limitCd, limitDmg } from "./bonds";
import { moonMods } from "./enemies";

export * from "./enemies";

/**
 * Lantern Night's data and the rules that need no screen: keepers, weapons,
 * charms, awakenings, feats and the level curve. Shadows and moons live in
 * enemies.ts and are re-exported here. The simulation and the panels both
 * read from here, so a number shown in a card is the number the game uses.
 */

export type WeaponId = "flare" | "arrows" | "bell" | "thorns" | "fireflies" | "comet" | "kite" | "embers";
export type CharmId = "wick" | "oil" | "glass" | "wings" | "heart" | "moth" | "clock" | "echo" | "clover" | "iron";
export type KeeperId = "wren" | "oren" | "bram" | "ivy" | "sable";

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
    text: "AoE pulse that burns nearby enemies.",
    base: { ...W0, dmg: 9, cd: 1.15, area: 52, knock: 18 },
    ups: [{ area: 8 }, { dmg: 4 }, { cd: -0.12 }, { area: 10 }, { dmg: 5 }, { cd: -0.12 }, { area: 12, dmg: 6 }],
    charm: "glass",
    awake: "Sunrise",
    awakeText: "Bigger AoE pulse that heals 1 HP each time it fires.",
    color: "#ffd77a",
  },
  {
    id: "arrows",
    name: "Ash Arrows",
    text: "Fires piercing arrows at the nearest enemy.",
    base: { ...W0, dmg: 11, cd: 0.9, count: 1, pierce: 1, speed: 300, dur: 1.4 },
    ups: [{ count: 1 }, { dmg: 5 }, { pierce: 1 }, { count: 1 }, { cd: -0.15 }, { dmg: 6, pierce: 1 }, { count: 1 }],
    charm: "clock",
    awake: "Star Volley",
    awakeText: "Every volley also fires a 360° ring of arrows.",
    color: "#c9f0ff",
  },
  {
    id: "bell",
    name: "Bell Toll",
    text: "Shockwave AoE with heavy knockback.",
    base: { ...W0, dmg: 16, cd: 3.2, area: 120, knock: 70, speed: 220 },
    ups: [{ dmg: 7 }, { area: 25 }, { cd: -0.4 }, { count: 1 }, { dmg: 9 }, { area: 30 }, { cd: -0.5, dmg: 10 }],
    charm: "heart",
    awake: "Cathedral Bell",
    awakeText: "Double range, and every hit heals 1 HP (up to 8 per wave).",
    color: "#ffe6a8",
  },
  {
    id: "thorns",
    name: "Thorn Ring",
    text: "Orbiting blades that damage on contact.",
    base: { ...W0, dmg: 8, cd: 0.45, area: 56, count: 2, speed: 3.2 },
    ups: [{ count: 1 }, { dmg: 4 }, { area: 10 }, { count: 1 }, { speed: 0.8 }, { dmg: 5 }, { count: 1, area: 10 }],
    charm: "iron",
    awake: "Briar Crown",
    awakeText: "Thorns aura: enemies that touch you take heavy damage.",
    color: "#9be07a",
  },
  {
    id: "fireflies",
    name: "Firefly Swarm",
    text: "Homing projectiles.",
    base: { ...W0, dmg: 10, cd: 1.6, count: 2, speed: 190, dur: 3 },
    ups: [{ count: 1 }, { dmg: 4 }, { cd: -0.2 }, { count: 1 }, { dmg: 5 }, { count: 1 }, { cd: -0.25, dmg: 6 }],
    charm: "moth",
    awake: "Glow Storm",
    awakeText: "Homing projectiles explode on hit for AoE damage.",
    color: "#f4ff7a",
  },
  {
    id: "comet",
    name: "Falling Star",
    text: "Random AoE strikes on enemies on screen.",
    base: { ...W0, dmg: 24, cd: 2.4, area: 34, count: 1 },
    ups: [{ count: 1 }, { dmg: 10 }, { area: 10 }, { cd: -0.4 }, { count: 1 }, { dmg: 14 }, { count: 1, area: 12 }],
    charm: "clover",
    awake: "Meteor Shower",
    awakeText: "+5 strikes per volley.",
    color: "#ffb36b",
  },
  {
    id: "kite",
    name: "Paper Kite",
    text: "Boomerang that flies forward and returns.",
    base: { ...W0, dmg: 13, cd: 1.8, area: 12, count: 1, speed: 230, pierce: 99 },
    ups: [{ dmg: 5 }, { count: 1 }, { speed: 40 }, { area: 4 }, { dmg: 6 }, { count: 1 }, { cd: -0.4, dmg: 8 }],
    charm: "wings",
    awake: "Swallow Kites",
    awakeText: "Boomerangs fly in all directions.",
    color: "#ff9ac4",
  },
  {
    id: "embers",
    name: "Ember Trail",
    text: "Leaves a burning trail where you walk (DoT).",
    base: { ...W0, dmg: 5, cd: 0.32, area: 18, dur: 2.2 },
    ups: [{ dur: 0.6 }, { dmg: 2 }, { area: 5 }, { dur: 0.8 }, { dmg: 3 }, { area: 6 }, { dmg: 4, dur: 1 }],
    charm: "oil",
    awake: "Wildfire",
    awakeText: "2x trail size, 2x burn duration.",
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
  { id: "wick", name: "Long Wick", text: "+10% DMG.", max: 5 },
  { id: "oil", name: "Clean Oil", text: "-7% Cooldown.", max: 5 },
  { id: "glass", name: "Lens Glass", text: "+10% Area.", max: 5 },
  { id: "wings", name: "Feather Boots", text: "+8% Move Speed.", max: 5 },
  { id: "heart", name: "Warm Heart", text: "+20 Max HP, heals 20 HP.", max: 5 },
  { id: "moth", name: "Moth Lure", text: "+30% Pickup Range.", max: 5 },
  { id: "clock", name: "Slow Clock", text: "+10% Projectile Speed, +10% Duration.", max: 5 },
  { id: "echo", name: "Echo Shell", text: "+1 Projectile on every weapon.", max: 2 },
  { id: "clover", name: "Clover", text: "+10% Luck and +2% Crit Chance: more chests, heals, XP and crits.", max: 5 },
  { id: "iron", name: "Iron Coat", text: "+1 Armor.", max: 5 },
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
  { id: "wren", name: "Wren", title: "the lamplighter", start: "flare", perk: "+20% Area.", color: "#e8a040" },
  { id: "oren", name: "Oren", title: "the archer", start: "arrows", perk: "+20% Projectile Speed, +1 Pierce, +5% Crit Chance.", color: "#5aa0d8" },
  { id: "bram", name: "Bram", title: "the bellringer", start: "bell", perk: "+30 Max HP, +1 Armor.", color: "#b0705a" },
  { id: "ivy", name: "Ivy", title: "the gardener", start: "thorns", perk: "+0.5 HP/s Regen.", color: "#5aa868" },
  { id: "sable", name: "Sable", title: "the firefly keeper", start: "fireflies", perk: "+10% Move Speed, +60% Pickup Range.", color: "#9a78d0" },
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
  /** Crit Chance, 0..1. */
  crit: number;
  /** Crit DMG multiplier. */
  critDmg: number;
}

export type Levels = Partial<Record<string, number>>;

export function lv(l: Levels, id: string): number {
  return l[id] ?? 0;
}

// ---- The Lantern Workshop: small permanent upgrades bought with embers ----

export type WorkId = "hearth" | "whet" | "boots" | "lens" | "oilcan" | "leaves" | "dust" | "candles";

export interface Work {
  id: WorkId;
  name: string;
  text: string;
  max: number;
  /** Picture name under /games/lantern-night/. */
  icon: string;
}

export const WORKS: Work[] = [
  { id: "hearth", name: "Hearthstone", text: "+8 Max HP per rank", max: 5, icon: "c-heart" },
  { id: "whet", name: "Whetstone", text: "+5% DMG per rank", max: 5, icon: "c-wick" },
  { id: "oilcan", name: "Oil can", text: "-3% Cooldown per rank", max: 4, icon: "c-oil" },
  { id: "lens", name: "Lens polish", text: "+6% Area per rank", max: 4, icon: "c-glass" },
  { id: "boots", name: "Soft boots", text: "+4% Move Speed per rank", max: 4, icon: "c-wings" },
  { id: "dust", name: "Moth dust", text: "+15% Pickup Range per rank", max: 3, icon: "c-moth" },
  { id: "leaves", name: "Four leaves", text: "+8% Luck per rank", max: 3, icon: "c-clover" },
  { id: "candles", name: "Spare candles", text: "+1 Reroll per run", max: 3, icon: "c-clock" },
];

/** Embers for the next rank of a workshop upgrade. */
export function workCost(rank: number): number {
  return 30 + rank * 45;
}

/** Embers a finished night pays: one for every 200 points. */
export function embersFor(score: number): number {
  return Math.max(1, Math.floor(score / 200));
}

export function stats(keeper: KeeperId, charms: Levels, shop: Levels = {}, relics: readonly string[] = []): Stats {
  const c = (id: CharmId) => lv(charms, id);
  const k = (id: WorkId) => lv(shop, id);
  const s: Stats = {
    might: 1 + 0.1 * c("wick") + 0.05 * k("whet"),
    haste: Math.pow(0.93, c("oil")) * Math.pow(0.97, k("oilcan")),
    area: 1 + 0.1 * c("glass") + 0.06 * k("lens"),
    speed: 1 + 0.08 * c("wings") + 0.04 * k("boots"),
    maxHp: 100 + 20 * c("heart") + 8 * k("hearth"),
    magnet: 1 + 0.3 * c("moth") + 0.15 * k("dust"),
    dur: 1 + 0.1 * c("clock"),
    amount: c("echo"),
    luck: 1 + 0.1 * c("clover") + 0.08 * k("leaves"),
    armor: c("iron"),
    regen: 0,
    pierce: 0,
    crit: 0.05 + 0.02 * c("clover"),
    critDmg: 2,
  };
  if (keeper === "wren") s.area += 0.2;
  if (keeper === "oren") {
    s.dur += 0.2;
    s.pierce += 1;
    s.crit += 0.05;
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
  // Boss relics. Night Bloom, Moon Sickle and Ever Lamp work inside the night itself.
  const has = (id: string) => relics.includes(id);
  if (has("eye")) s.crit += 0.12;
  if (has("fang")) s.critDmg += 0.6;
  if (has("star")) s.amount += 1;
  if (has("glass")) s.haste *= 0.9;
  if (has("mirror")) s.area += 0.2;
  if (has("coin")) {
    s.luck += 0.25;
    s.crit += 0.05;
  }
  if (has("shell")) {
    s.armor += 3;
    s.maxHp += 40;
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
export function weaponFinal(id: WeaponId, level: number, st: Stats, awake: boolean, limit = 0): WStat {
  const s = weaponAt(id, level);
  s.dmg *= st.might * (awake ? 1.6 : 1) * limitDmg(limit);
  s.cd = Math.max(0.12, s.cd * st.haste * (awake ? 0.85 : 1) * limitCd(limit));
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
  arrows: ["Projectile", "Projectiles"],
  thorns: ["Blade", "Blades"],
  fireflies: ["Projectile", "Projectiles"],
  comet: ["Strike", "Strikes"],
  kite: ["Boomerang", "Boomerangs"],
  bell: ["Wave", "Waves"],
  flare: ["Pulse", "Pulses"],
  embers: ["Trail", "Trails"],
};

let unitFor: WeaponId = "arrows";

const STAT_WORDS: Record<keyof WStat, (v: number) => string> = {
  dmg: (v) => `+${v} DMG`,
  cd: (v) => `-${Math.abs(v)}s Cooldown`,
  area: (v) => `+${v} Area`,
  count: (v) => {
    const u = UNITS[unitFor] ?? ["Projectile", "Projectiles"];
    return v === 1 ? `+1 ${u[0]}` : `+${v} ${u[1]}`;
  },
  pierce: (v) => `+${v} Pierce`,
  speed: (v) => `+${v} Projectile Speed`,
  dur: (v) => `+${v}s Duration`,
  knock: (v) => `+${v} Knockback`,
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


// ---- Levels and offers ----

/** Sparks needed to go from this level to the next. */
export function xpNeed(level: number): number {
  const k = level - 1;
  return Math.floor(5 + k * 6 + Math.pow(k, 1.5) * 1.2);
}

export type Offer =
  | { t: "weapon"; id: WeaponId; level: number }
  | { t: "charm"; id: CharmId; level: number }
  | { t: "limit"; id: WeaponId; level: number }
  | { t: "heal" }
  | { t: "gold" };

export function offerName(o: Offer): string {
  if (o.t === "weapon") return o.level > 1 ? `${weaponById(o.id).name} ${o.level}` : `${weaponById(o.id).name} (new)`;
  if (o.t === "charm") return o.level > 1 ? `${charmById(o.id).name} ${o.level}` : `${charmById(o.id).name} (new)`;
  if (o.t === "limit") return `${weaponById(o.id).awake} +${o.level}`;
  return o.t === "heal" ? "Heal" : "Bonus Score";
}

export function offerText(o: Offer, weapons: Levels = {}): string {
  if (o.t === "weapon") return weaponUpText(o.id, o.level) + bondHint(o.id, weapons);
  if (o.t === "charm") return charmById(o.id).text;
  if (o.t === "limit") return `Limit Break: +${Math.round((limitDmg(o.level) - limitDmg(o.level - 1)) * 100)}% of base DMG, -3% Cooldown (never below 0.12s).`;
  return o.t === "heal" ? "Restore 40 HP." : "+500 Score.";
}

/** " Bond: Kindle with Embers." for each owned weapon this one pairs with. */
export function bondHint(id: WeaponId, weapons: Levels): string {
  const names = BONDS.filter((b) => (b.a === id && lv(weapons, b.b)) || (b.b === id && lv(weapons, b.a))).map((b) => `${b.name} with ${weaponById(b.a === id ? b.b : b.a).name}`);
  return names.length ? ` Bond: ${names.join(", ")}.` : "";
}

/** Everything that could be offered at this level-up. */
export function offerPool(weapons: Levels, charms: Levels, awake: readonly string[] = [], limit: Levels = {}, banned: readonly string[] = []): Offer[] {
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
  // Evolved weapons keep growing, so late level-ups are never empty.
  for (const id of awake) {
    const l = lv(limit, id);
    if (l < LIMIT_MAX) pool.push({ t: "limit", id: id as WeaponId, level: l + 1 });
  }
  return banned.length ? pool.filter((o) => !banned.includes(offerKey(o))) : pool;
}

/**
 * What a banish removes: a weapon and its limit breaks share one key, so a
 * banished weapon never comes back in any form. Heal and gold cannot be banished.
 */
export function offerKey(o: Offer): string {
  return o.t === "heal" || o.t === "gold" ? o.t : o.id;
}

function weight(o: Offer): number {
  return o.t === "weapon" ? (o.level > 1 ? 1.6 : 1.1) : o.t === "charm" ? (o.level > 1 ? 1.2 : 0.9) : o.t === "limit" ? 1.3 : 0.3;
}

/** Three choices, four with luck. Upgrades to what you own are more likely than new things. */
export function offers(rng: Rand, weapons: Levels, charms: Levels, luck: number, awake: readonly string[] = [], limit: Levels = {}, banned: readonly string[] = []): Offer[] {
  const pool = offerPool(weapons, charms, awake, limit, banned);
  const n = rng.chance(Math.max(0, luck - 1) * 1.5) ? 4 : 3;
  const out: Offer[] = [];
  while (out.length < n && pool.length) {
    const o = rng.weighted(pool.map((o): [Offer, number] => [o, weight(o)]));
    out.push(o);
    pool.splice(pool.indexOf(o), 1);
  }
  if (out.length < 2) out.push({ t: "heal" }, { t: "gold" });
  return out.slice(0, Math.max(n, 2));
}

/**
 * One new choice for the slot a banish emptied: drawn from the same pool and
 * weights, never one already on screen. Heal, then gold, when the pool is dry;
 * null when both are already showing.
 */
export function offerFor(rng: Rand, shown: readonly Offer[], weapons: Levels, charms: Levels, awake: readonly string[], limit: Levels, banned: readonly string[]): Offer | null {
  const keys = shown.map(offerKey);
  const pool = offerPool(weapons, charms, awake, limit, banned).filter((o) => !keys.includes(offerKey(o)));
  if (pool.length) return rng.weighted(pool.map((o): [Offer, number] => [o, weight(o)]));
  if (!keys.includes("heal")) return { t: "heal" };
  return keys.includes("gold") ? null : { t: "gold" };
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
  { id: "dawn", name: "First light", text: "Win a run." },
  { id: "allkeepers", name: "Whole household", text: "Win with all five heroes." },
  { id: "moon5", name: "Half moon", text: "Win on Difficulty 5." },
  { id: "moon10", name: "Full moon", text: "Win on Difficulty 10." },
  { id: "k1000", name: "Lamplight", text: "1 000 kills in one run." },
  { id: "k5000", name: "Bonfire", text: "5 000 kills in one run." },
  { id: "awake", name: "Evolution", text: "Evolve a weapon." },
  { id: "awake3", name: "Choir", text: "Evolve three weapons in one run." },
  { id: "full", name: "Full pack", text: "Fill all ten inventory slots." },
  { id: "endless30", name: "Long night", text: "Survive 30 minutes in Endless." },
  { id: "nowind", name: "Steady hands", text: "Kill a Night's final boss without using your Revive." },
  { id: "untouched", name: "No Hit", text: "Take no damage in the first three minutes." },
  { id: "lvl50", name: "Bright soul", text: "Reach level 50." },
  { id: "chests", name: "Treasure keeper", text: "Open 8 chests in one run." },
  { id: "shrines", name: "Pilgrim", text: "Light 3 lantern shrines in one run." },
  { id: "moth", name: "Gilded wings", text: "Catch a treasure moth." },
];

export function moonScore(base: number, moon: number): number {
  return Math.floor(base * moonMods(moon).score);
}
