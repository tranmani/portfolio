import { blast, emit, hurtCore, hurtEnemy, hurtPart } from "./combat";
import { evolved, hasMod, lvW, type Enemy, type Shot, type World } from "./world";
import type { WeaponId } from "./content";

/**
 * The ship's weapons. Each one has a cooldown in w.cds; a level adds DMG and
 * usually more shots. Evolved weapons change shape, not only numbers.
 */

const SHOT_V = 70;
/** How far ahead a weapon looks for targets. */
const RANGE = 95;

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

/** Live enemies ahead, nearest first in z then in the plane. */
function targets(w: World): Enemy[] {
  return w.enemies.filter((e) => e.hp > 0 && e.z > 1 && e.z < RANGE);
}

function nearest(w: World, x: number, y: number, skip: number[] = []): Enemy | null {
  let best: Enemy | null = null;
  let bd = Infinity;
  for (const e of w.enemies) {
    if (e.hp <= 0 || e.z <= 1 || e.z > RANGE || skip.includes(e.id)) continue;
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
  w.shots.push({ x: w.x, y: w.y, z: 0.8, vx: 0, vy: 0, vz: SHOT_V, r: 0.35, pierce: 0, life: 1.8, tgt: -1, bz: 0, bounce: hasMod(w, "ricochet") ? 1 : 0, hit: [], ...s });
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
    if (!ready(w, "seeker", 1.25 - 0.08 * lv, dt)) return;
    const list = targets(w);
    const n = (1 + Math.floor((lv + 1) / 2)) * (evo ? 2 : 1);
    for (let i = 0; i < n; i++) {
      const t = list.length ? list[i % list.length]! : null;
      const side = i % 2 ? 1 : -1;
      shot(w, { k: "missile", dmg: 18 + 6 * lv, vx: side * 6, vy: 3, vz: 38, tgt: t ? t.id : w.boss ? -2 : -1, life: 3, r: 0.5 * (evo ? 1.35 : 1) });
    }
    emit(w, { k: "fire", w: "seeker" });
  },
  rail(w, lv, dt, evo) {
    if (!ready(w, "rail", (1.6 - 0.12 * lv) * (evo ? 0.7 : 1), dt)) return;
    const t = nearest(w, w.x, w.y);
    // The lance snaps a little toward the nearest target, so it is not purely a straight-ahead weapon.
    const x = t && Math.abs(t.x - w.x) < 2.5 ? t.x : w.x;
    const y = t && Math.abs(t.y - w.y) < 2.5 ? t.y : w.y;
    const width = (0.55 + 0.05 * lv) * w.st.area * (evo ? 2 : 1);
    const dmg = 34 + 14 * lv;
    for (const e of w.enemies) {
      if (e.hp > 0 && e.z > 0 && e.z < RANGE + 10 && Math.hypot(e.x - x, e.y - y) < width + e.r) hurtEnemy(w, e, dmg, evo);
    }
    const b = w.boss;
    if (b && b.hp > 0) {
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
        if (u.z < 3 && Math.hypot(u.x - ox, u.y - oy) < 0.55 + u.r) {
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
    if (!ready(w, "arc", 1.15 - 0.07 * lv, dt)) return;
    const jumps = evo ? 10 : 2 + lv;
    const pts: number[] = [w.x, w.y, 0.6];
    const hit: number[] = [];
    let x = w.x;
    let y = w.y;
    let dmg = 16 + 7 * lv;
    for (let i = 0; i < jumps; i++) {
      const e = nearest(w, x, y, hit);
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
    if (b && b.hp > 0 && hit.length < jumps) {
      pts.push(b.x, b.y, b.z);
      hurtCore(w, b, dmg);
    }
    if (pts.length > 3) emit(w, { k: "arc", pts });
  },
  flak(w, lv, dt, evo) {
    if (!ready(w, "flak", 1.05 - 0.06 * lv, dt)) return;
    const list = targets(w);
    const n = 1 + Math.floor(lv / 2);
    for (let i = 0; i < n; i++) {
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
      const t = nearest(w, p.x, p.y);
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
    let dead = s.life <= 0 || s.z > RANGE + 30;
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
  const e = s.tgt >= 0 ? w.enemies.find((q) => q.id === s.tgt && q.hp > 0) : undefined;
  if (e) {
    tx = e.x;
    ty = e.y;
    tz = e.z;
  } else if (w.boss && w.boss.hp > 0) {
    tx = w.boss.x;
    ty = w.boss.y;
    tz = w.boss.z;
  } else {
    const n = nearest(w, s.x, s.y);
    if (!n) return;
    s.tgt = n.id;
    return;
  }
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
