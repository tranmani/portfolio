import { ENEMIES, SHIP_R, XL, YL, bulletSpeed, diffMods, dmgScale, hpScale, scrollSpeed, type EnemyKind } from "./content";
import { addOd, addScore, emit, heal, hurtEnemy, hurtShip } from "./combat";
import { riftDef } from "./rifts";
import { hasMod, tallying, type Enemy, type ObstacleKind, type Spawn, type World } from "./world";

/**
 * Enemies, their bullets and lasers, the obstacles, pickups, and the wave
 * director that feeds them. Waves come from a generator seeded by the run
 * seed and the sector, so the daily sector is the same for everyone.
 */

export const FAR = 115;
const BULLET_DMG = 11;
/** Depth from which incoming gunships start shooting. */
const ENGAGE = 70;
const ENEMY_CAP = 16;
/** How fast a gunship warps in from the far edge. */
const WARP_SPEED = 85;

// ---- Spawning ----

export function spawnEnemy(w: World, kind: EnemyKind, x: number, y: number, elite = false, minion = false, z = FAR): Enemy {
  const def = ENEMIES[kind];
  const dm = diffMods(w.diff);
  const hp = def.hp * hpScale(w.sector) * dm.hp * (elite ? 4 : 1);
  // Enemy looks draw from their own stream, so a spawn skipped at the cap leaves later waves unchanged.
  const r = w.foeRng;
  const e: Enemy = {
    id: w.nid++,
    kind,
    x,
    y,
    z,
    hp,
    max: hp,
    r: def.r * (elite ? 1.3 : 1),
    elite,
    t: 0,
    phase: "in",
    hx: x,
    hy: y,
    hz: kind === "brute" ? r.range(40, 46) : r.range(26, 40),
    ax: r.range(0.6, 2.2),
    ay: r.range(0.3, 1.2),
    stay: kind === "brute" ? r.range(14, 18) : r.range(9, 13),
    seed: r.range(0, 6.28),
    fire: r.range(0.3, 1),
    fire2: r.range(1, 3),
    charge: 0,
    flash: 0,
    stun: 0,
    orbT: 0,
    vx: 0,
    vy: 0,
    shot: false,
    minion,
  };
  w.enemies.push(e);
  w.tally.spawned++;
  return e;
}

function spawnObstacle(w: World, k: ObstacleKind, x: number, y: number, r: number): void {
  w.obstacles.push({ k, x, y, z: FAR + 5, r, done: false });
}

const clampX = (x: number) => Math.max(-XL + 0.6, Math.min(XL - 0.6, x));
const clampY = (y: number) => Math.max(-YL + 0.6, Math.min(YL - 0.6, y));

type WaveKind =
  | "darts" | "dartV" | "drones" | "spinner" | "lancers" | "mines" | "brute"
  | "pillars" | "beams" | "gate" | "rings" | "rocks" | "weavers";

/** Which waves a sector may roll, and how often. New kinds join as the run goes on. */
function waveTable(sector: number): [WaveKind, number][] {
  const t: [WaveKind, number][] = [
    ["darts", 3],
    ["dartV", 2],
    ["drones", 3],
    ["rocks", 1.5],
    ["rings", 1],
    ["pillars", 1.2],
  ];
  if (sector >= 2) t.push(["spinner", 2], ["beams", 1]);
  if (sector >= 3) t.push(["lancers", 2], ["mines", 1.5]);
  if (sector >= 5) t.push(["weavers", 2], ["gate", 1.2]);
  if (sector >= 6) t.push(["brute", 1.2]);
  if (sector >= 9) t.push(["brute", 0.8], ["lancers", 1]);
  return t;
}

function queue(w: World, s: Omit<Spawn, "elite"> & { elite?: boolean }): void {
  w.queue.push({ elite: false, ...s });
}

/** Adds the next wave to the queue. Waves grow by sector. */
export function rollWave(w: World): void {
  const r = w.wave;
  const s = w.sector;
  const rf = riftDef(w.rift);
  // Scrap Field: a third of the waves become asteroid belts and ring runs.
  const k: WaveKind = rf.salvage && r.chance(0.35) ? (r.chance(0.6) ? "rocks" : "rings") : r.weighted(waveTable(s));
  const t = w.t;
  const more = Math.min(5, Math.floor((s - 1) / 2.5));
  const eliteP = s >= 2 ? Math.min(rf.elite > 1 ? 0.6 : 0.25, (0.05 + 0.006 * s) * diffMods(w.diff).elite * rf.elite) : 0;
  const elite = () => r.chance(eliteP);
  switch (k) {
    case "darts": {
      const n = 4 + more;
      const side = r.chance(0.5) ? -1 : 1;
      const y = r.range(-YL + 1, YL - 1);
      for (let i = 0; i < n; i++) queue(w, { at: t + i * 0.28, kind: "dart", x: side * (XL - 0.5), y, a: -side * r.range(1.2, 2.2), b: r.range(-0.6, 0.6) });
      break;
    }
    case "dartV": {
      const n = 5 + more;
      for (let i = 0; i < n; i++) {
        const o = i - (n - 1) / 2;
        queue(w, { at: t + Math.abs(o) * 0.22, kind: "dart", x: o * 1.4, y: YL - 1 - Math.abs(o) * 0.5, a: 0, b: -0.6 });
      }
      break;
    }
    case "drones": {
      const n = 2 + Math.min(3, Math.floor(more * 0.8));
      for (let i = 0; i < n; i++) queue(w, { at: t + i * 0.5, kind: "drone", x: r.range(-XL + 1, XL - 1), y: r.range(-1, YL - 0.8), a: 0, b: 0, elite: elite() });
      break;
    }
    case "spinner":
      queue(w, { at: t, kind: "spinner", x: r.range(-2.5, 2.5), y: r.range(0, 2.5), a: 0, b: 0, elite: elite() });
      if (s >= 7) queue(w, { at: t + 1.2, kind: "spinner", x: r.range(-3, 3), y: r.range(-2, 1), a: 0, b: 0 });
      break;
    case "lancers": {
      const n = 1 + Math.min(2, Math.floor(s / 5));
      for (let i = 0; i < n; i++) queue(w, { at: t + i * 0.9, kind: "lancer", x: r.range(-XL + 1, XL - 1), y: r.range(-2, YL - 1), a: 0, b: 0, elite: elite() });
      break;
    }
    case "mines": {
      const n = 4 + more;
      for (let i = 0; i < n; i++) queue(w, { at: t + i * 0.45, kind: "mine", x: r.range(-XL + 0.8, XL - 0.8), y: r.range(-YL + 0.8, YL - 0.8), a: 0, b: 0 });
      break;
    }
    case "brute":
      queue(w, { at: t, kind: "brute", x: r.range(-2, 2), y: r.range(0, 2), a: 0, b: 0, elite: elite() });
      break;
    case "weavers": {
      const n = 2 + Math.min(2, more);
      for (let i = 0; i < n; i++) queue(w, { at: t + i * 0.6, kind: "weaver", x: r.range(-3, 3), y: r.range(-1.5, 2.5), a: 0, b: 0, elite: elite() });
      break;
    }
    case "rocks": {
      const n = 5 + more * 2;
      for (let i = 0; i < n; i++) queue(w, { at: t + i * 0.35, kind: "rock", x: r.range(-XL, XL), y: r.range(-YL, YL), a: 0, b: 0 });
      break;
    }
    case "pillars": {
      const n = 2 + Math.min(3, more);
      for (let i = 0; i < n; i++) queue(w, { at: t + i * 0.9, kind: "pillar", x: r.range(-XL + 0.5, XL - 0.5), y: 0, a: r.range(0.55, 0.85), b: 0 });
      break;
    }
    case "beams": {
      const n = 2 + Math.min(2, more);
      for (let i = 0; i < n; i++) queue(w, { at: t + i * 1.1, kind: "beam", x: 0, y: r.range(-YL + 0.8, YL - 0.8), a: r.range(0.4, 0.6), b: 0 });
      break;
    }
    case "gate":
      queue(w, { at: t, kind: "gate", x: r.range(-XL + 2, XL - 2), y: r.range(-YL + 1.8, YL - 1.8), a: Math.max(1.5, 2.1 - 0.03 * s), b: 0 });
      break;
    case "rings": {
      let x = r.range(-3, 3);
      let y = r.range(-2, 2);
      for (let i = 0; i < 5; i++) {
        queue(w, { at: t + i * 0.32, kind: "ring", x, y, a: 1.15, b: 0 });
        x = clampX(x + r.range(-1.6, 1.6));
        y = clampY(y + r.range(-1.2, 1.2));
      }
      break;
    }
  }
  const gap = Math.max(1.3, 3.1 - 0.12 * s) * r.range(0.8, 1.2) * rf.gap;
  w.nextWave = t + gap;
}

/** Hunting Ground: one elite Brute, sent in from a random spot ahead. */
export function sendHunter(w: World): void {
  queue(w, { at: w.t, kind: "brute", x: w.foeRng.range(-2.5, 2.5), y: w.foeRng.range(-0.5, 2.5), a: 0, b: 0, elite: true });
}

export function runQueue(w: World): void {
  if (!w.queue.length) return;
  for (let i = w.queue.length - 1; i >= 0; i--) {
    const q = w.queue[i]!;
    if (q.at > w.t) continue;
    w.queue.splice(i, 1);
    if (q.kind === "pillar" || q.kind === "beam" || q.kind === "gate" || q.kind === "ring") {
      spawnObstacle(w, q.kind, q.x, q.y, q.a);
      continue;
    }
    if (w.enemies.length >= ENEMY_CAP + w.sector && q.kind !== "brute") continue;
    const e = spawnEnemy(w, q.kind, q.x, q.y, q.elite);
    if (q.kind === "dart") {
      e.vx = q.a;
      e.vy = q.b;
    }
    if (q.kind === "rock") e.hz = 0;
  }
}

// ---- Enemy behaviour ----

function aimAt(w: World, x: number, y: number, z: number, speedK: number, spread = 0, dmgK = 1, r = 0.32): void {
  const v = bulletSpeed(w.sector) * speedK * diffMods(w.diff).shot * (hasMod(w, "chrono") ? 0.82 : 1) * w.st.shotMul;
  const tt = Math.max(0.4, z / v);
  // Enemies lead their shots a little: flying in a straight line is not safe.
  const lead = Math.min(0.7, 0.35 + 0.025 * w.sector);
  const ax = Math.max(-XL, Math.min(XL, w.x + w.vx * tt * lead));
  const ay = Math.max(-YL, Math.min(YL, w.y + w.vy * tt * lead));
  const lx = (ax - x) / tt;
  const ly = (ay - y) / tt;
  const ang = Math.atan2(ly, lx);
  pushBullet(w, x, y, z, lx - Math.sin(ang) * spread * v * 0.25, ly + Math.cos(ang) * spread * v * 0.25, -v, dmgK, r);
}

export function pushBullet(w: World, x: number, y: number, z: number, vx: number, vy: number, vz: number, dmgK = 1, r = 0.32): void {
  if (w.bullets.length > 420) return;
  w.bullets.push({ x, y, z, vx, vy, vz, r, dmg: BULLET_DMG * dmgK * dmgScale(w.sector) });
}

/** n bullets spreading out in a circle, turned by a; used by spinners and bosses. */
export function ring(w: World, x: number, y: number, z: number, n: number, a: number, speedK: number, spreadK = 0.2): void {
  const v = bulletSpeed(w.sector) * speedK * diffMods(w.diff).shot * (hasMod(w, "chrono") ? 0.82 : 1) * w.st.shotMul;
  for (let i = 0; i < n; i++) {
    const t = a + (i / n) * Math.PI * 2;
    pushBullet(w, x, y, z, Math.cos(t) * v * spreadK, Math.sin(t) * v * spreadK, -v);
  }
}

export function laser(w: World, x: number, y: number, src: number, warn = 1.1): void {
  w.lasers.push({ x: clampX(x), y: clampY(y), warn, life: 0.55, dmg: 22 * dmgScale(w.sector), r: 0.55, hit: false, src });
}

export function updateEnemies(w: World, dt: number): void {
  const fire = diffMods(w.diff).fire;
  const sp = scrollSpeed(w.sector);
  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    e.t += dt;
    e.flash = Math.max(0, e.flash - dt);
    if (e.stun > 0) {
      e.stun -= dt;
      continue;
    }
    switch (e.kind) {
      case "dart": {
        e.z -= sp * 1.35 * dt;
        // Darts curve toward the ship's line a little, so they must be dodged, not just waited out.
        e.x = clampX(e.x + (e.vx + (w.x - e.x) * 0.35) * dt);
        e.y = clampY(e.y + (e.vy + (w.y - e.y) * 0.25) * dt);
        if (!e.shot && e.z < 55 && w.sector >= 2) {
          e.shot = true;
          aimAt(w, e.x, e.y, e.z, 0.9);
        }
        break;
      }
      case "rock":
      case "mine": {
        e.z -= sp * (e.kind === "mine" ? 0.75 : 1) * dt;
        if (e.kind === "mine" && e.z < 30) {
          e.x += Math.sign(w.x - e.x) * Math.min(Math.abs(w.x - e.x), 1.6 * dt);
          e.y += Math.sign(w.y - e.y) * Math.min(Math.abs(w.y - e.y), 1.6 * dt);
        }
        break;
      }
      default:
        hover(w, e, dt, fire);
    }
    ram(w, e);
    if (w.phase === "dead") break;
  }
  for (let i = w.enemies.length - 1; i >= 0; i--) {
    const e = w.enemies[i]!;
    if (e.hp <= 0 || e.z < -6 || e.z > FAR + 20) {
      // A gunship counts as escaped only once it is really gone, not while it can still be shot on its way out.
      if (e.fled && e.hp > 0 && tallying(w)) w.tally.escaped++;
      w.enemies.splice(i, 1);
    }
  }
}

function hover(w: World, e: Enemy, dt: number, fire: number): void {
  if (e.phase === "in") {
    // A fast warp in behind a shield; the first volley comes as soon as it arrives.
    e.z -= WARP_SPEED * dt;
    if (e.z <= e.hz) {
      e.z = e.hz;
      e.phase = "hold";
      e.t = 0;
      e.fire = Math.min(e.fire, 0.25);
    }
  } else if (e.phase === "hold") {
    const swing = e.kind === "weaver" ? 3.2 : e.ax;
    const k = e.kind === "weaver" ? 1.4 : 0.8;
    e.x = clampX(e.hx + Math.sin(e.t * k + e.seed) * swing);
    e.y = clampY(e.hy + Math.sin(e.t * k * 1.3 + e.seed * 2) * e.ay);
    if (e.t > e.stay || w.phase !== "fly") {
      e.phase = "out";
      // A gunship left alive gets away, and fires a parting burst as it goes.
      if (tallying(w) && !e.minion) e.fled = true;
      if (w.phase === "fly" && !e.minion) {
        for (let i = -2; i <= 2; i++) aimAt(w, e.x, e.y, e.z, 0.9, i * 0.4, 1.2);
      }
    }
  } else {
    e.z += 30 * dt;
    e.y += 4 * dt;
  }
  // Gunships open fire on the way in, once they are close enough to aim: killing them in time is the job.
  // No new volleys once the sector is clear.
  if (e.phase === "out" || w.phase !== "fly" || (e.phase === "in" && e.z > ENGAGE)) return;
  e.fire -= dt;
  if (e.fire > 0) return;
  const elite = (e.elite ? 0.75 : 1) * 0.8;
  switch (e.kind) {
    case "drone":
      aimAt(w, e.x, e.y, e.z, 1);
      if (e.elite || w.sector >= 3) {
        aimAt(w, e.x, e.y, e.z, 1, -0.7);
        aimAt(w, e.x, e.y, e.z, 1, 0.7);
      }
      e.fire = 1.3 * fire * elite;
      break;
    case "spinner":
      ring(w, e.x, e.y, e.z, (e.elite ? 12 : 9) + Math.min(5, Math.floor(w.sector / 3)), e.t * 0.7, 0.75, 0.22);
      e.fire = 2.1 * fire * elite;
      break;
    case "weaver":
      aimAt(w, e.x, e.y, e.z, 0.95, -0.5);
      aimAt(w, e.x, e.y, e.z, 0.95, 0.5);
      e.fire = 1.3 * fire * elite;
      break;
    case "lancer":
      laser(w, w.x, w.y, e.id);
      if (e.elite) laser(w, w.x + (w.x > 0 ? -2.2 : 2.2), w.y, e.id, 1.3);
      e.fire = 3.4 * fire * elite;
      break;
    case "brute":
      for (let i = -3; i <= 3; i++) aimAt(w, e.x, e.y, e.z, 0.8, i * 0.5, 1.4, 0.45);
      e.fire = 2.3 * fire * elite;
      break;
    default:
      e.fire = 9;
  }
}

/** Contact at the ship's plane. Rams destroy small foes and hurt the ship; Spiked Hull hits back. */
function ram(w: World, e: Enemy): void {
  if (Math.abs(e.z) > e.r + 0.4) return;
  if (Math.hypot(e.x - w.x, e.y - w.y) > e.r + SHIP_R) return;
  if (e.rammed) return;
  e.rammed = true;
  const def = ENEMIES[e.kind];
  hurtShip(w, def.ram * dmgScale(w.sector) * (e.elite ? 1.5 : 1), true);
  if (w.phase === "dead") return;
  if (e.kind === "dart" || e.kind === "mine" || e.kind === "rock" || hasMod(w, "spikes")) {
    hurtEnemy(w, e, hasMod(w, "spikes") ? 150 : 999, true);
  }
  if (e.kind === "mine") emit(w, { k: "boom", x: e.x, y: e.y, z: e.z, r: 2.2, c: 0xff6a3d });
}

// ---- Bullets and lasers ----

export function updateBullets(w: World, dt: number): void {
  const gr = w.st.graze;
  for (let i = w.bullets.length - 1; i >= 0; i--) {
    const b = w.bullets[i]!;
    const was = b.z;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (was > 0 && b.z <= 0) {
      const d = Math.hypot(b.x - w.x, b.y - w.y);
      if (d < b.r + SHIP_R) {
        const hit = hurtShip(w, b.dmg);
        // Second Wind clears every bullet, this one included.
        if (w.bullets[i] !== b) break;
        if (hit) {
          w.bullets.splice(i, 1);
          continue;
        }
      } else if (d < b.r + SHIP_R + gr && w.inv <= 0) {
        w.run.grazes++;
        if (tallying(w)) w.tally.grazes++;
        addOd(w, 2.2);
        addScore(w, 6);
        if (hasMod(w, "graze")) heal(w, 1);
        emit(w, { k: "graze", x: b.x, y: b.y });
      }
    }
    if (b.z < -4 || Math.abs(b.x) > XL + 8 || Math.abs(b.y) > YL + 8) w.bullets.splice(i, 1);
  }
  for (let i = w.lasers.length - 1; i >= 0; i--) {
    const l = w.lasers[i]!;
    if (l.warn > 0) {
      // A lancer shot down while it aims never fires.
      if (l.src >= 0 && !w.enemies.some((e) => e.id === l.src && e.hp > 0)) {
        w.lasers.splice(i, 1);
        continue;
      }
      l.warn -= dt;
      continue;
    }
    l.life -= dt;
    if (!l.hit && Math.hypot(l.x - w.x, l.y - w.y) < l.r + SHIP_R * 0.8) {
      if (hurtShip(w, l.dmg)) l.hit = true;
    }
    if (l.life <= 0) w.lasers.splice(i, 1);
  }
}

// ---- Obstacles and pickups ----

export function updateObstacles(w: World, dt: number): void {
  const sp = scrollSpeed(w.sector);
  for (let i = w.obstacles.length - 1; i >= 0; i--) {
    const o = w.obstacles[i]!;
    const was = o.z;
    o.z -= sp * dt;
    if (!o.done && was > 0 && o.z <= 0) {
      o.done = true;
      let hit = false;
      if (o.k === "pillar") hit = Math.abs(w.x - o.x) < o.r + SHIP_R * 0.7;
      else if (o.k === "beam") hit = Math.abs(w.y - o.y) < o.r + SHIP_R * 0.7;
      else if (o.k === "gate") hit = Math.hypot(w.x - o.x, w.y - o.y) > o.r - SHIP_R * 0.5;
      else if (Math.hypot(w.x - o.x, w.y - o.y) < o.r) {
        w.combo++;
        w.comboT = 2.5;
        w.run.bestCombo = Math.max(w.run.bestCombo, w.combo);
        if (tallying(w)) w.tally.combo = Math.max(w.tally.combo, w.combo);
        w.scrap += Math.round((3 + w.sector * 0.5) * w.st.scrapMul);
        addScore(w, 40 + 6 * w.sector);
        addOd(w, 6);
        emit(w, { k: "ring" });
      }
      if (hit) {
        hurtShip(w, 18 * dmgScale(w.sector), true);
        if (w.phase === "dead") return;
      } else if (o.k === "gate") {
        addScore(w, 60 + 8 * w.sector);
        emit(w, { k: "ring" });
      }
    }
    if (o.z < -8) w.obstacles.splice(i, 1);
  }
}

export function updatePickups(w: World, dt: number): void {
  // Squadron's drones sweep scrap in from a wider band.
  const squad = w.evo.includes("drones") ? 1.6 : 1;
  for (let i = w.pickups.length - 1; i >= 0; i--) {
    const p = w.pickups[i]!;
    const reach = w.st.magnet * (p.k === "scrap" ? squad : 1);
    p.z -= 30 * dt;
    const d = Math.hypot(p.x - w.x, p.y - w.y);
    if (p.z < 14 && d < reach * 2.6) {
      const k = Math.min(1, dt * 7);
      p.x += (w.x - p.x) * k;
      p.y += (w.y - p.y) * k;
    }
    if (p.z <= 0.6 && Math.hypot(p.x - w.x, p.y - w.y) < reach) {
      if (p.k === "scrap") w.scrap += p.v;
      else if (p.k === "repair") heal(w, w.st.maxHp * p.v);
      else addOd(w, p.v);
      emit(w, { k: "pick", p: p.k, v: p.v });
      w.pickups.splice(i, 1);
      continue;
    }
    if (p.z < -3) w.pickups.splice(i, 1);
  }
}
