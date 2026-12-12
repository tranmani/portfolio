import { Rand, hashString } from "../core/rng";
import { isBossSector } from "./content";

/**
 * Rift routes: after each hangar the player picks which lane of the rift to
 * fly next. Each route bends the sector (more elites, faster waves, scrap
 * fields) and pays for it in score, scrap or extra upgrade picks. Pure data
 * and seeded offers, so a resumed hangar and a Daily show the same choices.
 */

export type RiftId = "lane" | "nest" | "salvage" | "gauntlet" | "storm" | "hunt" | "glass";

export interface Rift {
  id: RiftId;
  name: string;
  /** One line for the Launch button. */
  text: string;
  /** HUD banner colour. */
  color: string;
  /** Time between waves. */
  gap: number;
  /** Elite chance. */
  elite: number;
  /** Enemy bullet speed. */
  shot: number;
  /** DMG the ship takes. */
  dmgIn: number;
  /** DMG the ship deals. */
  dmgOut: number;
  score: number;
  scrap: number;
  /** Overdrive charge rate. */
  od: number;
  /** Extra upgrade picks in the next hangar. */
  picks: number;
  /** Gate repair factor in the next hangar. */
  repair: number;
  /** Elite Brutes that hunt the ship during the sector. */
  hunters: number;
  /** Waves lean to asteroids and rings. */
  salvage: boolean;
  /** First sector the route can appear in. */
  from: number;
}

const base = { gap: 1, elite: 1, shot: 1, dmgIn: 1, dmgOut: 1, score: 1, scrap: 1, od: 1, picks: 0, repair: 1, hunters: 0, salvage: false, from: 2 };

export const RIFTS: Rift[] = [
  { ...base, id: "lane", name: "Quiet Lane", text: "Fewer foes, double gate repair. Score x0.8", color: "#8fd8ff", gap: 1.3, elite: 0.5, score: 0.8, repair: 2 },
  { ...base, id: "nest", name: "Elite Nest", text: "Elites x3. +1 upgrade pick, score x1.2", color: "#ffb347", elite: 3, score: 1.2, picks: 1 },
  { ...base, id: "salvage", name: "Scrap Field", text: "Asteroids and rings. Scrap x1.6", color: "#ffd45a", scrap: 1.6, salvage: true },
  { ...base, id: "gauntlet", name: "Gauntlet", text: "Waves 30% faster. Score x1.5", color: "#ff6b6b", gap: 0.7, score: 1.5, from: 3 },
  { ...base, id: "storm", name: "Ion Storm", text: "Bullets 20% faster. Overdrive charges x2, score x1.25", color: "#b18cff", shot: 1.2, od: 2, score: 1.25, from: 3 },
  { ...base, id: "hunt", name: "Hunting Ground", text: "Two elite Brutes hunt you. +1 pick, scrap x1.3", color: "#ff7ad9", hunters: 2, picks: 1, scrap: 1.3, from: 5 },
  { ...base, id: "glass", name: "Glass Run", text: "Take 50% more DMG, deal 25% more. Score x1.6", color: "#7af7ff", dmgIn: 1.5, dmgOut: 1.25, score: 1.6, from: 4 },
];

const PLAIN: Rift = { ...base, id: "lane", name: "", text: "", color: "#ffffff", from: 1 };

/** The route's numbers; a sector flown without a route uses the plain ones. */
export function riftDef(id: RiftId | null | undefined): Rift {
  return (id && RIFTS.find((r) => r.id === id)) || PLAIN;
}

/** Routes offered for the sector after `sector`; none before a boss. */
export function riftOffers(seed: number, sector: number, n: number): RiftId[] {
  const next = sector + 1;
  if (isBossSector(next)) return [];
  const pool = RIFTS.filter((r) => r.from <= next);
  const r = new Rand(hashString(`${seed}:${sector}:rift`));
  const out: RiftId[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(r.next() * pool.length), 1)[0]!.id);
  return out;
}
