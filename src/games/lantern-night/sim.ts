import { compact } from "../core/canvas";
import { buildGrid, separate, aliveLife, aliveHp } from "./grid";
import { moonMods, type WeaponId } from "./content";
import { activeBonds, bondPower, type BondId } from "./bonds";
import { bossAt, spawnTick } from "./spawn";
import { flee, omenTick } from "./omens";
import { K, R, statsOf, type World } from "./world";
import { HOOKS, hit, hurt } from "./combat";
import { fire, stepGround, stepRings, stepShots } from "./weapons";
import { stepPickups } from "./pickups";
import { actSkill, stepSkill } from "./skills";
import { GROW } from "./skill-data";
import { bossAct, bossMove, keepIn, noTouch, orb, stepArena, stepWarns } from "./bosses";

/**
 * The night itself, with no screen: one step moves the keeper, the shadows,
 * every weapon and pickup. The data and its helpers live in world.ts; this
 * module runs them in order and re-exports what the game and tests use.
 */

export * from "./world";
export { hit, watch } from "./combat";
export { openChest, takeRelic } from "./pickups";

export function step(w: World, dt: number, mx: number, my: number): void {
  if (w.dead) return;
  R.s = w.rs;
  K.st = statsOf(w);
  const on = activeBonds(w.weapons, w.awake) as BondId[];
  K.bp = {};
  for (const id of on) {
    K.bp[id] = bondPower(w.weapons, w.awake, id);
    if (!w.bonds.includes(id)) w.ev.push({ t: "bond", id });
  }
  w.bonds = on;
  w.reso = Math.max(0, w.reso - dt);
  w.t += dt;

  // Keeper
  const sp = 105 * K.st.speed;
  w.x += mx * sp * dt;
  w.y += my * sp * dt;
  if (mx || my) {
    w.fx0 = mx;
    w.fy0 = my;
  }
  w.inv = Math.max(0, w.inv - dt);
  if (K.st.regen) w.hp = Math.min(K.st.maxHp, w.hp + K.st.regen * dt);
  if (w.hp > K.st.maxHp) w.hp = K.st.maxHp;
  // Generation 5: the Lantern skill, before the arena so a Vault cannot leap out of it.
  if (w.sk) stepSkill(w, dt);

  // Generation 3: the boss arena rises, holds the keeper in, and falls.
  if (w.gen >= 3) stepArena(w, dt, bossAt(w, w.nextBoss)[0]);

  spawnTick(w, dt);
  buildGrid(w);
  if (w.sk) actSkill(w);

  // Shadows
  const far2 = (w.viewR + 260) ** 2;
  for (let i = 0; i < w.enemies.length; i++) {
    const e = w.enemies[i]!;
    if (e.hp <= 0) continue;
    e.flash = Math.max(0, e.flash - dt);
    e.thorn = Math.max(0, e.thorn - dt);
    if (e.mark) e.mark = Math.max(0, e.mark - dt);
    if (e.burn > 0) {
      // Burn ticks twice a second and cannot crit.
      e.burn -= dt;
      e.bt = (e.bt ?? 0.5) - dt;
      if (e.bt <= 0) {
        e.bt += 0.5;
        hit(w, e, (e.bd ?? 0) * 0.5, 0, w.x, w.y, false);
      }
      if (e.burn <= 0) e.bt = e.bd = undefined;
      if (e.hp <= 0) continue;
    }
    const dx = w.x - e.x;
    const dy = w.y - e.y;
    const d2 = dx * dx + dy * dy;
    const d = Math.sqrt(d2) || 1;
    if (d2 > far2 && !e.boss && e.rich === undefined) {
      if (e.k === "bat") {
        e.hp = 0;
        continue;
      }
      // Left behind: bring it round to the front, as if more were coming.
      const a = Math.atan2(dy, dx) + (R.next() - 0.5) * 0.8;
      e.x = w.x + Math.cos(a) * (w.viewR + 30);
      e.y = w.y + Math.sin(a) * (w.viewR + 30);
      e.root = undefined;
      continue;
    }
    let vx = 0;
    let vy = 0;
    if (e.rich !== undefined) flee(w, e, dt, dx, dy, d);
    if (e.k === "bat" || e.rich !== undefined) {
      if (e.hp <= 0) continue;
      vx = e.dx * e.spd;
      vy = e.dy * e.spd;
    } else if (e.k === "spitter") {
      const want = d > 190 ? 1 : d < 140 ? -1 : 0;
      vx = (dx / d) * e.spd * want;
      vy = (dy / d) * e.spd * want;
      e.t -= dt;
      if (e.t <= 0 && d < 330) {
        e.t = 2.6;
        const a = Math.atan2(dy, dx);
        orb(w, e, a, 125);
        if (moonMods(w.moon).doubleSpit) orb(w, e, a + 0.25, 125);
      }
    } else if (e.boss && w.gen >= 3) {
      [vx, vy] = bossMove(w, e, dt, d, dx, dy);
    } else {
      vx = (dx / d) * e.spd;
      vy = (dy / d) * e.spd;
      if (e.boss) bossAct(w, e, dt, d, dx, dy);
    }
    // Overgrowth roots hold a shadow in place; a boss only slows.
    let hold = 1;
    if (e.root) {
      e.root = Math.max(0, e.root - dt);
      hold = e.boss ? GROW.bossSlow : 0;
    }
    e.x += (vx * hold + e.kx) * dt;
    e.y += (vy * hold + e.ky) * dt;
    e.kx *= 0.86;
    e.ky *= 0.86;
    // Keep them from piling into one dot.
    if (!e.boss && e.k !== "bat") separate(w, e);
    else if (e.boss && w.arena) keepIn(w, e);
    if (d < e.r + 10 && e.dmg > 0 && !noTouch(e)) hurt(w, e.dmg, e);
  }
  if (w.warns) stepWarns(w, dt);
  omenTick(w, dt, HOOKS);

  for (const id of Object.keys(w.weapons) as WeaponId[]) fire(w, id, dt);
  stepShots(w, dt);
  stepRings(w, dt);
  stepGround(w, dt);
  stepPickups(w, dt);

  for (const f of w.fx) {
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.vx *= 0.92;
    f.vy *= 0.92;
    f.life -= dt;
  }
  compact(w.fx, aliveLife);
  compact(w.enemies, aliveHp);
  w.rs = R.s;
}

/** Light reach around the keeper, for drawing. The Eclipse dims it. */
export function lightRadius(w: World): number {
  const ecl = w.enemies.some((e) => e.k === "eclipse" && e.hp > 0);
  return 175 * statsOf(w).area * (ecl ? 0.62 : 1);
}

export function baseScore(w: World): number {
  // Endless used to open at 5:00 and scored that clock, so its time stays measured from a 5:00 start.
  const clock = w.mode === "endless" ? w.t - w.t0 + 300 : w.t;
  return Math.floor(w.kills * 4 + w.level * 40 + Math.floor(clock) * 4 + w.bosses * 1500 + w.gold + (w.dawn ? 8000 : 0));
}
