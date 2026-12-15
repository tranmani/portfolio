import type { KeeperId, Stats } from "./content";

/**
 * Lantern skills: one active power per keeper, on a cooldown, fired with the
 * on-screen button or Space. Wins with a keeper raise the level of that
 * keeper's skill: a shorter cooldown and a stronger effect. The Daily plays
 * every skill at level 1, so the shared board stays even.
 *
 * Pure data and numbers, so the menus, the HUD and the tests read it without
 * pulling in the night itself. skills.ts runs it.
 */

export type SkillId = "sunburst" | "vault" | "ward" | "overgrowth" | "call";

export interface SkillDef {
  id: SkillId;
  keeper: KeeperId;
  name: string;
  /** Seconds between casts at level 1. */
  cd: number;
  /** A few words for the hero list. */
  short: string;
  /** What a cast does, with the numbers of the given level. */
  text: (lv: number) => string;
  /** The colour of the skill's light and its button glow. */
  color: string;
}

/** Wins with a keeper that bring its skill to levels 2, 3, 4 and 5. */
export const SKILL_WINS = [1, 3, 6, 10] as const;
export const SKILL_MAX = SKILL_WINS.length + 1;

/** Skill level for a keeper with this many wins. */
export function skillLevel(wins: number): number {
  let l = 1;
  for (const n of SKILL_WINS) if (wins >= n) l++;
  return l;
}

/** Wins still needed for the next level, or 0 at the top. */
export function winsToNext(wins: number): number {
  const n = SKILL_WINS.find((x) => x > wins);
  return n === undefined ? 0 : n - wins;
}

/** Effect strength: +15% per level above the first. */
export const skillPow = (lv: number) => 1 + 0.15 * (Math.max(1, Math.min(SKILL_MAX, lv)) - 1);

/** Cooldown: 6% shorter per level above the first. */
export const skillCd = (d: SkillDef, lv: number) => d.cd * (1 - 0.06 * (Math.max(1, Math.min(SKILL_MAX, lv)) - 1));

// The numbers each skill uses, kept here so the text and the night agree.
export const SUN = { r: 230, dmg: 70, knock: 70, buff: 6, area: 1.3 };
export const VAULT = { dist: 150, time: 0.16, safe: 0.5, arrows: 4, spread: 0.9, dmg: 1.2 };
export const WARD = { time: 3, r: 120, dmg: 25, knock: 110 };
export const GROW = { heal: 0.18, r: 220, root: 2.5, dmg: 15, bossSlow: 0.5 };
export const CALL = { flies: 6, buff: 4, speed: 1.35 };

const pct = (x: number) => `${Math.round(x * 100)}%`;
const sec = (x: number) => `${Math.round(x * 10) / 10}s`;

export const SKILLS: Record<SkillId, SkillDef> = {
  sunburst: {
    id: "sunburst",
    keeper: "wren",
    name: "Sunburst",
    cd: 30,
    color: "#ffc857",
    short: "blasts nearby enemies back, then more Area",
    text: (lv) => `A burst of light hits every enemy nearby for ${Math.round(SUN.dmg * skillPow(lv))} damage and throws them back. Then +${pct(SUN.area - 1)} Area for ${sec(SUN.buff * skillPow(lv))}.`,
  },
  vault: {
    id: "vault",
    keeper: "oren",
    name: "Vault",
    cd: 9,
    color: "#8fd0ff",
    short: "leap ahead untouchable, arrows on landing",
    text: (lv) => `Leap forward, untouchable while in the air, and loose ${VAULT.arrows + lv} arrows ahead on landing.`,
  },
  ward: {
    id: "ward",
    keeper: "bram",
    name: "Bell Ward",
    cd: 22,
    color: "#e0a060",
    short: "a dome that blocks all damage",
    text: (lv) => `A ringing dome pushes enemies away and blocks all damage for ${sec(WARD.time * skillPow(lv))}.`,
  },
  overgrowth: {
    id: "overgrowth",
    keeper: "ivy",
    name: "Overgrowth",
    cd: 26,
    color: "#7ee08a",
    short: "heal, and root the enemies around you",
    text: (lv) => `Heal ${pct(GROW.heal * skillPow(lv))} of max HP. Roots hold nearby enemies in place for ${sec(GROW.root * skillPow(lv))}; bosses are slowed instead.`,
  },
  call: {
    id: "call",
    keeper: "sable",
    name: "Firefly Call",
    cd: 28,
    color: "#ffe680",
    short: "pull in every XP crystal, release fireflies, run faster",
    text: (lv) => `Every XP crystal on the field flies to you, ${CALL.flies + 2 * lv} fireflies swarm out, and +${pct(CALL.speed - 1)} Move Speed for ${sec(CALL.buff * skillPow(lv))}.`,
  },
};

export const skillOf = (k: KeeperId): SkillDef => Object.values(SKILLS).find((s) => s.keeper === k)!;

/** A run's skill: its level, the cooldown, and the effects still running. Plain data, so it saves with the night. */
export interface SkillState {
  lv: number;
  /** Seconds until the skill is ready again. */
  cd: number;
  /** A cast asked for by the player, carried out in the next step. */
  want: boolean;
  /** Seconds left on Sunburst's Area or Firefly Call's speed. */
  buff: number;
  /** Seconds the keeper takes no damage: the Vault leap and the Bell Ward. */
  safe: number;
  /** Seconds of Vault leap left, and its direction. */
  dash: number;
  dx: number;
  dy: number;
  /** The leap ended this step; its landing strike waits for the enemy grid. */
  land: boolean;
  /** Casts this run. */
  n: number;
}

/** A run opens with the skill half charged, so the first cast comes early and teaches the button. */
export function newSkill(k: KeeperId, lv: number): SkillState {
  const l = Math.max(1, Math.min(SKILL_MAX, Math.floor(lv) || 1));
  return { lv: l, cd: skillCd(skillOf(k), l) * 0.5, want: false, buff: 0, safe: 0, dash: 0, dx: 1, dy: 0, land: false, n: 0 };
}

/** Running skill effects on the keeper's stats. */
export function skillStats(k: KeeperId, sk: SkillState | undefined, st: Stats): Stats {
  if (!sk || sk.buff <= 0) return st;
  if (k === "wren") st.area *= SUN.area;
  else if (k === "sable") st.speed *= CALL.speed;
  return st;
}
