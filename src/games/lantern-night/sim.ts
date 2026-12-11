import { Rand } from "../core/rng";
import {
  BOSS_EVERY,
  BOSS_ORDER,
  DAWN,
  ENEMIES,
  WEAPONS,
  CHARMS,
  WEAPON_MAX,
  canAwaken,
  hpScale,
  lv,
  moonMods,
  spawnRate,
  stats,
  waveMix,
  weaponFinal,
  xpNeed,
  type EnemyKind,
  type KeeperId,
  type Levels,
  type Stats,
  type WeaponId,
} from "./content";

/**
 * The night itself, with no screen: the keeper, the shadows, every weapon and
 * pickup. A World is plain data, so a run can be saved as JSON and picked up
 * again. Only the short-lived things (shots, rings, sparks of light) are
 * dropped from a save; they are back within a second anyway.
 */

export type RunMode = "dusk" | "daily" | "endless";

export interface Enemy {
  id: number;
  k: EnemyKind;
  x: number;
  y: number;
  kx: number;
  ky: number;
  hp: number;
  max: number;
  r: number;
  spd: number;
  dmg: number;
  xp: number;
  elite: boolean;
  boss: boolean;
  /** Ability timers. */
  t: number;
  t2: number;
  /** Bats fly straight; this is their heading. */
  dx: number;
  dy: number;
  flash: number;
  thorn: number;
  burn: number;
}

export interface Gem {
  x: number;
  y: number;
  v: number;
  pull: boolean;
}

export interface Item {
  x: number;
  y: number;
  k: "heart" | "chest" | "magnet";
  big: boolean;
}

export interface Shot {
  k: "arrow" | "fly" | "kite" | "orb";
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  life: number;
  pierce: number;
  r: number;
  tgt: number;
  back: boolean;
  hits: number[];
}

export interface Ring {
  k: "bell" | "flare" | "boom" | "wind";
  x: number;
  y: number;
  r: number;
  max: number;
  spd: number;
  dmg: number;
  knock: number;
  hits: number[];
  life: number;
}

export interface Patch {
  x: number;
  y: number;
  r: number;
  dmg: number;
  life: number;
  tick: number;
}

export interface Strike {
  x: number;
  y: number;
  r: number;
  dmg: number;
  t: number;
}

export interface Fx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

export type Ev =
  | { t: "level" }
  | { t: "hurt" }
  | { t: "kill"; boss: boolean }
  | { t: "boss"; k: EnemyKind }
  | { t: "bossdown"; k: EnemyKind }
  | { t: "dawn" }
  | { t: "dead" }
  | { t: "wind" }
  | { t: "heart" }
  | { t: "chest"; text: string }
  | { t: "awake"; id: WeaponId }
  | { t: "elite" }
  | { t: "event"; text: string };

export interface World {
  mode: RunMode;
  keeper: KeeperId;
  moon: number;
  rs: number;
  /** Seconds of night played. */
  t: number;
  kills: number;
  bosses: number;
  chests: number;
  gold: number;
  level: number;
  xp: number;
  pending: number;
  rerolls: number;
  x: number;
  y: number;
  hp: number;
  inv: number;
  fx0: number;
  fy0: number;
  weapons: Levels;
  charms: Levels;
  awake: string[];
  cds: Partial<Record<string, number>>;
  enemies: Enemy[];
  gems: Gem[];
  items: Item[];
  shots: Shot[];
  rings: Ring[];
  patches: Patch[];
  strikes: Strike[];
  fx: Fx[];
  nextId: number;
  spawnAcc: number;
  nextElite: number;
  nextBoss: number;
  bossCount: number;
  nextEvent: number;
  eventN: number;
  thornA: number;
  /** True once the Eclipse has fallen. */
  dawn: boolean;
  dead: boolean;
  windUsed: boolean;
  hurtAt: number;
  /** When the first hit landed, or -1. */
  firstHurt: number;
  codex: Partial<Record<string, number>>;
  /** Half the view's diagonal in world units, set by the screen. */
  viewR: number;
  ev: Ev[];
}

const R = new Rand(1);
let ST: Stats = stats("wren", {});

export function newWorld(mode: RunMode, keeper: KeeperId, moon: number, seed: number): World {
  const st = stats(keeper, {});
  const start = WEAPONS.find((w) => w.id === ({ wren: "flare", oren: "arrows", bram: "bell", ivy: "thorns", sable: "fireflies" } as const)[keeper])!;
  return {
    mode,
    keeper,
    moon,
    rs: seed >>> 0,
    t: mode === "endless" ? 300 : 0,
    kills: 0,
    bosses: 0,
    chests: 0,
    gold: 0,
    level: 1,
    xp: 0,
    pending: 0,
    rerolls: 3,
    x: 0,
    y: 0,
    hp: st.maxHp,
    inv: 0,
    fx0: 1,
    fy0: 0,
    weapons: { [start.id]: 1 },
    charms: {},
    awake: [],
    cds: {},
    enemies: [],
    gems: [],
    items: [],
    shots: [],
    rings: [],
    patches: [],
    strikes: [],
    fx: [],
    nextId: 1,
    spawnAcc: 0,
    nextElite: mode === "endless" ? 320 : 60,
    nextBoss: mode === "endless" ? 600 : BOSS_EVERY,
    bossCount: 0,
    nextEvent: mode === "endless" ? 330 : 120,
    eventN: 0,
    thornA: 0,
    dawn: false,
    dead: false,
    windUsed: false,
    hurtAt: -1,
    firstHurt: -1,
    codex: {},
    viewR: 420,
    ev: [],
  };
}

/** The run's own random numbers, for things outside the step such as level-up offers. */
export function withRng<T>(w: World, fn: (r: Rand) => T): T {
  R.s = w.rs;
  const out = fn(R);
  w.rs = R.s;
  return out;
}

export function statsOf(w: World): Stats {
  return stats(w.keeper, w.charms);
}

export function playerSpeed(w: World): number {
  return 105 * statsOf(w).speed;
}

export function bossAlive(w: World): Enemy | null {
  for (const e of w.enemies) if (e.boss && e.hp > 0) return e;
  return null;
}

/** For saving: the world without the short-lived things. */
export function snapshot(w: World): World {
  return { ...w, shots: [], rings: [], patches: [], strikes: [], fx: [], ev: [] };
}

// ---- Spatial grid over the area around the keeper ----

const CELL = 48;
const SPAN = 36;
const heads = new Int32Array(SPAN * SPAN);
let nexts = new Int32Array(512);
let gx0 = 0;
let gy0 = 0;

function buildGrid(w: World): void {
  heads.fill(-1);
  if (nexts.length < w.enemies.length) nexts = new Int32Array(w.enemies.length * 2);
  gx0 = Math.floor(w.x / CELL) - SPAN / 2;
  gy0 = Math.floor(w.y / CELL) - SPAN / 2;
  for (let i = 0; i < w.enemies.length; i++) {
    const e = w.enemies[i]!;
    const cx = Math.floor(e.x / CELL) - gx0;
    const cy = Math.floor(e.y / CELL) - gy0;
    if (cx < 0 || cy < 0 || cx >= SPAN || cy >= SPAN) continue;
    const c = cy * SPAN + cx;
    nexts[i] = heads[c]!;
    heads[c] = i;
  }
}

/** Calls fn for every live shadow whose body may touch the circle. */
function near(w: World, x: number, y: number, r: number, fn: (e: Enemy) => void): void {
  const pad = 48;
  const c0 = Math.max(0, Math.floor((x - r - pad) / CELL) - gx0);
  const c1 = Math.min(SPAN - 1, Math.floor((x + r + pad) / CELL) - gx0);
  const r0 = Math.max(0, Math.floor((y - r - pad) / CELL) - gy0);
  const r1 = Math.min(SPAN - 1, Math.floor((y + r + pad) / CELL) - gy0);
  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) {
      let i = heads[cy * SPAN + cx]!;
      while (i >= 0) {
        const e = w.enemies[i]!;
        if (e.hp > 0) {
          const d = r + e.r;
          const dx = e.x - x;
          const dy = e.y - y;
          if (dx * dx + dy * dy <= d * d) fn(e);
        }
        i = nexts[i]!;
      }
    }
  }
}

function nearest(w: World, x: number, y: number, maxR: number, skip: number[] = []): Enemy | null {
  let best: Enemy | null = null;
  let bd = maxR * maxR;
  for (const e of w.enemies) {
    if (e.hp <= 0 || skip.includes(e.id)) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

// ---- Spawning ----

function diffT(w: World): number {
  return w.mode === "endless" ? w.t + 120 : w.t;
}

function spawn(w: World, k: EnemyKind, x: number, y: number, elite = false, bossScale = 1): Enemy {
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
    dmg: d.dmg * mm.dmg * (elite ? 1.5 : 1) * (1 + diffT(w) / 1800),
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

function edgePoint(w: World, ang?: number): [number, number] {
  const a = ang ?? R.next() * Math.PI * 2;
  const r = w.viewR + 30 + R.next() * 40;
  return [w.x + Math.cos(a) * r, w.y + Math.sin(a) * r];
}

function spawnTick(w: World, dt: number): void {
  const mm = moonMods(w.moon);
  const { rate, cap } = spawnRate(diffT(w), w.moon);
  const capN = Math.floor(cap * mm.spawn);
  w.spawnAcc += dt * rate * mm.spawn;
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
    spawn(w, R.weighted(kinds), x, y, true);
    w.ev.push({ t: "elite" });
  }

  if (w.t >= w.nextEvent) {
    w.nextEvent += 150;
    nightEvent(w);
  }

  // Bosses: the Moth Queen at five minutes, the Warden at ten, the Eclipse at fifteen.
  if (w.t >= w.nextBoss) {
    w.nextBoss += BOSS_EVERY;
    let k: EnemyKind;
    let scale = 1;
    if (w.mode !== "endless" && !w.dawn && w.t < DAWN + 1) {
      k = BOSS_ORDER[Math.min(2, Math.round(w.t / BOSS_EVERY) - 1)]!;
    } else {
      k = BOSS_ORDER[w.bossCount % 3]!;
      scale = 1 + 0.6 * Math.floor(w.bossCount / 3) + (w.mode === "endless" ? 0.3 : 0.8);
    }
    w.bossCount++;
    const [x, y] = edgePoint(w);
    spawn(w, k, x, y, false, scale);
    w.ev.push({ t: "boss", k });
  }
}

function nightEvent(w: World): void {
  const n = w.eventN++ % 3;
  if (n === 0) {
    const a = R.next() * Math.PI * 2;
    for (let i = 0; i < 18; i++) {
      const [x, y] = edgePoint(w, a + (R.next() - 0.5) * 0.3);
      const b = spawn(w, "bat", x, y);
      b.dx = -Math.cos(a);
      b.dy = -Math.sin(a);
    }
    w.ev.push({ t: "event", text: "A flock of bats!" });
  } else if (n === 1) {
    const k: EnemyKind = diffT(w) > 480 ? "wraith" : "shade";
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      spawn(w, k, w.x + Math.cos(a) * (w.viewR + 10), w.y + Math.sin(a) * (w.viewR + 10));
    }
    w.ev.push({ t: "event", text: "They are closing in a ring." });
  } else {
    const a = R.next() * Math.PI * 2;
    for (let i = 0; i < 36; i++) {
      const [x, y] = edgePoint(w, a + (R.next() - 0.5) * 0.9);
      spawn(w, "wisp", x, y);
    }
    w.ev.push({ t: "event", text: "A cloud of wisps." });
  }
}

// ---- Damage ----

function fx(w: World, x: number, y: number, n: number, color: string, speed = 90, size = 3): void {
  for (let i = 0; i < n && w.fx.length < 260; i++) {
    const a = R.next() * Math.PI * 2;
    const s = speed * (0.3 + R.next() * 0.7);
    w.fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35 + R.next() * 0.35, color, size });
  }
}

export function hit(w: World, e: Enemy, dmg: number, knock = 0, fromX = w.x, fromY = w.y): void {
  if (e.hp <= 0) return;
  e.hp -= dmg;
  e.flash = 0.08;
  if (knock > 0 && !e.boss) {
    const dx = e.x - fromX;
    const dy = e.y - fromY;
    const l = Math.hypot(dx, dy) || 1;
    const k = e.k === "brute" || e.elite ? knock * 0.35 : knock;
    e.kx += (dx / l) * k * 4;
    e.ky += (dy / l) * k * 4;
  }
  if (e.hp <= 0) kill(w, e);
}

function dropGem(w: World, x: number, y: number, v: number): void {
  if (w.gems.length >= 320) {
    // Too many on the ground: fold the value into an old one.
    const g = w.gems[Math.floor(R.next() * w.gems.length)]!;
    g.v += v;
    return;
  }
  w.gems.push({ x, y, v, pull: false });
}

function kill(w: World, e: Enemy): void {
  w.kills++;
  w.codex[e.k] = (w.codex[e.k] ?? 0) + 1;
  const st = ST;
  const d = ENEMIES[e.k];
  fx(w, e.x, e.y, e.boss ? 40 : e.elite ? 14 : 5, e.elite ? "#ffd36b" : "#b8b0ff", e.boss ? 200 : 90);
  dropGem(w, e.x, e.y, e.xp);
  if (e.elite) w.items.push({ x: e.x, y: e.y, k: "chest", big: false });
  else if (!e.boss && R.chance(0.004 * st.luck * moonMods(w.moon).heart)) w.items.push({ x: e.x, y: e.y, k: "heart", big: false });
  else if (!e.boss && R.chance(0.0015 * st.luck)) w.items.push({ x: e.x, y: e.y, k: "magnet", big: false });
  if (e.k === "splitter") {
    for (let i = 0; i < 2; i++) spawn(w, "wisp", e.x + (i ? 8 : -8), e.y);
  }
  if (e.boss) {
    w.bosses++;
    w.items.push({ x: e.x, y: e.y, k: "chest", big: true });
    for (let i = 0; i < 12; i++) dropGem(w, e.x + (R.next() - 0.5) * 60, e.y + (R.next() - 0.5) * 60, Math.ceil(d.xp / 6));
    w.ev.push({ t: "bossdown", k: e.k });
    if (e.k === "eclipse" && !w.dawn && w.mode !== "endless") {
      w.dawn = true;
      w.ev.push({ t: "dawn" });
    }
  }
  w.ev.push({ t: "kill", boss: e.boss });
}

function hurt(w: World, amount: number, src: Enemy | null): void {
  if (w.inv > 0 || w.dead) return;
  const st = ST;
  const dmg = Math.max(1, amount - st.armor);
  w.hp -= dmg;
  w.inv = 0.45;
  w.hurtAt = w.t;
  if (w.firstHurt < 0) w.firstHurt = w.t;
  w.ev.push({ t: "hurt" });
  if (src && w.awake.includes("thorns")) hit(w, src, 30 * st.might, 30);
  if (w.hp <= 0) {
    if (!w.windUsed && moonMods(w.moon).secondWind) {
      w.windUsed = true;
      w.hp = st.maxHp * 0.5;
      w.inv = 2;
      w.rings.push({ k: "wind", x: w.x, y: w.y, r: 0, max: 260, spd: 520, dmg: 0, knock: 0, hits: [], life: 1 });
      for (const e of w.enemies) {
        if ((e.x - w.x) ** 2 + (e.y - w.y) ** 2 < 260 * 260) hit(w, e, e.boss ? 400 : 99999, 60);
      }
      w.shots = w.shots.filter((s) => s.k !== "orb");
      w.ev.push({ t: "wind" });
    } else {
      w.hp = 0;
      w.dead = true;
      w.ev.push({ t: "dead" });
    }
  }
}

// ---- Weapons ----

function fire(w: World, id: WeaponId, dt: number): void {
  const level = lv(w.weapons, id);
  if (!level) return;
  const awake = w.awake.includes(id);
  const s = weaponFinal(id, level, ST, awake);
  if (id === "thorns") {
    w.thornA += s.speed * dt;
    for (let i = 0; i < s.count; i++) {
      const a = w.thornA + (i / s.count) * Math.PI * 2;
      const x = w.x + Math.cos(a) * s.area;
      const y = w.y + Math.sin(a) * s.area;
      near(w, x, y, 9, (e) => {
        if (e.thorn > 0) return;
        e.thorn = s.cd;
        hit(w, e, s.dmg, 10, w.x, w.y);
      });
    }
    return;
  }
  const cd = (w.cds[id] ?? 0) - dt;
  if (cd > 0) {
    w.cds[id] = cd;
    return;
  }
  w.cds[id] = cd + s.cd;
  switch (id) {
    case "flare": {
      w.rings.push({ k: "flare", x: w.x, y: w.y, r: s.area * 0.4, max: s.area, spd: s.area * 5, dmg: 0, knock: 0, hits: [], life: 1 });
      near(w, w.x, w.y, s.area, (e) => hit(w, e, s.dmg, s.knock));
      if (awake) w.hp = Math.min(ST.maxHp, w.hp + 1);
      break;
    }
    case "arrows": {
      const taken: number[] = [];
      for (let i = 0; i < s.count; i++) {
        const t = nearest(w, w.x, w.y, 420, taken);
        let a: number;
        if (t) {
          taken.push(t.id);
          a = Math.atan2(t.y - w.y, t.x - w.x);
        } else a = Math.atan2(w.fy0, w.fx0) + (i - (s.count - 1) / 2) * 0.2;
        shoot(w, "arrow", a, s.speed, s.dmg, s.dur, s.pierce, 4);
      }
      if (awake) for (let i = 0; i < 8; i++) shoot(w, "arrow", (i / 8) * Math.PI * 2 + w.t, s.speed, s.dmg, s.dur, s.pierce, 4);
      break;
    }
    case "bell": {
      for (let i = 0; i < s.count; i++) {
        w.rings.push({ k: "bell", x: w.x, y: w.y, r: -i * 60, max: s.area, spd: s.speed, dmg: s.dmg, knock: s.knock, hits: [], life: 1 });
      }
      if (awake) w.hp = Math.min(ST.maxHp, w.hp + 4);
      break;
    }
    case "fireflies": {
      for (let i = 0; i < s.count; i++) {
        const a = R.next() * Math.PI * 2;
        const sh = shoot(w, "fly", a, s.speed, s.dmg, s.dur, 0, 4);
        const t = nearest(w, w.x + Math.cos(a) * 80, w.y + Math.sin(a) * 80, 380);
        sh.tgt = t ? t.id : -1;
      }
      break;
    }
    case "comet": {
      const pool = w.enemies.filter((e) => e.hp > 0 && Math.abs(e.x - w.x) < w.viewR * 0.8 && Math.abs(e.y - w.y) < w.viewR * 0.9);
      for (let i = 0; i < s.count; i++) {
        const e = pool.length ? pool[Math.floor(R.next() * pool.length)]! : null;
        const x = e ? e.x : w.x + (R.next() - 0.5) * 300;
        const y = e ? e.y : w.y + (R.next() - 0.5) * 300;
        w.strikes.push({ x, y, r: s.area, dmg: s.dmg, t: 0.4 + i * 0.08 });
      }
      break;
    }
    case "kite": {
      const base = Math.atan2(w.fy0, w.fx0);
      const n = awake ? s.count + 4 : s.count;
      for (let i = 0; i < n; i++) {
        const a = awake ? base + (i / n) * Math.PI * 2 : base + (i - (n - 1) / 2) * 0.35;
        shoot(w, "kite", a, s.speed, s.dmg, 1.3 * ST.dur, 99, s.area);
      }
      break;
    }
    case "embers": {
      w.patches.push({ x: w.x + (R.next() - 0.5) * 6, y: w.y + (R.next() - 0.5) * 6, r: s.area, dmg: s.dmg, life: s.dur, tick: 0 });
      if (w.patches.length > 90) w.patches.shift();
      break;
    }
  }
}

function shoot(w: World, k: Shot["k"], a: number, speed: number, dmg: number, life: number, pierce: number, r: number): Shot {
  const s: Shot = { k, x: w.x, y: w.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg, life, pierce, r, tgt: -1, back: false, hits: [] };
  w.shots.push(s);
  return s;
}

// ---- Chests ----

export function openChest(w: World, big: boolean): void {
  w.chests++;
  const ready = canAwaken(w.weapons, w.charms, w.awake);
  if (ready.length && (big || R.chance(0.25 * ST.luck))) {
    const id = ready[Math.floor(R.next() * ready.length)]!;
    w.awake.push(id);
    w.ev.push({ t: "awake", id });
    return;
  }
  const n = big ? 3 : R.chance(0.15 * ST.luck) ? 3 : 1;
  const names: string[] = [];
  for (let i = 0; i < n; i++) {
    const opts: [string, "w" | "c"][] = [];
    for (const x of WEAPONS) if (lv(w.weapons, x.id) > 0 && lv(w.weapons, x.id) < WEAPON_MAX) opts.push([x.id, "w"]);
    for (const x of CHARMS) if (lv(w.charms, x.id) > 0 && lv(w.charms, x.id) < x.max) opts.push([x.id, "c"]);
    if (!opts.length) break;
    const [id, t] = opts[Math.floor(R.next() * opts.length)]!;
    if (t === "w") {
      w.weapons[id] = lv(w.weapons, id) + 1;
      names.push(WEAPONS.find((x) => x.id === id)!.name);
    } else {
      w.charms[id] = lv(w.charms, id) + 1;
      names.push(CHARMS.find((x) => x.id === id)!.name);
      if (id === "heart") w.hp += 20;
    }
  }
  if (!names.length) {
    w.gold += 800;
    w.hp = ST.maxHp;
    w.ev.push({ t: "chest", text: "Chest: 800 points and a full heal" });
  } else w.ev.push({ t: "chest", text: `Chest: ${names.join(", ")} up` });
  ST = stats(w.keeper, w.charms);
}

// ---- The step ----

export function step(w: World, dt: number, mx: number, my: number): void {
  if (w.dead) return;
  R.s = w.rs;
  ST = stats(w.keeper, w.charms);
  w.t += dt;

  // Keeper
  const sp = 105 * ST.speed;
  w.x += mx * sp * dt;
  w.y += my * sp * dt;
  if (mx || my) {
    w.fx0 = mx;
    w.fy0 = my;
  }
  w.inv = Math.max(0, w.inv - dt);
  if (ST.regen) w.hp = Math.min(ST.maxHp, w.hp + ST.regen * dt);
  if (w.hp > ST.maxHp) w.hp = ST.maxHp;

  spawnTick(w, dt);
  buildGrid(w);

  // Shadows
  const far2 = (w.viewR + 260) ** 2;
  for (let i = 0; i < w.enemies.length; i++) {
    const e = w.enemies[i]!;
    if (e.hp <= 0) continue;
    e.flash = Math.max(0, e.flash - dt);
    e.thorn = Math.max(0, e.thorn - dt);
    const dx = w.x - e.x;
    const dy = w.y - e.y;
    const d2 = dx * dx + dy * dy;
    const d = Math.sqrt(d2) || 1;
    if (d2 > far2 && !e.boss) {
      if (e.k === "bat") {
        e.hp = 0;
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
    if (e.k === "bat") {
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
    } else {
      vx = (dx / d) * e.spd;
      vy = (dy / d) * e.spd;
      if (e.boss) bossAct(w, e, dt, d, dx, dy);
    }
    e.x += (vx + e.kx) * dt;
    e.y += (vy + e.ky) * dt;
    e.kx *= 0.86;
    e.ky *= 0.86;
    // Keep them from piling into one dot.
    if (!e.boss && e.k !== "bat") {
      near(w, e.x, e.y, e.r * 0.6, (o) => {
        if (o === e || o.k === "bat") return;
        const ox = e.x - o.x;
        const oy = e.y - o.y;
        const od = Math.hypot(ox, oy) || 0.01;
        const push = (e.r + o.r - od) * 0.25;
        if (push > 0) {
          e.x += (ox / od) * push;
          e.y += (oy / od) * push;
        }
      });
    }
    if (d < e.r + 10) hurt(w, e.dmg, e);
  }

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
  w.fx = w.fx.filter((f) => f.life > 0);
  if (w.enemies.some((e) => e.hp <= 0)) w.enemies = w.enemies.filter((e) => e.hp > 0);
  w.rs = R.s;
}

function orb(w: World, e: Enemy, a: number, speed: number): void {
  w.shots.push({ k: "orb", x: e.x, y: e.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg: e.dmg * 0.8, life: 4, pierce: 0, r: 6, tgt: -1, back: false, hits: [] });
}

function bossAct(w: World, e: Enemy, dt: number, d: number, dx: number, dy: number): void {
  e.t -= dt;
  e.t2 -= dt;
  if (e.t <= 0) {
    if (e.k === "moth") {
      e.t = 5;
      for (let i = 0; i < 7; i++) spawn(w, "wisp", e.x + Math.cos(i) * 40, e.y + Math.sin(i) * 40);
    } else {
      e.t = e.k === "warden" ? 3.4 : 2.8;
      const n = e.k === "warden" ? 12 : 16;
      const off = R.next();
      for (let i = 0; i < n; i++) orb(w, e, ((i + off) / n) * Math.PI * 2, 110);
      if (e.k === "eclipse" && R.chance(0.5)) for (let i = 0; i < 8; i++) spawn(w, "shade", e.x + Math.cos(i) * 60, e.y + Math.sin(i) * 60);
    }
  }
  if (e.t2 <= 0 && d < 380) {
    e.t2 = e.k === "moth" ? 6.5 : 8;
    e.kx = (dx / d) * 330;
    e.ky = (dy / d) * 330;
  }
}

function stepShots(w: World, dt: number): void {
  for (const s of w.shots) {
    s.life -= dt;
    if (s.k === "fly") {
      let t = s.tgt >= 0 ? w.enemies.find((e) => e.id === s.tgt && e.hp > 0) : undefined;
      if (!t) {
        const n = nearest(w, s.x, s.y, 300);
        s.tgt = n ? n.id : -1;
        t = n ?? undefined;
      }
      if (t) {
        const sp = Math.hypot(s.vx, s.vy);
        const a = Math.atan2(s.vy, s.vx);
        const want = Math.atan2(t.y - s.y, t.x - s.x);
        let da = want - a;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        const na = a + Math.max(-6 * dt, Math.min(6 * dt, da));
        s.vx = Math.cos(na) * sp;
        s.vy = Math.sin(na) * sp;
      }
    }
    if (s.k === "kite") {
      if (!s.back && s.life < 0.75 * ST.dur) {
        s.back = true;
        s.hits = [];
      }
      if (s.back) {
        const dx = w.x - s.x;
        const dy = w.y - s.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.hypot(s.vx, s.vy);
        s.vx += ((dx / d) * sp - s.vx) * Math.min(1, dt * 5);
        s.vy += ((dy / d) * sp - s.vy) * Math.min(1, dt * 5);
        if (d < 14) s.life = 0;
      }
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.k === "orb") {
      if ((s.x - w.x) ** 2 + (s.y - w.y) ** 2 < (s.r + 9) ** 2) {
        hurt(w, s.dmg, null);
        s.life = 0;
      }
      continue;
    }
    if (s.life <= 0) continue;
    near(w, s.x, s.y, s.r, (e) => {
      if (s.life <= 0 || s.hits.includes(e.id)) return;
      s.hits.push(e.id);
      hit(w, e, s.dmg, s.k === "kite" ? 8 : 4, s.x - s.vx, s.y - s.vy);
      if (s.k === "fly") {
        s.life = 0;
        if (w.awake.includes("fireflies")) {
          w.rings.push({ k: "boom", x: s.x, y: s.y, r: 4, max: 34, spd: 200, dmg: 0, knock: 0, hits: [], life: 1 });
          near(w, s.x, s.y, 34, (o) => hit(w, o, s.dmg * 0.6, 6, s.x, s.y));
        }
      } else if (s.k === "arrow") {
        if (s.pierce-- <= 0) s.life = 0;
      }
    });
  }
  w.shots = w.shots.filter((s) => s.life > 0);
}

function stepRings(w: World, dt: number): void {
  for (const r of w.rings) {
    const before = r.r;
    r.r += r.spd * dt;
    if (r.k === "bell" && r.r > 0) {
      near(w, r.x, r.y, r.r, (e) => {
        if (r.hits.includes(e.id)) return;
        const d = Math.hypot(e.x - r.x, e.y - r.y);
        if (d + e.r < Math.max(0, before) - 4) return;
        r.hits.push(e.id);
        hit(w, e, r.dmg, r.knock, r.x, r.y);
      });
    }
    if (r.r >= r.max) r.life = 0;
  }
  w.rings = w.rings.filter((r) => r.life > 0);
  for (const s of w.strikes) {
    s.t -= dt;
    if (s.t <= 0) {
      near(w, s.x, s.y, s.r, (e) => hit(w, e, s.dmg, 12, s.x, s.y));
      w.rings.push({ k: "boom", x: s.x, y: s.y, r: 4, max: s.r, spd: s.r * 6, dmg: 0, knock: 0, hits: [], life: 1 });
      fx(w, s.x, s.y, 8, "#ffb36b", 120);
    }
  }
  w.strikes = w.strikes.filter((s) => s.t > 0);
}

function stepGround(w: World, dt: number): void {
  for (const p of w.patches) {
    p.life -= dt;
    p.tick -= dt;
    if (p.tick <= 0) {
      p.tick = 0.4;
      near(w, p.x, p.y, p.r, (e) => hit(w, e, p.dmg));
    }
  }
  w.patches = w.patches.filter((p) => p.life > 0);
}

function stepPickups(w: World, dt: number): void {
  const mag = 42 * ST.magnet;
  const mag2 = mag * mag;
  let got = 0;
  for (const g of w.gems) {
    const dx = w.x - g.x;
    const dy = w.y - g.y;
    const d2 = dx * dx + dy * dy;
    if (!g.pull && d2 < mag2) g.pull = true;
    if (g.pull) {
      const d = Math.sqrt(d2) || 1;
      const sp = 260 + Math.max(0, 400 - d);
      g.x += (dx / d) * sp * dt;
      g.y += (dy / d) * sp * dt;
      if (d < 12) {
        got += g.v;
        g.v = 0;
      }
    }
  }
  if (got) {
    w.gems = w.gems.filter((g) => g.v > 0);
    w.xp += got * ST.luck;
    w.gold += got;
    while (w.xp >= xpNeed(w.level)) {
      w.xp -= xpNeed(w.level);
      w.level++;
      w.pending++;
      w.ev.push({ t: "level" });
    }
  }
  for (const it of w.items) {
    const d2 = (it.x - w.x) ** 2 + (it.y - w.y) ** 2;
    if (d2 > 22 * 22) continue;
    if (it.k === "heart") {
      w.hp = Math.min(ST.maxHp, w.hp + 30);
      w.ev.push({ t: "heart" });
    } else if (it.k === "magnet") {
      for (const g of w.gems) g.pull = true;
      w.ev.push({ t: "event", text: "Every spark comes to you" });
    } else openChest(w, it.big);
    it.x = Number.NaN;
  }
  if (w.items.some((it) => Number.isNaN(it.x))) w.items = w.items.filter((it) => !Number.isNaN(it.x));
}

/** Light reach around the keeper, for drawing. The Eclipse dims it. */
export function lightRadius(w: World): number {
  const ecl = w.enemies.some((e) => e.k === "eclipse" && e.hp > 0);
  return 175 * statsOf(w).area * (ecl ? 0.62 : 1);
}

export function baseScore(w: World): number {
  return Math.floor(w.kills * 4 + w.level * 40 + Math.floor(w.t) * 4 + w.bosses * 1500 + w.gold + (w.dawn ? 8000 : 0));
}
