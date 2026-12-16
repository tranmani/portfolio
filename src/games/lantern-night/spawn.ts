import type { Rand } from "../core/rng";
import { tollMods } from "./hazard-rules";
import { BOSS_EVERY, DAWN, ENEMIES, PACE_GEN, TOUGH_GEN, dmgScale, hpScale, moonMods, spawnRate, toughHp, waveMix, type EnemyKind } from "./content";
import { edictMods } from "./weekly";
import type { Enemy, World } from "./world";
import { elitePack, emberRain, fresh, rollAffix, treasureMoth } from "./omens";
import { bossDmg, nightDef, nightMix, slotBoss } from "./nights";
import { BRIDGE_HW, entry, onGround, shapeOf } from "./shape";
import { box, spiral, wall } from "./formations";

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
  const nd = nightDef(w.night);
  const em = edictMods(w);
  const tough = w.gen >= TOUGH_GEN ? toughHp(diffT(w)) : 1;
  const hp = (d.boss ? d.hp * mm.boss * bossScale * em.bossHp : d.hp * hpScale(diffT(w)) * mm.hp * (elite ? 8 : 1) * em.hp * tough) * nd.hp;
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
    spd: d.speed * mm.speed * em.speed * (0.92 + R.next() * 0.16),
    dmg: (d.boss ? bossDmg(w.night, k) : d.dmg) * mm.dmg * (elite ? 1.5 : 1) * dmgScale(diffT(w)) * nd.dmg,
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
  // Generation 12: a Survival Night opens fuller, and a ring of wisps closes in at 0:40.
  const open = w.gen >= PACE_GEN && w.mode === "dusk";
  const { rate, cap } = spawnRate(diffT(w), w.moon, open);
  if (open && w.t >= OPENING_RING && w.t - dt < OPENING_RING) {
    ring(w, "wisp", 22, true);
    w.ev.push({ t: "event", text: "The dark closes in!" });
  }
  const em = edictMods(w);
  // Tolling Bridge: while the bell tolls the shadows rush in (hazards.ts).
  const toll = tollMods(w);
  const capN = Math.floor(cap * mm.spawn * em.spawn * toll.cap);
  // From generation 3 a boss fight is a duel: while the arena stands the crowd thins
  // to a trickle, and elites and night events wait until it falls.
  const duel = w.gen >= 3 && !!w.arena;
  if (duel) {
    w.nextElite += dt;
    w.nextEvent += dt;
  }
  w.spawnAcc += dt * rate * mm.spawn * em.spawn * toll.rate * (duel ? DUEL_SPAWN : 1);
  const mix = nightMix(w.night, waveMix(diffT(w)));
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
      const [x, y] = entry(w, R, k);
      spawn(w, k, x, y);
    }
  }

  if (w.t >= w.nextElite) {
    w.nextElite += mm.eliteEvery * nightDef(w.night).elite * em.elite;
    const kinds = mix.filter(([k]) => k !== "bat");
    rollAffix(w, eliteAt(w, kinds));
    w.ev.push({ t: "elite" });
  }

  if (w.t >= w.nextEvent) {
    // Generation 6 adds the formations, and the events come a little closer together.
    w.nextEvent += w.gen >= 6 ? 110 : 150;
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

/**
 * A new elite of one of these kinds, just off screen. The meadow keeps its old
 * order of draws (place, then kind); a shaped map needs the kind first, as
 * flyers and walkers come in from different places.
 */
export function eliteAt(w: World, kinds: [EnemyKind, number][], ang?: number): Enemy {
  if (shapeOf(w) === "open") {
    const [x, y] = edgePoint(w, ang);
    return spawn(w, R.weighted(kinds), x, y, true);
  }
  const k = R.weighted(kinds);
  const [x, y] = entry(w, R, k, ang);
  return spawn(w, k, x, y, true);
}

/**
 * Which boss comes at clock t, and its health scale: the Night's three in
 * order, then round again stronger. Each slot has the same health on every
 * Night (nights.ts SLOT_HP), so the scale is 1 on the meadow.
 */
export function bossAt(w: World, t: number): [EnemyKind, number] {
  if (w.mode !== "endless" && !w.dawn && t < DAWN + 1) return slotBoss(w.night, Math.min(2, Math.round(t / BOSS_EVERY) - 1));
  const [k, slot] = slotBoss(w.night, w.bossCount);
  return [k, (1 + 0.6 * Math.floor(w.bossCount / 3) + (w.mode === "endless" ? 0.3 : 0.8)) * slot];
}

/** When a generation-12 Survival Night sends its first ring of wisps. */
const OPENING_RING = 40;

/**
 * A ring of shadows just off screen; on the bridge, two lines across the deck, one at each end.
 * over: the ring stays whole beyond the court walls, for flyers (the opening wisps).
 */
function ring(w: World, k: EnemyKind, n: number, over = false): void {
  if (shapeOf(w) === "bridge") {
    const half = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const end = i < half ? -1 : 1;
      const x = (((i % half) + 0.5) / half - 0.5) * 2 * (BRIDGE_HW - 16);
      spawn(w, k, x, w.y + end * (w.viewR + 10));
    }
    return;
  }
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    // In the court the part of the ring beyond a wall comes over the wall
    // instead, but never close to a keeper standing by that wall.
    const rx = w.x + Math.cos(a) * (w.viewR + 10);
    const ry = w.y + Math.sin(a) * (w.viewR + 10);
    if (over) {
      spawn(w, k, rx, ry);
      continue;
    }
    const [x, y] = onGround(w, rx, ry, 20);
    if (Math.hypot(x - w.x, y - w.y) < w.viewR * 0.6) continue;
    spawn(w, k, x, y);
  }
}

/** Night events in their order: the old three, with the omen events woven between them. */
const ROTATION = [0, 3, 1, 4, 2, 5];
/** Generation 6: the three formations (6 wall, 7 spiral, 8 box) join the rotation. */
const ROTATION6 = [0, 6, 3, 1, 7, 4, 2, 8, 5];

export function nightEvent(w: World): void {
  const n = w.gen >= 6 ? ROTATION6[w.eventN++ % ROTATION6.length]! : fresh(w) ? ROTATION[w.eventN++ % ROTATION.length]! : w.eventN++ % 3;
  if (n === 6) wall(w, R);
  else if (n === 7) spiral(w, R);
  else if (n === 8) box(w, R);
  else if (n === 3) treasureMoth(w);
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
    ring(w, diffT(w) > 480 ? "wraith" : "shade", 26);
    w.ev.push({ t: "event", text: shapeOf(w) === "bridge" ? "Shadows at both ends of the bridge!" : "Surrounded!" });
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
  // On the court part of the ring may lie beyond the walls: the boss steps in on the yard side.
  return onGround(w, a.x + (dx / d) * a.r * 0.6, a.y + (dy / d) * a.r * 0.6, 44);
}
