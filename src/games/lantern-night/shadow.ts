import type { KeeperId, Levels } from "./content";
import { ARENA_R, enrage } from "./bosses";
import { spawn } from "./spawn";
import { onGround } from "./shape";
import { R, bossAlive, fx, newWorld, withRng, type World } from "./world";

/**
 * Long Shadow: three minutes in a raised ring against the Eclipse, which
 * cannot fall. The score is the damage dealt to it.
 *
 * There is no crowd and no XP. The build comes from a draft on a fixed clock:
 * five picks before the fight, then one every eight seconds, so every run gets
 * the same number of choices and the board measures the build and the
 * dodging, not the luck of the gems. The Eclipse sheds a big chest at one and
 * at two minutes (the only way to evolve here), and it enrages halfway, as a
 * boss in Survival does at half health. Its summons are the only other
 * shadows; they drop no XP.
 *
 * The difficulty is fixed, so one board holds comparable runs. Workshop
 * upgrades and the hero's skill level count, as they do on the Survival boards.
 */

export const SHADOW_TIME = 180;
export const SHADOW_MOON = 3;
export const SHADOW_BOSS = "eclipse" as const;
/** Picks before the fight starts. */
export const SHADOW_OPEN = 5;
/** Seconds between the picks after that. */
export const SHADOW_EVERY = 8;
/** The fight's halfway point, where the boss turns to its second set of attacks. */
export const SHADOW_RAGE = 90;
/** The Eclipse's touch here, about a sixth of a fresh keeper's health; its patterns scale from it. */
export const SHADOW_BOSS_DMG = 16;
/** When the boss sheds a big chest. */
export const SHADOW_CHESTS: readonly number[] = [60, 120];

/** Every pick a full run gets: the opening ones and one per SHADOW_EVERY until the end. */
export const SHADOW_PICKS = SHADOW_OPEN + Math.ceil(SHADOW_TIME / SHADOW_EVERY) - 1;

/** A new Long Shadow: the ring raised around the keeper, the boss inside it, and the opening picks owed. */
export function newShadow(keeper: KeeperId, seed: number, shop: Levels, gen: number, skillLv: number): World {
  const w = newWorld("shadow", keeper, SHADOW_MOON, seed, shop, gen, skillLv, 1);
  w.level = 1 + SHADOW_OPEN;
  w.pending = SHADOW_OPEN;
  w.dmg = 0;
  w.draft = SHADOW_EVERY;
  w.shed = 0;
  w.arena = { x: 0, y: 0, r: ARENA_R, t: 0, b: 1 };
  const boss = withRng(w, () => spawn(w, SHADOW_BOSS, 0, -ARENA_R * 0.6));
  // In Survival the Eclipse meets a keeper fifteen minutes strong; here it
  // meets a fresh one, so it hits for what a fresh keeper can take. Every
  // attack it makes scales from this.
  boss.dmg = SHADOW_BOSS_DMG;
  w.ev.push({ t: "boss", k: SHADOW_BOSS });
  return w;
}

/**
 * One step of the Long Shadow's clock, in place of the crowd's spawns: the
 * picks, the shed chests and the enrage. Returns true once the three minutes
 * are up, and the step then does nothing more.
 */
export function shadowTick(w: World): boolean {
  if (w.t >= SHADOW_TIME) {
    w.t = SHADOW_TIME;
    w.over = true;
    w.warns = [];
    w.ev.push({ t: "timeup" });
    return true;
  }
  if (w.draft !== undefined && w.draft < SHADOW_TIME && w.t >= w.draft) {
    w.draft += SHADOW_EVERY;
    w.level++;
    w.pending++;
    w.ev.push({ t: "level" });
  }
  const boss = bossAlive(w);
  if (!boss) return false;
  const n = w.shed ?? 0;
  const at = SHADOW_CHESTS[n];
  if (at !== undefined && w.t >= at) {
    w.shed = n + 1;
    // Across the ring from the keeper, so taking it means a run through the fight.
    // A keeper standing in the middle is sent away from the boss instead.
    const ax = w.arena?.x ?? 0;
    const ay = w.arena?.y ?? 0;
    let dx = ax - w.x;
    let dy = ay - w.y;
    if (Math.hypot(dx, dy) < 30) {
      dx = ax - boss.x;
      dy = ay - boss.y;
    }
    const d = Math.hypot(dx, dy) || 1;
    const r = (w.arena?.r ?? ARENA_R) * 0.55;
    const [x, y] = onGround(w, ax + (dx / d) * r + (R.next() - 0.5) * 30, ay + (dy / d) * r + (R.next() - 0.5) * 30);
    w.items.push({ x, y, k: "chest", big: true });
    fx(w, x, y, 20, "#ffd36b", 180);
    w.ev.push({ t: "event", text: "The Eclipse sheds a chest" });
  }
  if (boss.ph !== 2 && w.t >= SHADOW_RAGE) enrage(w, boss);
  return false;
}

/** Gold for a Long Shadow: a typical fight (about 24,000 damage) pays about 30, a little more than three minutes of Survival. */
export const SHADOW_GOLD_PER = 800;
export function shadowGold(dmg: number): number {
  return Math.max(1, Math.floor(dmg / SHADOW_GOLD_PER));
}

/** How far the HUD's top bar has filled toward the next pick: full once the last one is in. */
export function shadowDraftFill(w: World): number {
  const next = w.draft ?? SHADOW_TIME;
  if (next >= SHADOW_TIME) return 1;
  return Math.max(0, Math.min(1, 1 - (next - w.t) / SHADOW_EVERY));
}
