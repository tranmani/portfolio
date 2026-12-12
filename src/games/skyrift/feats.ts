/**
 * Skyrift's achievements and lifetime records. Three of them open new ships;
 * winning a run at the highest difficulty open opens the next difficulty.
 */
import { Journal, type Feat, type Rec } from "../core/journal";
import { MAX_DIFF, SECTORS, SHIPS } from "./content";
import type { Carry } from "./world";

export interface FeatCtx {
  c: Carry;
  /** Sectors cleared this run (the carry's sector counts the next one). */
  cleared: number;
  daily: boolean;
  /** A boss fell this sector without a hit taken. */
  flawlessBoss: boolean;
  shipWins: (ship: string) => number;
}

const won = (c: FeatCtx) => c.cleared >= SECTORS;

export const FEATS: Feat<FeatCtx>[] = [
  { id: "first", name: "Liftoff", text: "Clear sector 1.", test: (c) => c.cleared >= 1 },
  { id: "boss1", name: "Eye Closer", text: "Defeat the Warden Eye, boss of sector 4.", opens: "the Bulwark", test: (c) => c.c.run.bosses >= 1 },
  { id: "sector8", name: "Deep Diver", text: "Clear sector 8.", opens: "the Viper", test: (c) => c.cleared >= 8 },
  { id: "win", name: "Rift Runner", text: `Clear all ${SECTORS} sectors.`, opens: "the Halo", test: won },
  { id: "evo", name: "Evolution", text: "Evolve a weapon.", test: (c) => c.c.evo.length >= 1 },
  { id: "evo4", name: "Apex Arsenal", text: "Hold 4 evolved weapons at once.", test: (c) => c.c.evo.length >= 4 },
  { id: "combo40", name: "Chain Gunner", text: "Reach a 40 combo.", test: (c) => c.c.run.bestCombo >= 40 },
  { id: "graze", name: "Close Shave", text: "Graze 100 bullets in one run.", test: (c) => c.c.run.grazes >= 100 },
  { id: "flawless", name: "Untouchable", text: "Defeat a boss without taking a hit in its sector.", test: (c) => c.flawlessBoss },
  { id: "kills", name: "Thousand Cuts", text: "Destroy 1000 enemies in one run.", test: (c) => c.c.run.kills >= 1000 },
  { id: "endless", name: "Past the Edge", text: `Clear sector ${SECTORS + 2} in Endless.`, test: (c) => c.cleared >= SECTORS + 2 },
  { id: "endless8", name: "No Way Back", text: `Clear sector ${SECTORS + 8} in Endless.`, test: (c) => c.cleared >= SECTORS + 8 },
  { id: "diff5", name: "Hardened", text: "Win at Difficulty 5 or higher.", test: (c) => won(c) && c.c.diff >= 5 },
  { id: "diff10", name: "Rift Master", text: `Win at Difficulty ${MAX_DIFF}.`, test: (c) => won(c) && c.c.diff >= MAX_DIFF },
  { id: "ships", name: "Full Hangar", text: "Win a run with every ship.", test: (c) => SHIPS.every((s) => c.shipWins(s.id) > 0) },
  { id: "daily", name: "Daily Pilot", text: "Win a Daily run.", test: (c) => c.daily && won(c) },
];

export const RECORDS: Rec[] = [
  { key: "runs", label: "Runs" },
  { key: "wins", label: "Wins" },
  { key: "kills", label: "Enemies destroyed" },
  { key: "bosses", label: "Bosses defeated" },
  { key: "grazes", label: "Grazes" },
  { key: "bestCombo", label: "Best combo" },
  { key: "sector", label: "Furthest sector", show: (n) => `Sector ${n}` },
];

export const journal = new Journal<FeatCtx>("skyrift", FEATS, RECORDS);

/** Highest difficulty the player may pick. */
export const diffOpen = (): number => Math.min(MAX_DIFF, journal.stat("diffOpen"));

export const shipOpen = (id: string): boolean => {
  const s = SHIPS.find((x) => x.id === id);
  return !!s && (!s.feat || journal.has(s.feat));
};
