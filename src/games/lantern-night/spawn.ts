import type { Rand } from "../core/rng";
import { BOSS_EVERY, BOSS_ORDER, DAWN, ENEMIES, dmgScale, hpScale, moonMods, spawnRate, waveMix, type EnemyKind } from "./content";
import type { Enemy, World } from "./world";
import { elitePack, emberRain, fresh, rollAffix, treasureMoth } from "./omens";

/**
 * Where the shadows come from: the steady spawn, elites, night events and
 * bosses. The night's random numbers are shared with the simulation, so the
 * same seed still plays the same night.
 */

let R: Rand;

/** Hands this module the night's random numbers; the simulation calls it once at load. */
export function useRand(r: Rand): void {
  R = r;
}

export function diffT(w: World): number {
  return w.t;
}

export function spawn(w: World, k: EnemyKind, x: number, y: number, elite = false, bossScale = 1): Enemy {
  const d = ENEMIES[k];
  const mm = moonMods(w.moon);
  const hp = d.boss ? d.hp * mm.boss * bossScale : d.hp * hpScale(diffT(w)) * mm.hp * (elite ? 8 : 1);
  const e: Enemy = {
    id: w.nextId++,
    k,
    x,
    y,
    kx: 0,
    ky: 0,
    hp,
    max: hp,
    r: d.r * (elite ? 1.5 : 1),
    spd: d.speed * mm.speed * (0.92 + R.next() * 0.16),
    dmg: d.dmg * mm.dmg * (elite ? 1.5 : 1) * dmgScale(diffT(w)),
    xp: d.xp * (elite ? 10 : 1),
    elite,
    boss: !!d.boss,
    t: 2 + R.next() * 2,
    t2: 4 + R.next() * 3,
    dx: 0,
    dy: 0,
    flash: 0,
    thorn: 0,
    burn: 0,
  };
  w.enemies.push(e);
  return e;
}

/** The share of the usual spawn that still comes while a generation-3 boss arena stands. */
const DUEL_SPAWN = 0.2;

export function edgePoint(w: World, ang?: number): [number, number] {
  const a = ang ?? R.next() * Math.PI * 2;
  const r = w.viewR + 30 + R.next() * 40;
  return [w.x + Math.cos(a) * r, w.y + Math.sin(a) * r];
}

export function spawnTick(w: World, dt: number): void {
  const mm = moonMods(w.moon);
  const { rate, cap } = spawnRate(diffT(w), w.moon);
  const capN = Math.floor(cap * mm.spawn);
  // From generation 3 a boss fight is a duel: while the arena stands the crowd thins
  // to a trickle, and elites and night events wait until it falls.
  const duel = w.gen >= 3 && !!w.arena;
  if (duel) {
    w.nextElite += dt;
    w.nextEvent += dt;
  }
  w.spawnAcc += dt * rate * mm.spawn * (duel ? DUEL_SPAWN : 1);
  const mix = waveMix(diffT(w));
  while (w.spawnAcc >= 1) {
    w.spawnAcc -= 1;
    if (w.enemies.length >= capN) continue;
    const k = R.weighted(mix);
    if (k === "bat") {
      // Bats come as a short line, all flying the same way.
      const [x, y] = edgePoint(w);
      const a = Math.atan2(w.y - y, w.x - x) + (R.next() - 0.5) * 0.5;
      for (let i = 0; i < 4; i++) {
        const b = spawn(w, "bat", x - Math.cos(a) * i * 16 + (R.next() - 0.5) * 10, y - Math.sin(a) * i * 16 + (R.next() - 0.5) * 10);
        b.dx = Math.cos(a);
        b.dy = Math.sin(a);
      }
    } else {
      const [x, y] = edgePoint(w);
      spawn(w, k, x, y);
    }
  }

  if (w.t >= w.nextElite) {
    w.nextElite += mm.eliteEvery;
    const kinds = mix.filter(([k]) => k !== "bat");
    const [x, y] = edgePoint(w);
    rollAffix(w, spawn(w, R.weighted(kinds), x, y, true));
    w.ev.push({ t: "elite" });
  }

  if (w.t >= w.nextEvent) {
    w.nextEvent += 150;
    nightEvent(w);
  }

  // Bosses: the Moth Queen at five minutes, the Warden at ten, the Eclipse at fifteen.
  if (w.t >= w.nextBoss) {
    const [k, scale] = bossAt(w, w.t);
    w.nextBoss += BOSS_EVERY;
    w.bossCount++;
    // From generation 3 the boss steps into the arena raised for it.
    const [x, y] = w.gen >= 3 && w.arena ? arenaSpot(w) : edgePoint(w);
    spawn(w, k, x, y, false, scale);
    w.ev.push({ t: "boss", k });
  }
}

/** Which boss comes at clock t, and its health scale: the three in order, then round again stronger. */
export function bossAt(w: World, t: number): [EnemyKind, number] {
  if (w.mode !== "endless" && !w.dawn && t < DAWN + 1) return [BOSS_ORDER[Math.min(2, Math.round(t / BOSS_EVERY) - 1)]!, 1];
  return [BOSS_ORDER[w.bossCount % 3]!, 1 + 0.6 * Math.floor(w.bossCount / 3) + (w.mode === "endless" ? 0.3 : 0.8)];
}

/** Night events in their order: the old three, with the omen events woven between them. */
const ROTATION = [0, 3, 1, 4, 2, 5];

function nightEvent(w: World): void {
  const n = fresh(w) ? ROTATION[w.eventN++ % ROTATION.length]! : w.eventN++ % 3;
  if (n === 3) treasureMoth(w);
  else if (n === 4) emberRain(w);
  else if (n === 5) elitePack(w);
  else if (n === 0) {
    const a = R.next() * Math.PI * 2;
    for (let i = 0; i < 18; i++) {
      const [x, y] = edgePoint(w, a + (R.next() - 0.5) * 0.3);
      const b = spawn(w, "bat", x, y);
      b.dx = -Math.cos(a);
      b.dy = -Math.sin(a);
    }
    w.ev.push({ t: "event", text: "Bat swarm incoming!" });
  } else if (n === 1) {
    const k: EnemyKind = diffT(w) > 480 ? "wraith" : "shade";
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      spawn(w, k, w.x + Math.cos(a) * (w.viewR + 10), w.y + Math.sin(a) * (w.viewR + 10));
    }
    w.ev.push({ t: "event", text: "Surrounded!" });
  } else if (n === 2) {
    const a = R.next() * Math.PI * 2;
    for (let i = 0; i < 36; i++) {
      const [x, y] = edgePoint(w, a + (R.next() - 0.5) * 0.9);
      spawn(w, "wisp", x, y);
    }
    w.ev.push({ t: "event", text: "Wisp swarm incoming!" });
  }
}

/** Where a generation-3 boss steps in: inside the arena, across from the keeper. */
export function arenaSpot(w: World): [number, number] {
  const a = w.arena!;
  let dx = a.x - w.x;
  let dy = a.y - w.y;
  let d = Math.hypot(dx, dy);
  if (d < 20) {
    const ang = R.next() * Math.PI * 2;
    dx = Math.cos(ang);
    dy = Math.sin(ang);
    d = 1;
  }
  a.b = 1;
  return [a.x + (dx / d) * a.r * 0.6, a.y + (dy / d) * a.r * 0.6];
}
