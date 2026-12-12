import { blast, emit, hurtCore, hurtEnemy, hurtPart } from "./combat";
import { evolved, hasMod, lvW, type Boss, type Enemy, type Shot, type World } from "./world";
import type { WeaponId } from "./content";

/**
 * The ship's weapons. Each one has a cooldown in w.cds; a level adds DMG and
 * usually more shots. Evolved weapons change shape, not only numbers.
 *
 * Homing weapons (missiles, flak, the first arc, drones) only pick targets
 * inside the Lock-on circle around the ship's line. To kill something the
 * pilot has to line up with it, which also puts the ship in its fire.
 */

const SHOT_V = 70;
/** How far ahead a weapon looks for targets. Enemies further out are still flying in. */
const RANGE = 72;
/** How far the Rail Lance beam reaches and hurts; the view draws it this long. */
export const BEAM_REACH = 105;
/** Player shots that fly past this depth are gone. */
const SHOT_REACH = 125;
/** Weapons that use Lock-on, and the ones among them that can lock onto a boss part. */
const LOCKERS: readonly WeaponId[] = ["seeker", "rail", "arc", "flak", "drones"];
const BOSS_LOCKERS: readonly WeaponId[] = ["seeker", "rail", "arc"];

/** True when the loadout has a weapon that uses Lock-on (bosses only count Missiles, Rail and Arc). */
export function usesLock(weapons: Partial<Record<WeaponId, number>>, boss = false): boolean {
  return (boss ? BOSS_LOCKERS : LOCKERS).some((id) => (weapons[id] ?? 0) > 0);
}

function ready(w: World, id: string, cd: number, dt: number): boolean {
  const left = (w.cds[id] ?? 0) - dt * (w.odT > 0 ? 2 : 1);
  if (left > 0) {
    w.cds[id] = left;
    return false;
  }
  w.cds[id] = left + cd * w.st.cd;
  if (w.cds[id]! < 0) w.cds[id] = 0;
  return true;
}

/** True when a target at x, y with radius r is inside the ship's Lock-on circle. */
export function inLock(w: World, x: number, y: number, r: number): boolean {
  return Math.hypot(x - w.x, y - w.y) < w.st.lock + r * 0.5;
}

/** Live enemies ahead inside the Lock-on circle. */
export function locked(w: World): Enemy[] {
  return w.enemies.filter((e) => e.hp > 0 && e.z > 1 && e.z < RANGE && inLock(w, e.x, e.y, e.r));
}

/** Which part of the boss is inside the Lock-on circle: a part index, -1 for the core, null for none. */
export function bossAim(w: World): number | null {
  const b = w.boss;
  if (!b || b.hp <= 0 || b.z > RANGE) return null;
  const i = b.parts.findIndex((p) => p.hp > 0 && inLock(w, p.x, p.y, p.r));
  if (i >= 0) return i;
  return inLock(w, b.x, b.y, b.r) ? -1 : null;
}

/** The point a boss aim stands for: the part while it lives, else the core. */
function aimPoint(b: Boss, part: number): { x: number; y: number; r: number } {
  const p = part >= 0 ? b.parts[part] : undefined;
  return p && p.hp > 0 ? p : b;
}

/** The locked point on the boss, or null. */
export function bossLock(w: World): { x: number; y: number; r: number } | null {
  const a = bossAim(w);
  return a === null || !w.boss ? null : aimPoint(w.boss, a);
}

/** Holds a homing weapon ready while nothing is locked, so it fires the moment something is. */
function idle(w: World, id: string, dt: number): void {
  w.cds[id] = Math.max(0, (w.cds[id] ?? 0) - dt * (w.odT > 0 ? 2 : 1));
}

/** Nearest enemy to x, y; with lock set, only ones inside the ship's Lock-on circle. */
function nearest(w: World, x: number, y: number, skip: number[] = [], lock = false): Enemy | null {
  let best: Enemy | null = null;
  let bd = Infinity;
  for (const e of w.enemies) {
    if (e.hp <= 0 || e.z <= 1 || e.z > RANGE || skip.includes(e.id)) continue;
    if (lock && !inLock(w, e.x, e.y, e.r)) continue;
    const d = Math.hypot(e.x - x, e.y - y) * 3 + e.z;
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

function shot(w: World, s: Partial<Shot> & Pick<Shot, "k" | "dmg">): void {
  if (w.shots.length > 260) return;
  w.shots.push({ x: w.x, y: w.y, z: 0.8, vx: 0, vy: 0, vz: SHOT_V, r: 0.35, pierce: 0, life: 1.8, tgt: -1, part: -1, bz: 0, bounce: hasMod(w, "ricochet") ? 1 : 0, hit: [], ...s });
}

export function fireWeapons(w: World, dt: number): void {
  const ids = Object.keys(w.weapons) as WeaponId[];
  for (const id of ids) {
    const lv = lvW(w, id);
    if (lv <= 0) continue;
    FIRE[id](w, lv, dt, evolved(w, id));
  }
}

const FIRE: Record<WeaponId, (w: World, lv: number, dt: number, evo: boolean) => void> = {
  pulse(w, lv, dt, evo) {
    if (!ready(w, "pulse", evo ? 0.14 : 0.2 - 0.012 * lv, dt)) return;
    const n = evo ? 5 : lv >= 4 ? 3 : 2;
    const dmg = 7 + 2.2 * lv + (evo ? 4 : 0);
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * 0.32;
      shot(w, { k: "pulse", x: w.x + off, dmg, vx: off * (evo ? 3 : 1.2), pierce: evo ? 2 : 0 });
    }
    emit(w, { k: "fire", w: "pulse" });
  },
  seeker(w, lv, dt, evo) {
    const list = locked(w);
    const aim = bossAim(w);
    if (!list.length && aim === null) return idle(w, "seeker", dt);
    if (!ready(w, "seeker", 1.25 - 0.08 * lv, dt)) return;
    const n = (1 + Math.floor((lv + 1) / 2)) * (evo ? 2 : 1);
    for (let i = 0; i < n; i++) {
      const t = list.length ? list[i % list.length]! : null;
      const side = i % 2 ? 1 : -1;
      shot(w, { k: "missile", dmg: 18 + 6 * lv, vx: side * 6, vy: 3, vz: 38, tgt: t ? t.id : -2, part: aim ?? -1, life: 3, r: 0.5 * (evo ? 1.35 : 1) });
    }
    emit(w, { k: "fire", w: "seeker" });
  },
  rail(w, lv, dt, evo) {
    if (!ready(w, "rail", (1.6 - 0.12 * lv) * (evo ? 0.7 : 1), dt)) return;
    // The lance snaps to the nearest locked target (an enemy, else the locked boss part), so it is not purely a straight-ahead weapon.
    const t = nearest(w, w.x, w.y, [], true);
    const a = t ? null : bossLock(w);
    const x = t ? t.x : a ? a.x : w.x;
    const y = t ? t.y : a ? a.y : w.y;
    const width = (0.55 + 0.05 * lv) * w.st.area * (evo ? 2 : 1);
    const dmg = 34 + 14 * lv;
    for (const e of w.enemies) {
      if (e.hp > 0 && e.z > 0 && e.z < BEAM_REACH && Math.hypot(e.x - x, e.y - y) < width + e.r) hurtEnemy(w, e, dmg, evo);
    }
    const b = w.boss;
    if (b && b.hp > 0 && b.z < BEAM_REACH) {
      for (const p of b.parts) if (p.hp > 0 && Math.hypot(p.x - x, p.y - y) < width + p.r) hurtPart(w, b, p, dmg, evo);
      if (Math.hypot(b.x - x, b.y - y) < width + b.r) hurtCore(w, b, dmg, evo);
    }
    emit(w, { k: "beam", x, y, w: width, evo });
  },
  aegis(w, lv, _dt, evo) {
    // Orbs are handled every step: they cut bullets and touch enemies near the ship.
    const n = evo ? 6 : 2 + Math.floor(lv / 2);
    const rad = 1.5 * w.st.area;
    const spin = w.t * (2.6 + 0.2 * lv);
    for (let i = 0; i < n; i++) {
      const a = spin + (i / n) * Math.PI * 2;
      const ox = w.x + Math.cos(a) * rad;
      const oy = w.y + Math.sin(a) * rad;
      for (let j = w.bullets.length - 1; j >= 0; j--) {
        const u = w.bullets[j]!;
        if (u.z < 3 && Math.hypot(u.x - ox, u.y - oy) < 0.4 + u.r) {
          w.bullets.splice(j, 1);
          w.score += 3;
          if (evo) shot(w, { k: "reflect", x: ox, y: oy, dmg: 20 + 6 * lv, tgt: nearest(w, ox, oy)?.id ?? -1, vz: 55 });
        }
      }
      for (const e of w.enemies) {
        if (e.hp > 0 && e.z < 3 && e.orbT <= w.t && Math.hypot(e.x - ox, e.y - oy, e.z) < 0.6 + e.r) {
          e.orbT = w.t + 0.35;
          hurtEnemy(w, e, 14 + 6 * lv);
        }
      }
    }
  },
  arc(w, lv, dt, evo) {
    // The first strike needs a lock; the chain then jumps freely.
    const aim = bossAim(w);
    if (!nearest(w, w.x, w.y, [], true) && aim === null) return idle(w, "arc", dt);
    if (!ready(w, "arc", 1.15 - 0.07 * lv, dt)) return;
    const jumps = evo ? 10 : 2 + lv;
    const pts: number[] = [w.x, w.y, 0.6];
    const hit: number[] = [];
    let x = w.x;
    let y = w.y;
    let dmg = 16 + 7 * lv;
    for (let i = 0; i < jumps; i++) {
      const e = nearest(w, x, y, hit, i === 0);
      if (!e || (i > 0 && Math.hypot(e.x - x, e.y - y) > 7 * w.st.area)) break;
      hit.push(e.id);
      pts.push(e.x, e.y, e.z);
      hurtEnemy(w, e, dmg);
      if (evo) e.stun = 0.6;
      x = e.x;
      y = e.y;
      dmg *= 0.92;
    }
    const b = w.boss;
    if (b && b.hp > 0 && hit.length < jumps && (hit.length > 0 || aim !== null)) {
      // The arc strikes the locked part when there is one, else the core.
      const p = aim !== null && aim >= 0 ? b.parts[aim] : undefined;
      if (p && p.hp > 0) {
        pts.push(p.x, p.y, b.z);
        hurtPart(w, b, p, dmg);
      } else {
        pts.push(b.x, b.y, b.z);
        hurtCore(w, b, dmg);
      }
    }
    if (pts.length > 3) emit(w, { k: "arc", pts });
  },
  flak(w, lv, dt, evo) {
    if (!ready(w, "flak", 1.05 - 0.06 * lv, dt)) return;
    const list = locked(w);
    const n = 1 + Math.floor(lv / 2);
    for (let i = 0; i < n; i++) {
      // Nothing locked: the shell bursts straight ahead, where the next wave will be.
      const t = list.length ? w.rng.pick(list) : null;
      const bz = t ? t.z : w.boss ? w.boss.z - 2 : 28 + w.rng.range(0, 12);
      shot(w, { k: "flak", dmg: 15 + 6 * lv, tgt: t ? t.id : -1, bz, vz: 55, vx: t ? (t.x - w.x) * 55 / Math.max(5, t.z) : w.rng.range(-2, 2), vy: t ? (t.y - w.y) * 55 / Math.max(5, t.z) : w.rng.range(-1, 2), life: 2.2, bounce: evo ? 2 : 0 });
    }
  },
  drones(w, lv, dt, evo) {
    if (!ready(w, "drones", (0.5 - 0.03 * lv) * (evo ? 0.5 : 1), dt)) return;
    const n = evo ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const p = droneSpot(w, i, n);
      // Drones fire at the nearest locked enemy, or straight ahead.
      const t = nearest(w, p.x, p.y, [], true);
      const k = t ? 70 / Math.max(6, t.z) : 0;
      shot(w, { k: "drone", x: p.x, y: p.y, dmg: 6 + 2.6 * lv, vx: t ? (t.x - p.x) * k : 0, vy: t ? (t.y - p.y) * k : 0, r: 0.28 });
    }
  },
};

/** Where a wing drone flies, beside the ship. The renderer draws them here too. */
export function droneSpot(w: World, i: number, n: number): { x: number; y: number } {
  const side = i % 2 ? 1 : -1;
  const row = Math.floor(i / 2);
  return { x: w.x + side * (1.25 + 0.55 * row), y: w.y + 0.35 - 0.45 * row + Math.sin(w.t * 3 + i) * 0.12 };
}

export function droneCount(w: World): number {
  return lvW(w, "drones") > 0 ? (evolved(w, "drones") ? 4 : 2) : 0;
}

export function orbCount(w: World): number {
  const lv = lvW(w, "aegis");
  return lv > 0 ? (evolved(w, "aegis") ? 6 : 2 + Math.floor(lv / 2)) : 0;
}

/** Moves player shots and resolves their hits. */
export function moveShots(w: World, dt: number): void {
  const b = w.boss;
  for (let i = w.shots.length - 1; i >= 0; i--) {
    const s = w.shots[i]!;
    s.life -= dt;
    if (s.k === "missile" || s.k === "reflect") steer(w, s, dt);
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
    let dead = s.life <= 0 || s.z > SHOT_REACH;
    if (!dead && s.k === "flak" && (s.z >= s.bz || flakNear(w, s))) {
      flakBurst(w, s);
      dead = true;
    }
    if (!dead) dead = hitEnemies(w, s);
    if (!dead && b && b.hp > 0 && s.z > b.z - 2.5 && s.z < b.z + 3) dead = hitBoss(w, s);
    if (dead) w.shots.splice(i, 1);
  }
}

function steer(w: World, s: Shot, dt: number): void {
  let tx: number;
  let ty: number;
  let tz: number;
  let e = s.tgt >= 0 ? w.enemies.find((q) => q.id === s.tgt && q.hp > 0) : undefined;
  const part = s.tgt === -2 && s.part >= 0 ? w.boss?.parts[s.part] : undefined;
  const bossLost = s.tgt === -2 && (!w.boss || w.boss.hp <= 0 || (s.part >= 0 && !(part && part.hp > 0)));
  if ((!e && s.tgt !== -2) || bossLost) {
    // The target is gone (an enemy, the boss part it flew at, or the boss itself). A missile only takes a new target inside the Lock-on circle; a reflected bullet homes freely.
    const lock = s.k === "missile";
    const n = nearest(w, s.x, s.y, [], lock);
    if (n) {
      s.tgt = n.id;
      e = n;
    } else {
      const a = lock ? bossAim(w) : w.boss && w.boss.hp > 0 ? -1 : null;
      if (a === null) return;
      s.tgt = -2;
      s.part = a;
    }
  }
  if (e) {
    tx = e.x;
    ty = e.y;
    tz = e.z;
  } else if (w.boss && w.boss.hp > 0) {
    // A missile fired at the boss keeps flying at the part (or core) chosen when it locked on.
    const p = aimPoint(w.boss, s.part);
    tx = p.x;
    ty = p.y;
    tz = w.boss.z;
  } else return;
  const dx = tx - s.x;
  const dy = ty - s.y;
  const dz = tz - s.z;
  const d = Math.hypot(dx, dy, dz) || 1;
  const v = s.k === "missile" ? 46 : 60;
  const k = Math.min(1, dt * 5);
  s.vx += ((dx / d) * v - s.vx) * k;
  s.vy += ((dy / d) * v - s.vy) * k;
  s.vz += ((dz / d) * v - s.vz) * k;
}

/** Proximity fuse: a shell bursts once any enemy is inside its blast. */
function flakNear(w: World, s: Shot): boolean {
  const r = 2.1 * w.st.area * 0.8;
  for (const e of w.enemies) {
    if (e.hp > 0 && Math.abs(e.z - s.z) < r + e.r && Math.hypot(e.x - s.x, e.y - s.y) < r + e.r) return true;
  }
  return false;
}

function flakBurst(w: World, s: Shot): void {
  const r = 2.1 * w.st.area;
  blast(w, s.x, s.y, s.z, r, s.dmg, -1, true);
  for (let j = 0; j < s.bounce; j++) {
    const a = w.rng.range(0, Math.PI * 2);
    blast(w, s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, s.z + 1, r * 0.8, s.dmg * 0.6, -1, true);
  }
}

function hitEnemies(w: World, s: Shot): boolean {
  for (const e of w.enemies) {
    if (e.hp <= 0 || s.hit.includes(e.id)) continue;
    if (Math.abs(e.z - s.z) > 1.6 + e.r) continue;
    if (Math.hypot(e.x - s.x, e.y - s.y) > e.r + s.r) continue;
    if (s.k === "missile") {
      blast(w, s.x, s.y, s.z, 1.7 * w.st.area * (s.r > 0.55 ? 1.35 : 1), s.dmg);
      return true;
    }
    if (s.k === "flak") {
      flakBurst(w, s);
      return true;
    }
    hurtEnemy(w, e, s.dmg);
    s.hit.push(e.id);
    if (s.bounce > 0) {
      const n = nearest(w, e.x, e.y, s.hit);
      if (n) {
        s.bounce--;
        const k = 70 / Math.max(4, Math.hypot(n.x - s.x, n.y - s.y, n.z - s.z));
        s.vx = (n.x - s.x) * k;
        s.vy = (n.y - s.y) * k;
        s.vz = (n.z - s.z) * k;
        s.life = 1;
        continue;
      }
    }
    if (s.pierce > 0) {
      s.pierce--;
      continue;
    }
    return true;
  }
  return false;
}

/** Missiles and flak explode the same way on a boss as on any enemy. */
function detonate(w: World, s: Shot, z: number): void {
  s.z = z;
  if (s.k === "flak") flakBurst(w, s);
  else blast(w, s.x, s.y, z, 1.7 * w.st.area * (s.r > 0.55 ? 1.35 : 1), s.dmg);
}

function hitBoss(w: World, s: Shot): boolean {
  const b = w.boss!;
  for (const p of b.parts) {
    if (p.hp > 0 && Math.hypot(p.x - s.x, p.y - s.y) < p.r + s.r) {
      if (s.k === "missile" || s.k === "flak") detonate(w, s, b.z);
      else hurtPart(w, b, p, s.dmg);
      return true;
    }
  }
  if (Math.hypot(b.x - s.x, b.y - s.y) < b.r + s.r) {
    if (s.k === "missile" || s.k === "flak") detonate(w, s, b.z);
    else hurtCore(w, b, s.dmg);
    return true;
  }
  // A miss flies on toward the enemies behind the boss.
  return false;
}
