import { Rand, hashString } from "../core/rng";
import { BOSS_LEAD, isBossSector } from "./content";
import type { World } from "./world";

/**
 * Sector contracts: one optional goal per sector, rolled from the run seed,
 * so a Daily sector asks the same of everyone. Meeting it pays at the gate:
 * an extra upgrade pick, scrap or hull. The goals pull the player away from
 * the safe line (graze bullets, kill fast, let nothing through), which is
 * where the run's choices come from.
 */

export type ContractId = "clean" | "graze" | "combo" | "sweep" | "kills" | "boss";
export type Reward = "pick" | "scrap" | "repair";
export type DealState = "on" | "met" | "lost";

export interface Contract {
  id: ContractId;
  goal: number;
  reward: Reward;
}

/** What the sector has counted toward its contract. */
export interface Tally {
  kills: number;
  /** Foes that entered the sector, so a kill quota the waves could not supply can still be met by killing every one. */
  spawned: number;
  grazes: number;
  combo: number;
  /** Gunships that left alive. */
  escaped: number;
  /** Seconds the boss took, or -1 while it stands. */
  bossT: number;
}

export const newTally = (): Tally => ({ kills: 0, spawned: 0, grazes: 0, combo: 0, escaped: 0, bossT: -1 });

/** Repair paid by a hull contract, as a share of Max HP. */
export const DEAL_REPAIR = 0.25;

export const dealScrap = (sector: number): number => 30 + 5 * sector;

const PLAIN: [ContractId, number][] = [
  ["clean", 1],
  ["graze", 1.2],
  ["combo", 1],
  ["sweep", 1.2],
  ["kills", 1.2],
];

export function contractFor(seed: number, sector: number): Contract {
  const r = new Rand(hashString(`${seed}:${sector}:contract`));
  if (isBossSector(sector)) return { id: "boss", goal: 70 + 5 * Math.floor(sector / 4), reward: "pick" };
  const id = sector === 1 ? "kills" : r.weighted(PLAIN);
  switch (id) {
    case "clean":
      return { id, goal: 0, reward: "pick" };
    case "graze":
      return { id, goal: 14 + 2 * sector, reward: "repair" };
    case "combo":
      return { id, goal: Math.min(40, 12 + 2 * sector), reward: r.chance(0.5) ? "scrap" : "repair" };
    case "sweep":
      return { id, goal: 1 + Math.floor(sector / 6), reward: "pick" };
    default:
      return { id: "kills", goal: 24 + 5 * sector, reward: r.chance(0.5) ? "scrap" : "pick" };
  }
}

export function contractText(c: Contract): string {
  switch (c.id) {
    case "clean":
      return "Take no hits";
    case "graze":
      return `Graze ${c.goal} bullets`;
    case "combo":
      return `Reach a ${c.goal} combo`;
    case "sweep":
      return c.goal === 1 ? "Let at most 1 gunship escape" : `Let at most ${c.goal} gunships escape`;
    case "kills":
      return `Destroy ${c.goal} foes or all of them`;
    case "boss":
      return `Down the boss within ${c.goal}s`;
  }
}

export function rewardText(c: Contract, sector: number): string {
  if (c.reward === "pick") return "+1 upgrade pick";
  if (c.reward === "scrap") return `+${dealScrap(sector)} scrap`;
  return `+${Math.round(DEAL_REPAIR * 100)}% hull`;
}

/** Seconds the boss has been up, counted from the end of the lead-in waves. */
const bossClock = (t: number): number => Math.max(0, t - BOSS_LEAD);

/** Where the contract stands now; "on" goals that only settle at the gate (no hits, few escapes) count as met there. */
export function dealState(w: Pick<World, "deal" | "tally" | "hurt" | "t">, end = false): DealState {
  const c = w.deal;
  const t = w.tally;
  switch (c.id) {
    case "clean":
      return w.hurt ? "lost" : end ? "met" : "on";
    case "sweep":
      return t.escaped > c.goal ? "lost" : end ? "met" : "on";
    case "graze":
      return t.grazes >= c.goal ? "met" : end ? "lost" : "on";
    case "combo":
      return t.combo >= c.goal ? "met" : end ? "lost" : "on";
    case "kills":
      if (t.kills >= c.goal) return "met";
      if (!end) return "on";
      return t.spawned > 0 && t.kills >= t.spawned ? "met" : "lost";
    case "boss":
      if (t.bossT >= 0) return t.bossT <= c.goal ? "met" : "lost";
      return end || bossClock(w.t) > c.goal ? "lost" : "on";
  }
}

/** Short progress for the HUD, such as "12/25". */
export function dealProgress(w: Pick<World, "deal" | "tally" | "hurt" | "t">): string {
  const c = w.deal;
  const t = w.tally;
  switch (c.id) {
    case "clean":
      return "";
    case "sweep":
      return `${t.escaped}/${c.goal}`;
    case "graze":
      return `${Math.min(t.grazes, c.goal)}/${c.goal}`;
    case "combo":
      return `${Math.min(t.combo, c.goal)}/${c.goal}`;
    case "kills":
      return `${Math.min(t.kills, c.goal)}/${c.goal}`;
    case "boss":
      return t.bossT >= 0 ? "" : `${Math.max(0, Math.ceil(c.goal - bossClock(w.t)))}s`;
  }
}

/** One line for the screen-reader status, such as "Contract: Graze 20 bullets, 12/20, pays +25% hull." */
export function dealSay(w: Pick<World, "deal" | "tally" | "hurt" | "t" | "sector" | "dealSaid">): string {
  if (w.dealSaid === "met") return `Contract met: ${rewardText(w.deal, w.sector)}.`;
  if (w.dealSaid === "lost") return "Contract lost.";
  const p = dealProgress(w);
  return `Contract: ${contractText(w.deal)}${p ? `, ${p}` : ""}, pays ${rewardText(w.deal, w.sector)}.`;
}
