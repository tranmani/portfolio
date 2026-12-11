import type { Feat, Rec } from "../core/journal";
import { shortNum } from "../core/canvas";

/** What the feats are tested against after each wave and at the end of a run. */
export interface Ctx {
  mode: string;
  /** Campaign stage index of this run, or -1. */
  stage: number;
  diff: number;
  won: boolean;
  wave: number;
  livesLost: number;
  kinds: number;
  maxLevel: number;
  gold: number;
  early: number;
  bosses: readonly string[];
  cleared: number;
  starsSpent: number;
  lifetimeKills: number;
  endlessBest: number;
}

export const FEATS: readonly Feat<Ctx>[] = [
  { id: "first", name: "Bastion Born", text: "Clear Greenhollow.", test: (c) => c.cleared >= 1 },
  { id: "meadow", name: "Warden of Greenreach", text: "Clear the three Greenreach stages.", opens: "Sunscar", test: (c) => c.cleared >= 3 },
  { id: "desert", name: "Warden of Sunscar", text: "Clear the three Sunscar stages.", opens: "Frostmarch", test: (c) => c.cleared >= 6 },
  { id: "snow", name: "Warden of Frostmarch", text: "Clear the three Frostmarch stages.", opens: "Emberwaste", test: (c) => c.cleared >= 9 },
  { id: "ash", name: "Lich Bane", text: "Clear Lich Throne, the last stage.", test: (c) => c.cleared >= 12 },
  { id: "flawless", name: "Flawless", text: "Win a campaign stage without losing a life.", test: (c) => c.won && c.stage >= 0 && c.livesLost === 0 },
  { id: "heroic", name: "Heroic", text: "Win a stage on Heroic.", test: (c) => c.won && c.diff >= 1 },
  { id: "nightmare", name: "Nightmare Walker", text: "Win a stage on Nightmare: 5 lives, no Gold Rush.", test: (c) => c.won && c.diff >= 2 },
  { id: "golem", name: "Golem Breaker", text: "Kill a Rune Golem.", test: (c) => c.bosses.includes("golem") },
  { id: "wyrm", name: "Wyrmslayer", text: "Kill an Ember Wyrm.", test: (c) => c.bosses.includes("wyrm") },
  { id: "lich", name: "Kingslayer", text: "Kill the Lich King.", test: (c) => c.bosses.includes("lich") },
  { id: "solo", name: "Specialist", text: "Win a stage with a single tower type.", test: (c) => c.won && c.kinds === 1 },
  { id: "arsenal", name: "Full Arsenal", text: "Build all six tower types in one run.", test: (c) => c.kinds >= 6 },
  { id: "max", name: "Ascended", text: "Upgrade a tower to level 5.", test: (c) => c.maxLevel >= 5 },
  { id: "hoard", name: "Dragon Hoard", text: "Hold 1500 gold at once.", test: (c) => c.gold >= 1500 },
  { id: "eager", name: "Bring It On", text: "Call 10 waves early in one run.", test: (c) => c.early >= 10 },
  { id: "e30", name: "Holdout", text: "Reach wave 30 in Endless.", test: (c) => c.endlessBest >= 30 },
  { id: "e50", name: "Last Bastion", text: "Reach wave 50 in Endless.", test: (c) => c.endlessBest >= 50 },
  { id: "e80", name: "Unbreakable", text: "Reach wave 80 in Endless.", test: (c) => c.endlessBest >= 80 },
  { id: "daily", name: "Daily Defender", text: "Win a Daily.", test: (c) => c.won && c.mode === "daily" },
  { id: "runes", name: "Runesmith", text: "Spend 30 stars in the rune tree.", test: (c) => c.starsSpent >= 30 },
  { id: "slayer", name: "Ten Thousand", text: "Defeat 10 000 enemies in total.", test: (c) => c.lifetimeKills >= 10000 },
];

export const RECORDS: readonly Rec[] = [
  { key: "kills", label: "Enemies defeated", show: shortNum },
  { key: "bosses", label: "Bosses defeated" },
  { key: "towers", label: "Towers built" },
  { key: "waves", label: "Waves survived" },
  { key: "endless", label: "Best Endless wave" },
  { key: "runs", label: "Runs started" },
];
