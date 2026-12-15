import { lv, weaponFinal } from "./content";
import { near } from "./grid";
import { K, fx, weaponNow, type World } from "./world";
import { hit } from "./combat";
import { flies, shoot } from "./weapons";
import { CALL, GROW, SKILLS, SUN, VAULT, WARD, skillCd, skillOf, skillPow, type SkillDef, type SkillState } from "./skill-data";
import { SUNPIN, tv } from "./trinkets";

/**
 * Runs the keeper's Lantern skill inside the step (generation 5 on). The
 * player only asks for a cast (sk.want); the cast itself happens here, on the
 * run's own random numbers, so a replay of the same inputs plays out the same.
 */

/** Ticks the cooldown and running effects and carries the Vault leap. Runs right after the keeper moves, before the arena holds the keeper in. */
export function stepSkill(w: World, dt: number): void {
  const s = w.sk;
  if (!s) return;
  if (s.cd > 0) {
    s.cd = Math.max(0, s.cd - dt);
    if (s.cd === 0) w.ev.push({ t: "skillReady" });
  }
  s.buff = Math.max(0, s.buff - dt);
  s.safe = Math.max(0, s.safe - dt);
  if (s.dash > 0) {
    const t = Math.min(dt, s.dash);
    const v = VAULT.dist / VAULT.time;
    w.x += s.dx * v * t;
    w.y += s.dy * v * t;
    s.dash -= t;
    if (s.dash <= 1e-9) {
      s.dash = 0;
      s.land = true;
    }
  }
}

/**
 * The parts that strike enemies: a Vault landing and a new cast. Runs once
 * the enemy grid is built for this step, so the strike sees every enemy
 * where it stands now, including the ones spawned this step.
 */
export function actSkill(w: World): void {
  const s = w.sk;
  if (!s) return;
  if (s.land) {
    s.land = false;
    land(w, s);
  }
  if (!s.want) return;
  s.want = false;
  if (s.cd > 0 || w.dead || s.dash > 0) return;
  cast(w, skillOf(w.keeper), s);
}

/** The skill's full cooldown in this run, the Sun Pin trinket included. */
export function runSkillCd(w: World, def = skillOf(w.keeper)): number {
  return skillCd(def, w.sk?.lv ?? 1) * (1 - tv(w.shop, "sunpin", SUNPIN));
}

/** True when a press now would cast. */
export function skillReady(w: World): boolean {
  return !!w.sk && w.sk.cd <= 0 && w.sk.dash <= 0 && !w.dead;
}

function cast(w: World, def: SkillDef, s: SkillState): void {
  const pow = skillPow(s.lv);
  const st = K.st;
  s.cd = runSkillCd(w, def);
  s.n++;
  w.ev.push({ t: "skill", id: def.id });
  const ring = (max: number, dmg: number, knock: number, spd = max * 4) =>
    w.rings.push({ k: "skill", x: w.x, y: w.y, r: 8, max, spd, dmg, knock, hits: [], life: 1, c: def.color });
  switch (def.id) {
    case "sunburst": {
      ring(SUN.r * st.area, SUN.dmg * st.might * pow, SUN.knock);
      s.buff = SUN.buff * pow;
      fx(w, w.x, w.y, 26, "#ffd36b", 260, 4);
      break;
    }
    case "vault": {
      const l = Math.hypot(w.fx0, w.fy0) || 1;
      s.dx = w.fx0 / l;
      s.dy = w.fy0 / l;
      s.dash = VAULT.time;
      s.safe = VAULT.time + VAULT.safe;
      fx(w, w.x, w.y, 10, SKILLS.vault.color, 120);
      break;
    }
    case "ward": {
      s.safe = WARD.time * pow;
      ring(WARD.r * st.area, WARD.dmg * st.might, WARD.knock, WARD.r * 5);
      fx(w, w.x, w.y, 16, "#ffe6a8", 160);
      break;
    }
    case "overgrowth": {
      w.hp = Math.min(st.maxHp, w.hp + st.maxHp * GROW.heal * pow);
      const r = GROW.r * st.area;
      near(w, w.x, w.y, r, (e) => {
        e.root = GROW.root * pow;
        hit(w, e, GROW.dmg * st.might * pow, 0);
      });
      ring(r, 0, 0, r * 3);
      fx(w, w.x, w.y, 22, "#7ee08a", 200);
      break;
    }
    case "call": {
      for (const g of w.gems) g.pull = true;
      flies(w, w.x, w.y, CALL.flies + 2 * s.lv, true);
      s.buff = CALL.buff * pow;
      ring(180 * st.area, 0, 0, 900);
      fx(w, w.x, w.y, 18, "#ffe680", 180);
      break;
    }
  }
}

/** The end of a Vault: a stomp where the keeper lands and a fan of arrows ahead. */
function land(w: World, s: SkillState): void {
  const st = K.st;
  const a = lv(w.weapons, "arrows") ? weaponNow(w, "arrows", st) : weaponFinal("arrows", 1, st, false);
  near(w, w.x, w.y, 46 * st.area, (e) => hit(w, e, a.dmg * 0.6, 14));
  const n = VAULT.arrows + s.lv;
  const base = Math.atan2(s.dy, s.dx);
  for (let i = 0; i < n; i++) {
    const ang = base + (n > 1 ? (i / (n - 1) - 0.5) * VAULT.spread : 0);
    shoot(w, "arrow", ang, a.speed, a.dmg * VAULT.dmg, a.dur, a.pierce + 1, 4).skill = true;
  }
  w.rings.push({ k: "skill", x: w.x, y: w.y, r: 6, max: 46 * st.area, spd: 300, dmg: 0, knock: 0, hits: [], life: 1, c: SKILLS.vault.color });
}
