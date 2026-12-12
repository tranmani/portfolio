import { BOSSES, XL, YL, bossFor, bulletSpeed, diffMods, hpScale, type Pattern } from "./content";
import { emit } from "./combat";
import { laser, pushBullet, ring, spawnEnemy } from "./foes";
import { hasMod, type Boss, type World } from "./world";

/** Radius at the ship's plane that a ring needs to pass over the ship. */
function reach(w: World, x: number, y: number, k: number): number {
  return Math.min(7, Math.max(1.6, Math.hypot(w.x - x, w.y - y) * k));
}

/**
 * Boss fights: a core with breakable parts, three phases of bullet patterns
 * set by core HP, and parts that stop firing once destroyed.
 */

const HOLD_Z = 36;

export function spawnBoss(w: World): void {
  const def = bossFor(w.sector);
  const k = hpScale(w.sector) * diffMods(w.diff).bossHp * diffMods(w.diff).hp;
  const b: Boss = {
    def: BOSSES.indexOf(def),
    x: 0,
    y: 1,
    z: 120,
    hp: def.hp * k,
    max: def.hp * k,
    r: def.r,
    parts: def.parts.map((p) => ({ id: p.id, ox: p.x, oy: p.y, x: p.x, y: p.y + 1, r: p.r, hp: p.hp * k, max: p.hp * k, flash: 0 })),
    t: 0,
    phase: 0,
    timers: [],
    spin: 0,
    flash: 0,
  };
  w.boss = b;
  emit(w, { k: "boss", name: def.name });
}

export function bossDef(b: Boss) {
  return BOSSES[b.def]!;
}

export function updateBoss(w: World, dt: number): void {
  const b = w.boss;
  if (!b || b.hp <= 0) return;
  const def = bossDef(b);
  b.t += dt;
  b.flash = Math.max(0, b.flash - dt);
  if (b.z > HOLD_Z) {
    b.z = Math.max(HOLD_Z, b.z - 40 * dt);
    placeParts(b, def.orbit ?? 0);
    return;
  }
  b.x = Math.sin(b.t * 0.45) * (XL - 2.6);
  b.y = 0.8 + Math.sin(b.t * 0.7) * (YL - 2.8);
  placeParts(b, def.orbit ?? 0);
  for (const p of b.parts) p.flash = Math.max(0, p.flash - dt);
  const next = b.hp < b.max * 0.33 ? 2 : b.hp < b.max * 0.66 ? 1 : 0;
  if (next !== b.phase) {
    b.phase = next;
    b.timers = [];
    w.bullets.length = Math.min(w.bullets.length, 40);
    emit(w, { k: "boom", x: b.x, y: b.y, z: b.z, r: 4, c: 0xffffff });
  }
  const pats = def.phases[b.phase] ?? [];
  const fire = diffMods(w.diff).fire;
  pats.forEach((p, i) => {
    const t = (b.timers[i] ?? 1.2 + i * 0.4) - dt;
    if (t > 0) {
      b.timers[i] = t;
      return;
    }
    b.timers[i] = t + p.every * (p.k === "spiral" ? 1 : fire);
    volley(w, b, p);
  });
}

function placeParts(b: Boss, orbit: number): void {
  const a = b.t * orbit;
  const c = Math.cos(a);
  const s = Math.sin(a);
  for (const p of b.parts) {
    p.x = b.x + p.ox * c - p.oy * s;
    p.y = b.y + p.ox * s + p.oy * c;
  }
}

function volley(w: World, b: Boss, p: Pattern): void {
  let x = b.x;
  let y = b.y;
  if (p.from) {
    const part = b.parts.find((q) => q.id === p.from);
    if (!part || part.hp <= 0) return;
    x = part.x;
    y = part.y;
  }
  const z = b.z - 1;
  const n = p.n ?? 1;
  const sp = p.speed ?? 1;
  const chrono = hasMod(w, "chrono") ? 0.82 : 1;
  switch (p.k) {
    case "aim": {
      const v = bulletSpeed(w.sector) * sp * diffMods(w.diff).shot * chrono;
      const tt = z / v;
      const lx = (w.x - x) / tt;
      const ly = (w.y - y) / tt;
      const ang = Math.atan2(ly, lx);
      for (let i = 0; i < n; i++) {
        const o = (i - (n - 1) / 2) * (p.spread ?? 0) * v * 0.4;
        pushBullet(w, x, y, z, lx - Math.sin(ang) * o, ly + Math.cos(ang) * o, -v, 1.1);
      }
      break;
    }
    case "ring":
      b.spin += 0.37;
      // The ring opens to the ship's distance from the boss, so the player threads a gap.
      ring(w, x, y, z, n, b.spin + b.t * (p.spin ?? 0), sp, reach(w, x, y, 1) / z);
      break;
    case "spiral": {
      for (let i = 0; i < n; i++) ring(w, x, y, z, 1, b.t * (p.spin ?? 1) + (i / n) * Math.PI * 2, sp, reach(w, x, y, 0.8 + 0.4 * Math.sin(b.t * 2)) / z);
      break;
    }
    case "curtain": {
      const v = bulletSpeed(w.sector) * 0.7 * diffMods(w.diff).shot * chrono;
      const horiz = w.rng.chance(0.5);
      const gap = w.rng.int(1, n - 2);
      for (let i = 0; i < n; i++) {
        if (Math.abs(i - gap) <= 0) continue;
        const f = i / (n - 1);
        const px = horiz ? -XL + f * XL * 2 : w.x;
        const py = horiz ? w.y : -YL + f * YL * 2;
        // Each bullet starts at the boss and spreads out to its slot in the wall by the time it arrives.
        const tt = z / v;
        pushBullet(w, x, y, z, (px - x) / tt, (py - y) / tt, -v, 1, 0.38);
      }
      break;
    }
    case "laser":
      laser(w, w.x, w.y, -1, 1.15);
      for (let i = 1; i < n; i++) laser(w, w.rng.range(-XL + 1, XL - 1), w.rng.range(-YL + 1, YL - 1), -1, 1.15 + i * 0.25);
      break;
    case "summon":
      for (let i = 0; i < n; i++) spawnEnemy(w, p.summon ?? "dart", x + (i - (n - 1) / 2) * 1.2, y, false, true, z - 2);
      break;
  }
}
