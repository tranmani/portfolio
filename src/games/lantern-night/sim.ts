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
import { POOL_BOSS_SLOW, POOL_SLOW, stepBeams, stepZaps } from "./arsenal";
import { stepProps } from "./props";
import { actSkill, stepSkill } from "./skills";
import { GROW } from "./skill-data";
import { lightFade } from "./hazard-rules";
import { stepHazards } from "./hazards";
import { airborne, bossAct, bossMove, keepIn, noTouch, orb, ringHold, stepArena, stepWarns } from "./bosses";
import { FLIES } from "./enemies";
import { nightDef, RACE_NIGHTS } from "./nights";
import { COURT, entry, hold as stay, shapeOf } from "./shape";
import { formMove } from "./formations";
import { shadowTick } from "./shadow";
import { stepPal } from "./companions";

/** The keeper's body, for the map's edges and pillars. */
const KEEPER_R = 14;

/**
 * The night itself, with no screen: one step moves the keeper, the shadows,
 * every weapon and pickup. The data and its helpers live in world.ts; this
 * module runs them in order and re-exports what the game and tests use.
 */

export * from "./world";
export { hit, watch } from "./combat";
export { openChest, takeRelic } from "./pickups";

export function step(w: World, dt: number, mx: number, my: number): void {
  if (w.dead || w.over) return;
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
  // Long Shadow: the draft's clock, the shed chests, and the end of the three minutes.
  if (w.mode === "shadow" && shadowTick(w)) {
    w.rs = R.s;
    return;
  }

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
  // Nights 2 and up: the deck's edge, the court's walls and its pillars hold the keeper.
  const shape = shapeOf(w);
  if (shape !== "open") stay(w, w, KEEPER_R);

  // Generation 3: the boss arena rises, holds the keeper in, and falls.
  if (w.gen >= 3) stepArena(w, dt, bossAt(w, w.nextBoss)[0]);
  // Where the ring cuts a pillar, settle the keeper where both allow: out of
  // the stone, and inside the ring last of all.
  if (shape !== "open" && w.arena) for (let i = 0; i < 4 && stay(w, w, KEEPER_R) && ringHold(w); i++);

  if (w.mode !== "shadow") spawnTick(w, dt);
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
      // A bat swarm or a wall that has passed fades out.
      if (e.k === "bat" || e.fm?.k === "wall") {
        e.hp = 0;
        continue;
      }
      e.root = undefined;
      e.fm = undefined;
      if (shape !== "open") {
        // On a shaped map it comes back the way new shadows come: up the deck, or over the wall.
        [e.x, e.y] = entry(w, R, e.k, Math.atan2(dy, dx));
        continue;
      }
      // Left behind: bring it round to the front, as if more were coming.
      const a = Math.atan2(dy, dx) + (R.next() - 0.5) * 0.8;
      e.x = w.x + Math.cos(a) * (w.viewR + 30);
      e.y = w.y + Math.sin(a) * (w.viewR + 30);
      continue;
    }
    let vx = 0;
    let vy = 0;
    const fv = e.fm ? formMove(w, e) : null;
    if (e.rich !== undefined) flee(w, e, dt, dx, dy, d);
    if (e.k === "bat" || e.rich !== undefined) {
      if (e.hp <= 0) continue;
      vx = e.dx * e.spd;
      vy = e.dy * e.spd;
    } else if (fv) {
      [vx, vy] = fv;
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
    // Generation 7: a Moon Pool (or Still Water on a boss) slows it.
    if (e.slow) {
      e.slow = Math.max(0, e.slow - dt);
      hold *= e.boss ? POOL_BOSS_SLOW : POOL_SLOW;
    }
    const charging = e.atk?.p === "dash" && e.atk.s === 1;
    // A flying boss crosses the stone, but not in a charge: one that sets off from clear ground
    // stops at the first rail or pillar, as a walker's does, so the stone still shelters the keeper.
    // Only past the race Nights, whose rules are fixed for their boards' generation.
    const flyCharge = charging && (w.night ?? 1) > RACE_NIGHTS && shape !== "open" && !!FLIES[e.k] && e.rich === undefined && !stay(w, { x: e.x, y: e.y }, e.r);
    e.x += (vx * hold + e.kx) * dt;
    e.y += (vy * hold + e.ky) * dt;
    e.kx *= 0.86;
    e.ky *= 0.86;
    // Keep them from piling into one dot. A formation keeps its own spacing.
    if (!e.boss && e.k !== "bat" && !e.fm) separate(w, e);
    else if (e.boss && w.arena) keepIn(w, e);
    // A leaping boss is in the air: it flies over the stone to a landing point already clear of it.
    if (shape !== "open" && (!FLIES[e.k] || e.rich !== undefined) && !airborne(e)) {
      // Walkers stay on the ground, sliding round pillars (half one way, half the
      // other). So does the treasure moth, or it would flee where the keeper cannot follow.
      // A charging boss that meets the rail or a pillar stops there, as it does
      // at the ring's edge (keepIn), so it never slides off the lane its warning drew.
      if (stay(w, e, e.r, charging ? 0 : (e.id & 1 ? 1 : -1) * e.spd * dt * 0.6) && charging) e.atk!.t = Math.min(e.atk!.t, 0);
      // A wall that reaches the court's far wall breaks up and hunts.
      if (e.fm?.k === "wall" && shape === "court" && Math.max(Math.abs(e.x), Math.abs(e.y)) >= COURT - e.r - 1) e.fm = undefined;
    } else if (flyCharge && stay(w, e, e.r)) e.atk!.t = Math.min(e.atk!.t, 0);
    if (d < e.r + 10 && e.dmg > 0 && !noTouch(e)) hurt(w, e.dmg, e);
  }
  stepHazards(w, dt);
  if (w.warns) stepWarns(w, dt);
  omenTick(w, dt, HOOKS);

  for (const id of Object.keys(w.weapons) as WeaponId[]) fire(w, id, dt);
  stepShots(w, dt);
  stepRings(w, dt);
  stepGround(w, dt);
  if (w.beams) stepBeams(w, dt);
  if (w.zaps) stepZaps(w, dt);
  if (w.props) stepProps(w, lightRadius(w));
  stepPal(w, dt);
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

/** Light reach around the keeper, for drawing. The Eclipse dims it, and so does the Dark Throne's failing light. */
export function lightRadius(w: World): number {
  const ecl = w.enemies.some((e) => e.k === "eclipse" && e.hp > 0);
  return 175 * statsOf(w).area * (ecl ? 0.62 : 1) * nightDef(w.night).light * (1 - lightFade(w));
}

export function baseScore(w: World): number {
  // Endless used to open at 5:00 and scored that clock, so its time stays measured from a 5:00 start.
  const clock = w.mode === "endless" ? w.t - w.t0 + 300 : w.t;
  return Math.floor(w.kills * 4 + w.level * 40 + Math.floor(clock) * 4 + w.bosses * 1500 + w.gold + (w.dawn ? 8000 : 0));
}
