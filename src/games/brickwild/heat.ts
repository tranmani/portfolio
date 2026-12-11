import type { Rand } from "../core/rng";
import type { Feat, Rec } from "../core/journal";
import type { Brick } from "./levels";

/**
 * Heat is Brickwild's end game. Clearing the stage 10 boss opens the next
 * heat, up to ten. Each heat adds one rule on top of the ones before it and
 * pays more for every stage cleared, so a long run at high heat beats a long
 * run at low heat on the board.
 */
export const MAX_HEAT = 10;
/** The stage whose boss opens the next heat. */
export const HEAT_GATE = 10;

export const HEAT_RULES: readonly string[] = [
  "Base difficulty",
  "+Ball speed",
  "Bosses +HP",
  "More steel bricks",
  "-Power-up drop rate",
  "Start with 2 lives",
  "Bosses +attack speed",
  "Bricks +1 HP",
  "+Ball speed again",
  "Bosses ++HP",
  "Power-ups rare",
];

export function heatSpeed(heat: number): number {
  return 1 + (heat >= 1 ? 0.05 : 0) + (heat >= 8 ? 0.06 : 0);
}

export function heatBossHp(heat: number): number {
  return 1 + (heat >= 2 ? 0.2 : 0) + (heat >= 9 ? 0.3 : 0);
}

export function heatLuck(heat: number): number {
  return heat >= 10 ? 0.5 : heat >= 4 ? 0.75 : 1;
}

export function heatHearts(heat: number): number {
  return heat >= 5 ? 2 : 3;
}

export function heatShoot(heat: number): number {
  return heat >= 6 ? 0.7 : 1;
}

/** Points for clearing a stage grow with heat. */
export function heatPay(heat: number): number {
  return 1 + heat * 0.15;
}

/** Hardens a freshly built wall for the current heat. Uses the layout seed, so a heat wall is the same for everyone. */
export function hardenWall(bricks: Brick[], rng: Rand, heat: number): void {
  if (heat < 3) return;
  for (const b of bricks) {
    if (heat >= 3 && b.kind === "plain" && rng.chance(0.08)) {
      b.kind = "steel";
      b.hp = b.max = Math.max(b.max, 3);
    }
    if (heat >= 7 && b.kind !== "gold") {
      b.hp++;
      b.max++;
    }
  }
}

export interface Ctx {
  stage: number;
  cleared: number;
  heat: number;
  bestCombo: number;
  score: number;
  upgrades: number;
  bosses: number;
  cleanBoss: boolean;
  daily: boolean;
  lifetimeBricks: number;
}

export const FEATS: readonly Feat<Ctx>[] = [
  { id: "boss", name: "Boss breaker", text: "Beat your first boss.", test: (c) => c.bosses >= 1 },
  { id: "s10", name: "Level up", text: "Clear stage 10 outside the Daily.", opens: "Difficulty 1", test: (c) => !c.daily && c.cleared >= 10 },
  { id: "s20", name: "Twenty walls", text: "Clear stage 20 in one run.", test: (c) => c.cleared >= 20 },
  { id: "s30", name: "Wall eater", text: "Clear stage 30 in one run.", test: (c) => c.cleared >= 30 },
  { id: "combo40", name: "Chain reaction", text: "Get a 40x combo.", test: (c) => c.bestCombo >= 40 },
  { id: "clean", name: "No Hit", text: "Beat a boss without losing a life on its stage.", test: (c) => c.cleanBoss },
  { id: "build", name: "Full kit", text: "Hold 8 different upgrades in one run.", test: (c) => c.upgrades >= 8 },
  { id: "score100", name: "Six figures", text: "Score 100,000 in one run.", test: (c) => c.score >= 100000 },
  { id: "daily", name: "Daily regular", text: "Clear stage 5 in a Daily.", test: (c) => c.daily && c.cleared >= 5 },
  { id: "bricks", name: "Ten thousand bricks", text: "Break 10,000 bricks in all.", test: (c) => c.lifetimeBricks >= 10000 },
  { id: "heat5", name: "White hot", text: "Clear stage 10 on Difficulty 5.", test: (c) => c.heat >= 5 && c.cleared >= HEAT_GATE },
  { id: "heat10", name: "Meltdown", text: "Clear stage 10 on Difficulty 10.", test: (c) => c.heat >= 10 && c.cleared >= HEAT_GATE },
];

export const RECORDS: readonly Rec[] = [
  { key: "stage", label: "Furthest stage" },
  { key: "heat", label: "Difficulty unlocked" },
  { key: "bricks", label: "Bricks broken" },
  { key: "bosses", label: "Bosses defeated" },
  { key: "runs", label: "Runs played" },
];
