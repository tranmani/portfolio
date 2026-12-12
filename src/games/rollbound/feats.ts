/**
 * Rollbound's achievements and lifetime records. Four of them open other
 * classes (three more are bought with Soul Shards, see meta.ts); winning a run at the highest Peril open opens the next Peril.
 */
import { Journal, type Feat, type Rec } from "../core/journal";
import { ACTS, KITS, MAX_PERIL } from "./content";
import type { Run } from "./logic";

export interface FeatCtx {
  r: Run;
  daily: boolean;
  /** Wins per kit, lifetime. */
  kitWins: (kit: string) => number;
}

const wilds = (r: Run) => r.dice.reduce((n, d) => n + d.filter((f) => f.mod === "wild").length, 0);
const topTome = (r: Run) => Math.max(0, ...Object.values(r.tomes).map((v) => v ?? 0));

export const FEATS: Feat<FeatCtx>[] = [
  { id: "first", name: "First Blood", text: "Win a battle.", test: (c) => c.r.kills >= 1 },
  { id: "warden", name: "Chain Breaker", text: "Defeat The Warden, boss of Act 1.", opens: "the Smith class", test: (c) => c.r.bosses >= 1 },
  { id: "mirror", name: "Glass Breaker", text: "Defeat the Mirror Mage, boss of Act 2.", opens: "the Mystic class", test: (c) => c.r.bosses >= 2 },
  { id: "king", name: "Kingslayer", text: "Defeat the Hollow King and win a run.", opens: "the Knight class", test: (c) => c.r.bosses >= 3 },
  { id: "five", name: "Five of a Kind", text: "Attack with Five of a Kind.", opens: "the Gambler class", test: (c) => c.r.fives >= 1 },
  { id: "hit250", name: "Heavy Hitter", text: "Deal 250 DMG in one attack.", test: (c) => c.r.bestHit >= 250 },
  { id: "hit1000", name: "Overkill", text: "Deal 1000 DMG in one attack.", test: (c) => c.r.bestHit >= 1000 },
  { id: "belt", name: "Full Belt", text: "Carry 6 relics at once.", test: (c) => c.r.charms.length >= 6 },
  { id: "rich", name: "Dragon Hoard", text: "Hold 300 gold at once.", test: (c) => c.r.gold >= 300 },
  { id: "scholar", name: "Scholar", text: "Raise one hand to Lv5 with Skill Books.", test: (c) => topTome(c.r) >= 4 },
  { id: "wild", name: "Wild Card", text: "Own 4 Wild faces at once.", test: (c) => wilds(c.r) >= 4 },
  { id: "clean", name: "Untouched", text: "Win 6 battles in one run without taking damage in them.", test: (c) => c.r.flawless >= 6 },
  { id: "endless", name: "Into the Endless", text: "Clear Endless 1.", test: (c) => c.r.act >= ACTS + 1 },
  { id: "endless4", name: "No End in Sight", text: "Reach Endless 4.", test: (c) => c.r.act >= ACTS + 3 },
  { id: "peril5", name: "Daredevil", text: "Win a run at Ascension 5 or higher.", test: (c) => c.r.bosses >= 3 && c.r.peril >= 5 },
  { id: "peril10", name: "Ascension Master", text: `Win a run at Ascension ${MAX_PERIL}.`, test: (c) => c.r.bosses >= 3 && c.r.peril >= MAX_PERIL },
  { id: "kits", name: "Jack of All Classes", text: "Win a run with every class.", test: (c) => KITS.every((k) => c.kitWins(k.id) > 0) },
  { id: "daily", name: "Daily Roller", text: "Win a Daily run.", test: (c) => c.daily && c.r.bosses >= 3 },
];

export const RECORDS: Rec[] = [
  { key: "runs", label: "Runs" },
  { key: "wins", label: "Wins" },
  { key: "kills", label: "Enemies slain" },
  { key: "bosses", label: "Bosses defeated" },
  { key: "bestHit", label: "Best attack" },
  { key: "dealt", label: "Damage dealt" },
  { key: "fives", label: "Five of a Kind" },
  { key: "endless", label: "Furthest Endless", show: (n) => `Endless ${n}` },
];

export const journal = new Journal<FeatCtx>("rollbound", FEATS, RECORDS);

/** Highest Peril the player may pick. */
export const perilOpen = (): number => Math.min(MAX_PERIL, journal.stat("perilOpen"));

/** A class is open from the start, by its achievement, or once bought with Soul Shards. */
export const kitOpen = (id: string): boolean => {
  const k = KITS.find((x) => x.id === id);
  if (!k) return false;
  if (k.feat) return journal.has(k.feat);
  if (k.cost) return journal.stat(`kit:${id}`) > 0;
  return true;
};
