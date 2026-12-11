/**
 * Rune Bastion simulation: roads, enemies, towers, shots, spells and waves.
 * It has no page or canvas in it, so the tests can play whole stages headless.
 * Positions are world units (one cell is CELL wide); time is seconds.
 */
import { Rand } from "../core/rng";
import {
  CELL,
  COLS,
  ROWS,
  TOWERS,
  SPELLS,
  enemy,
  tower,
  hpMul,
  makeWave,
  roadCells,
  blockedCells,
  type DmgType,
  type EnemyKind,
  type TowerKind,
} from "./content";
import { makeRoad, rank, roadAt, towerStats, type Road, type Enemy, type Tower, type ShotKind, type Shot, type Zap, type Fire, type Ev, type Config, type TowerSave, type Snapshot, type Stats } from "./stats";

export { makeRoad, roadAt, towerStats, type Road, type Enemy, type Tower, type ShotKind, type Shot, type Zap, type Fire, type Ev, type Config, type TowerSave, type Snapshot, type Stats };

interface Spawn {
  at: number;
  kind: EnemyKind;
  road: number;
}

export class World {
  readonly cfg: Config;
  readonly roads: Road[];
  readonly road: Set<string>;
  readonly blocked: Set<string>;
  rng: Rand;
  enemies: Enemy[] = [];
  towers: Tower[] = [];
  shots: Shot[] = [];
  zaps: Zap[] = [];
  fires: Fire[] = [];
  meteors: { x: number; y: number; t: number }[] = [];
  ev: Ev[] = [];
  gold = 0;
  lives = 0;
  maxLives = 0;
  score = 0;
  wave = 0;
  /** Seconds until the next wave starts by itself; -1 before the first wave. */
  countdown = -1;
  /** Seconds the field has been clear of enemies, shells, meteors and burning ground. */
  settle = 0;
  /** Early-call bonus promised when Next Wave was pressed while shells landed; paid by the next call. */
  quote = 0;
  queue: Spawn[] = [];
  waveClock = 0;
  time = 0;
  cds = [0, 0, 0];
  kills = 0;
  leaks = 0;
  interest = 0;
  early = 0;
  bossKills = 0;
  built = new Set<string>();
  private nextId = 1;
  private p = { x: 0, y: 0 };

  constructor(cfg: Config) {
    this.cfg = cfg;
    this.roads = cfg.map.paths.map(makeRoad);
    this.road = roadCells(cfg.map);
    this.blocked = blockedCells(cfg.map, cfg.mapIdx);
    this.rng = new Rand(cfg.seed);
    const r = cfg.runes;
    this.maxLives = cfg.diff === 2 ? 5 : cfg.diff === 1 ? 10 : 20 + 3 * rank(r, "lives");
    if (cfg.mods.includes("glass")) this.maxLives = Math.min(this.maxLives, 5);
    this.lives = this.maxLives;
    // Each extra road needs its own towers, so forked maps start richer.
    this.gold = 250 + 15 * cfg.tier + 110 * (cfg.map.paths.length - 1) + 30 * rank(r, "gold") + (cfg.mods.includes("lean") ? 150 : 0);
  }

  // ---- Economy and building ----

  price(n: number): number {
    return Math.round(n * (1 - 0.04 * rank(this.cfg.runes, "mason")));
  }

  canBuild(kind: TowerKind): boolean {
    return !this.cfg.allowed.length || this.cfg.allowed.includes(kind);
  }

  free(c: number, r: number): boolean {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false;
    const k = `${c},${r}`;
    return !this.road.has(k) && !this.blocked.has(k) && !this.towerAt(c, r);
  }

  towerAt(c: number, r: number): Tower | null {
    for (const t of this.towers) if (t.c === c && t.r === r) return t;
    return null;
  }

  build(kind: TowerKind, c: number, r: number): Tower | null {
    const def = tower(kind);
    const cost = this.price(def.cost);
    if (!this.canBuild(kind) || !this.free(c, r) || this.gold < cost) return null;
    this.gold -= cost;
    const t: Tower = {
      id: this.nextId++,
      def,
      c,
      r,
      x: (c + 0.5) * CELL,
      y: (r + 0.5) * CELL,
      lvl: 1,
      branch: 0,
      target: "first",
      cd: 0.2,
      spent: cost,
      kills: 0,
      dmg: 0,
      off: 0,
      rampId: 0,
      rampT: 0,
      strikes: 0,
      recoil: 0,
      aim: -Math.PI / 2,
      beam: null,
    };
    this.towers.push(t);
    this.built.add(kind);
    return t;
  }

  /** Cost of the next upgrade; for level 3 pass the branch (1 or 2). Null when maxed. */
  upCost(t: Tower, branch: 1 | 2 = 1): number | null {
    if (t.lvl < 3) return this.price(t.def.up[t.lvl - 1]!);
    if (t.lvl === 3) return this.price(t.def.branches[branch - 1]!.cost[0]);
    if (t.lvl === 4) return this.price(t.def.branches[t.branch - 1]!.cost[1]);
    return null;
  }

  upgrade(t: Tower, branch: 1 | 2 = 1): boolean {
    const cost = this.upCost(t, branch);
    if (cost == null || this.gold < cost) return false;
    this.gold -= cost;
    t.spent += cost;
    if (t.lvl === 3) t.branch = branch;
    t.lvl++;
    t.beam = null;
    return true;
  }

  refund(t: Tower): number {
    const s = rank(this.cfg.runes, "salvage");
    return Math.floor(t.spent * (s >= 2 ? 0.9 : s === 1 ? 0.8 : 0.7));
  }

  sell(t: Tower): number {
    const n = this.refund(t);
    this.gold += n;
    this.towers.splice(this.towers.indexOf(t), 1);
    for (const s of this.shots) if (s.from === t) s.from = { ...t };
    return n;
  }

  stats(t: Tower): Stats {
    return towerStats(t.def.kind, t.lvl, t.branch, this.cfg.runes);
  }

  // ---- Waves ----

  get total(): number {
    return this.cfg.waves;
  }

  /** True between waves with nothing on the field: the moment a run is saved. */
  get calm(): boolean {
    return this.queue.length === 0 && !this.busy && this.wave < this.total;
  }

  /**
   * Anything still acting on the field. Shells, meteors and burning ground are
   * not saved, so a break (and its checkpoint) waits for them to finish.
   */
  get busy(): boolean {
    return this.enemies.length > 0 || this.meteors.length > 0 || this.shots.length > 0 || this.fires.length > 0;
  }

  get won(): boolean {
    return this.lives > 0 && this.wave >= this.total && this.queue.length === 0 && this.enemies.length === 0;
  }

  /** Gold for calling the next wave now instead of waiting. */
  earlyBonus(): number {
    if (this.wave === 0 || this.queue.length) return 0;
    return Math.max(this.quote, this.countdown > 0 ? Math.round(this.countdown * (2 + this.wave * 0.2)) : 0);
  }

  canCall(): boolean {
    return this.wave < this.total && this.queue.length === 0 && this.lives > 0;
  }

  /** Holds the bonus shown right now for a call that must wait for the field to clear. */
  promise(): void {
    this.quote = this.earlyBonus();
  }

  callWave(): void {
    if (!this.canCall()) return;
    const bonus = this.earlyBonus();
    this.quote = 0;
    if (bonus > 0) {
      this.gold += bonus;
      this.score += bonus * 2;
      this.early++;
    }
    // Wave pay plus interest on banked gold, paid as the next wave starts.
    if (this.wave > 0) {
      const cap = 50 + 25 * rank(this.cfg.runes, "bank");
      const n = Math.min(cap, Math.floor(this.gold * 0.05));
      const pay = Math.round((20 + 4 * this.wave) * (this.cfg.mods.includes("lean") ? 0.7 : 1));
      this.gold += n + pay;
      this.interest += n;
      this.ev.push({ k: "interest", x: 0, y: 0, n: n + pay, kind: "pay" });
    }
    this.wave++;
    this.waveClock = 0;
    this.countdown = -1;
    const cfg = this.cfg;
    const final = this.wave === cfg.waves;
    const rng = new Rand((cfg.seed ^ (this.wave * 7919)) >>> 0);
    const tier = cfg.endless ? Math.min(11, cfg.tier + Math.floor(this.wave / 10)) : cfg.tier;
    const groups = makeWave({ tier, pool: cfg.endless ? 11 : cfg.pool, wave: this.wave, paths: this.roads.length, final, boss: cfg.map.boss, mods: cfg.mods }, rng);
    if (cfg.endless && this.wave % 10 === 0) {
      const bosses: EnemyKind[] = ["golem", "wyrm", "lich"];
      groups.push({ kind: bosses[(this.wave / 10 - 1) % 3]!, count: 1, gap: 1, delay: 4, path: 0 });
    }
    let alt = 0;
    for (const g of groups) {
      for (let i = 0; i < g.count; i++) {
        const road = g.path >= 0 ? Math.min(g.path, this.roads.length - 1) : alt++ % this.roads.length;
        this.queue.push({ at: g.delay + i * g.gap, kind: g.kind, road });
      }
    }
    this.queue.sort((a, b) => a.at - b.at);
    this.ev.push({ k: "wave", x: 0, y: 0, n: this.wave });
  }

  private spawn(kind: EnemyKind, road: number, d = 0): Enemy {
    const def = enemy(kind);
    const cfg = this.cfg;
    let m = hpMul(cfg.endless ? Math.min(11, cfg.tier + Math.floor(this.wave / 10)) : cfg.tier, Math.max(1, this.wave), cfg.endless);
    if (cfg.diff === 1) m *= 1.4;
    if (cfg.diff === 2) m *= 1.9;
    if (cfg.mods.includes("horde")) m *= 0.8;
    // Bosses grow slower than the crowd, or a late boss would be a wall.
    if (def.boss) m = Math.sqrt(m) * (cfg.endless ? Math.max(1, this.wave / 20) : 1);
    let armor = def.armor + (cfg.diff === 2 ? 0.15 : 0) + (cfg.mods.includes("armored") ? 0.2 : 0);
    if (def.armor === 0 && armor > 0) armor *= 0.5;
    const e: Enemy = {
      id: this.nextId++,
      def,
      hp: def.hp * m,
      max: def.hp * m,
      x: 0,
      y: 0,
      d,
      road,
      speed: def.speed * CELL * (cfg.mods.includes("swift") ? 1.2 : 1),
      armor: Math.min(0.8, armor),
      mr: def.mr,
      bounty: Math.max(1, Math.round(def.bounty * (1 + 0.04 * this.wave) * (cfg.mods.includes("lean") ? 0.7 : 1))),
      hpm: m,
      slowT: 0,
      slowK: 0,
      freezeT: 0,
      stunT: 0,
      poisonT: 0,
      stacks: 0,
      poisonDps: 0,
      corrode: false,
      plague: false,
      burnT: 0,
      burnDps: 0,
      clock: this.rng.next() * 3,
      faded: false,
      ward: false,
      abilityT: 3,
      dashT: 0,
      flash: 0,
      face: 1,
      alive: true,
      poisoner: null,
    };
    roadAt(this.roads[road]!, d, e);
    this.enemies.push(e);
    if (def.boss) this.ev.push({ k: "boss", x: e.x, y: e.y, kind });
    return e;
  }

  // ---- Spells ----

  spellCd(i: number): number {
    const s = SPELLS[i]!;
    return s.id === "meteor" ? s.cd * (1 - 0.1 * rank(this.cfg.runes, "meteor")) : s.cd;
  }

  spellReady(i: number): boolean {
    if (SPELLS[i]!.id === "rush" && this.cfg.diff === 2) return false;
    return this.cds[i]! <= 0 && this.wave > 0;
  }

  cast(i: number, x = 0, y = 0): boolean {
    if (!this.spellReady(i)) return false;
    const s = SPELLS[i]!;
    this.cds[i] = this.spellCd(i);
    if (s.id === "meteor") this.meteors.push({ x, y, t: 0.6 });
    if (s.id === "nova") {
      const dur = 2.5 + 0.5 * rank(this.cfg.runes, "nova");
      for (const e of this.enemies) e.freezeT = Math.max(e.freezeT, e.def.boss ? dur * 0.5 : dur);
      this.ev.push({ k: "freeze", x: 0, y: 0, n: -1 });
    }
    if (s.id === "rush") {
      const n = Math.round((40 + this.wave * 6) * (1 + 0.4 * rank(this.cfg.runes, "rush")));
      this.gold += n;
      this.ev.push({ k: "interest", x: 0, y: 0, n, kind: "rush" });
    }
    return true;
  }

  // ---- Damage ----

  /** Fraction of damage that gets through. */
  private through(e: Enemy, type: DmgType | "true", pen = 0): number {
    let mult = 1;
    if (e.freezeT > 0) mult += 0.5;
    if (e.corrode) mult += 0.04 * e.stacks;
    if (type === "true") return mult;
    if (type === "phys") {
      const a = Math.max(0, e.armor - (e.corrode ? 0.08 * e.stacks : 0)) * (1 - pen);
      return (1 - a) * mult;
    }
    const mr = Math.min(0.8, e.mr + (e.ward ? 0.4 : 0));
    return (1 - mr) * mult;
  }

  hurt(e: Enemy, amount: number, type: DmgType | "true", from: Tower | null, pen = 0): number {
    if (!e.alive) return 0;
    const n = amount * this.through(e, type, pen);
    e.hp -= n;
    e.flash = 0.08;
    if (from) from.dmg += n;
    if (e.hp <= 0) this.kill(e, from);
    return n;
  }

  private kill(e: Enemy, from: Tower | null): void {
    e.alive = false;
    this.kills++;
    this.gold += e.bounty;
    const mul = [1, 1.5, 2.2][this.cfg.diff]! * (this.cfg.mods.includes("glass") ? 1.5 : 1);
    this.score += Math.round(e.def.pts * 10 * e.hpm * mul);
    if (from) from.kills++;
    if (e.def.boss) this.bossKills++;
    this.ev.push({ k: "kill", x: e.x, y: e.y, kind: e.def.kind, n: e.bounty });
    if (e.def.kind === "splitter") {
      for (let i = 0; i < 3; i++) {
        const s = this.spawn("imp", e.road, Math.max(0, e.d - (i - 1) * 10));
        s.hp = s.max = s.max * 0.9;
      }
    }
    if (e.plague && e.stacks > 0) {
      const r2 = (1.3 * CELL) ** 2;
      for (const o of this.enemies) {
        if (!o.alive || o === e || o.def.flying) continue;
        if ((o.x - e.x) ** 2 + (o.y - e.y) ** 2 > r2) continue;
        o.stacks = Math.min(5, Math.max(o.stacks, e.stacks));
        o.poisonDps = Math.max(o.poisonDps, e.poisonDps);
        o.poisonT = 4;
        o.plague = true;
        o.poisoner = e.poisoner;
      }
      this.ev.push({ k: "boom", x: e.x, y: e.y, r: 1.3 * CELL, kind: "plague" });
    }
  }

  // ---- Step ----

  step(dt: number): void {
    this.time += dt;
    for (let i = 0; i < 3; i++) this.cds[i] = Math.max(0, this.cds[i]! - dt);
    this.settle = this.busy ? 0 : Math.min(60, this.settle + dt);
    if (this.wave > 0) {
      this.waveClock += dt;
      while (this.queue.length && this.queue[0]!.at <= this.waveClock) {
        const s = this.queue.shift()!;
        this.spawn(s.kind, s.road);
      }
      if (!this.queue.length && this.wave < this.total) {
        if (this.countdown < 0) this.countdown = 14;
        this.countdown = Math.max(0, this.countdown - dt);
        // The next wave waits for a clear field plus one second, so every wave ends in
        // a break the game can save. The timer itself keeps running, so the early-call
        // bonus is not inflated by the wait.
        if (this.countdown <= 0 && this.settle >= 1 && !this.busy) this.callWave();
      }
    }
    this.auras();
    this.moveEnemies(dt);
    for (const t of this.towers) this.fire(t, dt);
    this.moveShots(dt);
    this.burn(dt);
    this.stepMeteors(dt);
    for (let i = this.zaps.length - 1; i >= 0; i--) {
      const z = this.zaps[i]!;
      z.life -= dt;
      if (z.life <= 0) this.zaps.splice(i, 1);
    }
    let j = 0;
    for (const e of this.enemies) if (e.alive) this.enemies[j++] = e;
    this.enemies.length = j;
  }

  private auras(): void {
    for (const e of this.enemies) e.ward = false;
    for (const s of this.enemies) {
      if (s.def.kind !== "shield" || !s.alive) continue;
      const r2 = (1.3 * CELL) ** 2;
      for (const e of this.enemies) if (e !== s && (e.x - s.x) ** 2 + (e.y - s.y) ** 2 <= r2) e.ward = true;
    }
  }

  private moveEnemies(dt: number): void {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.clock += dt;
      e.flash = Math.max(0, e.flash - dt);
      if (e.def.kind === "ghost") e.faded = e.clock % 3.5 > 2.3;
      if (e.poisonT > 0) {
        e.poisonT -= dt;
        this.hurt(e, e.poisonDps * e.stacks * dt, "magic", e.poisoner);
        if (e.poisonT <= 0) {
          e.stacks = 0;
          e.poisonDps = 0;
          e.corrode = false;
          e.plague = false;
          e.poisoner = null;
        }
        if (!e.alive) continue;
      }
      this.ability(e, dt);
      e.slowT -= dt;
      e.freezeT -= dt;
      e.stunT -= dt;
      if (e.freezeT > 0 || e.stunT > 0) continue;
      let sp = e.speed * (e.slowT > 0 ? 1 - e.slowK : 1);
      if (e.dashT > 0) {
        e.dashT -= dt;
        sp *= 3;
      }
      const rd = this.roads[e.road]!;
      const ox = e.x;
      e.d += sp * dt;
      const end = rd.len;
      if (e.d >= end) {
        e.alive = false;
        this.lives = Math.max(0, this.lives - e.def.lives);
        this.leaks += e.def.lives;
        this.ev.push({ k: "leak", x: e.x, y: e.y, n: e.def.lives, kind: e.def.kind });
        continue;
      }
      roadAt(rd, e.d, e);
      if (Math.abs(e.x - ox) > 0.01) e.face = e.x > ox ? 1 : -1;
    }
  }

  private ability(e: Enemy, dt: number): void {
    const k = e.def.kind;
    if (k !== "shaman" && k !== "golem" && k !== "wyrm" && k !== "lich") return;
    e.abilityT -= dt;
    if (e.abilityT > 0 || e.freezeT > 0 || e.stunT > 0) return;
    if (k === "shaman") {
      e.abilityT = 2;
      const r2 = (1.5 * CELL) ** 2;
      let any = false;
      for (const o of this.enemies) {
        if (!o.alive || o.hp >= o.max || (o.x - e.x) ** 2 + (o.y - e.y) ** 2 > r2) continue;
        o.hp = Math.min(o.max, o.hp + o.max * (o.def.boss ? 0.02 : 0.06));
        any = true;
      }
      if (any) this.ev.push({ k: "heal", x: e.x, y: e.y, r: 1.5 * CELL });
    } else if (k === "golem") {
      e.abilityT = 6;
      const r2 = (1.6 * CELL) ** 2;
      for (const t of this.towers) if ((t.x - e.x) ** 2 + (t.y - e.y) ** 2 <= r2) t.off = 2;
      this.ev.push({ k: "stomp", x: e.x, y: e.y, r: 1.6 * CELL });
    } else if (k === "wyrm") {
      e.abilityT = 5;
      e.dashT = 1;
    } else if (k === "lich") {
      e.abilityT = 7;
      for (let i = 0; i < 2; i++) {
        const g = this.spawn("ghost", e.road, Math.max(0, e.d - 14 - i * 16));
        g.hp = g.max = g.max * 1.4;
      }
      this.ev.push({ k: "summon", x: e.x, y: e.y });
    }
  }

  private pick(t: Tower, range: number, skip: Enemy | null = null): Enemy | null {
    const r2 = (range * CELL) ** 2;
    let best: Enemy | null = null;
    let score = -Infinity;
    for (const e of this.enemies) {
      if (!e.alive || e.faded || e === skip) continue;
      if (e.def.flying && !t.def.air) continue;
      const d2 = (e.x - t.x) ** 2 + (e.y - t.y) ** 2;
      if (d2 > r2) continue;
      const rd = this.roads[e.road]!;
      const left = (rd.len) - e.d;
      const s = t.target === "first" ? -left : t.target === "last" ? left : t.target === "strong" ? e.hp : -d2;
      if (s > score) {
        score = s;
        best = e;
      }
    }
    return best;
  }

  private inRange(x: number, y: number, range: number, air: boolean, fn: (e: Enemy) => void): void {
    const r2 = (range * CELL) ** 2;
    for (const e of this.enemies) {
      if (!e.alive || (e.def.flying && !air)) continue;
      if ((e.x - x) ** 2 + (e.y - y) ** 2 <= r2) fn(e);
    }
  }

  private fire(t: Tower, dt: number): void {
    t.recoil = Math.max(0, t.recoil - dt * 4);
    if (t.off > 0) {
      t.off -= dt;
      t.beam = null;
      return;
    }
    const s = this.stats(t);
    const kind = t.def.kind;
    if (s.beam) {
      const e = t.beam && t.beam.alive && !t.beam.faded && (t.beam.x - t.x) ** 2 + (t.beam.y - t.y) ** 2 <= (s.range * CELL) ** 2 ? t.beam : this.pick(t, s.range);
      if (!e) {
        t.beam = null;
        t.rampT = 0;
        return;
      }
      if (e.id !== t.rampId) {
        t.rampId = e.id;
        t.rampT = 0;
      }
      t.beam = e;
      t.rampT += dt;
      t.aim = Math.atan2(e.y - t.y, e.x - t.x);
      this.hurt(e, s.dmg * (1 + 3 * Math.min(1, t.rampT / 2.5)) * dt, "magic", t);
      return;
    }
    t.cd -= dt;
    if (t.cd > 0) return;
    if (s.pulse) {
      let any = false;
      this.inRange(t.x, t.y, s.range, true, (e) => {
        if (e.faded) return;
        any = true;
        this.chill(e, s);
        this.hurt(e, s.dmg, "magic", t);
      });
      if (any) {
        t.cd = 1 / s.rate;
        t.recoil = 1;
        this.ev.push({ k: "boom", x: t.x, y: t.y, r: s.range * CELL, kind: "frost" });
      }
      return;
    }
    const e = this.pick(t, s.range);
    if (!e) return;
    t.cd = 1 / s.rate;
    t.recoil = 1;
    t.aim = Math.atan2(e.y - t.y, e.x - t.x);
    if (kind === "storm") {
      this.chain(t, e, s);
      return;
    }
    const n = kind === "archer" ? s.arrows : 1;
    let first: Enemy | null = e;
    for (let i = 0; i < n; i++) {
      const tg: Enemy = i === 0 ? e : (this.pick(t, s.range, first) ?? e);
      if (i === 1) first = tg;
      this.launch(t, tg, s);
    }
  }

  private chill(e: Enemy, s: Stats): void {
    const k = e.def.boss ? s.slow * 0.5 : s.slow;
    if (k >= e.slowK || e.slowT <= 0) e.slowK = k;
    e.slowT = Math.max(e.slowT, s.slowT || 1.5);
    if (s.freeze && !e.def.boss && this.rng.next() < s.freeze) {
      e.freezeT = Math.max(e.freezeT, 1);
      this.ev.push({ k: "freeze", x: e.x, y: e.y });
    }
  }

  private chain(t: Tower, e: Enemy, s: Stats): void {
    t.strikes++;
    const big = t.branch === 2 && t.strikes % 3 === 0;
    const pts = [t.x, t.y - CELL * 0.55];
    const hit = new Set<number>();
    let cur: Enemy | null = e;
    let dmg = s.dmg * (big ? 3 : 1);
    for (let i = 0; i < s.chains && cur; i++) {
      hit.add(cur.id);
      pts.push(cur.x, cur.y);
      this.hurt(cur, dmg, "magic", t);
      if (big && i === 0) {
        cur.stunT = Math.max(cur.stunT, cur.def.boss ? 0.3 : s.stun);
        this.ev.push({ k: "crit", x: cur.x, y: cur.y, n: Math.round(dmg), kind: "storm" });
      }
      dmg *= 0.82;
      const from: Enemy = cur;
      let next: Enemy | null = null;
      let bd = (1.6 * CELL) ** 2;
      for (const o of this.enemies) {
        if (!o.alive || o.faded || hit.has(o.id)) continue;
        const d2 = (o.x - from.x) ** 2 + (o.y - from.y) ** 2;
        if (d2 < bd) {
          bd = d2;
          next = o;
        }
      }
      cur = next;
    }
    this.zaps.push({ pts, life: big ? 0.3 : 0.16, max: big ? 0.3 : 0.16, color: big ? "#fff6b0" : "#ffe066", width: big ? 4 : 2.2 });
  }

  private launch(t: Tower, e: Enemy, s: Stats): void {
    const kind = t.def.kind;
    const crit = s.crit > 0 && this.rng.next() < s.crit;
    const sk: ShotKind = kind === "archer" ? (t.branch === 2 ? "bolt" : "arrow") : kind === "cannon" ? "ball" : kind === "frost" ? "shard" : kind === "arcane" ? "orb" : "glob";
    const sx = t.x;
    const sy = t.y - CELL * 0.5;
    const speed = sk === "ball" ? 260 : sk === "bolt" ? 520 : sk === "arrow" ? 460 : 330;
    let tx = e.x;
    let ty = e.y;
    if (sk === "ball" || sk === "bolt") {
      // Lead the target: aim where it will be when the shell lands.
      const tt = Math.hypot(e.x - sx, e.y - sy) / speed;
      const rd = this.roads[e.road]!;
      const future = { x: 0, y: 0 };
      const slow = e.freezeT > 0 || e.stunT > 0 ? 0 : e.slowT > 0 ? 1 - e.slowK : 1;
      roadAt(rd, e.d + e.speed * slow * tt, future);
      tx = future.x;
      ty = future.y;
    }
    const dist = Math.hypot(tx - sx, ty - sy);
    const shot: Shot = {
      kind: sk,
      x: sx,
      y: sy,
      sx,
      sy,
      tx,
      ty,
      t: 0,
      dur: Math.max(0.12, dist / speed),
      target: sk === "ball" || sk === "bolt" ? null : e,
      dmg: s.dmg * (crit ? 2.5 : 1),
      type: t.def.type,
      from: t,
      splash: s.splash,
      crit,
      hit: sk === "bolt" ? new Set<number>() : null,
      vx: 0,
      vy: 0,
    };
    if (sk === "bolt") {
      // A ballista bolt flies on past the target to its full range, through everything in line.
      const len = s.range * CELL * 1.1;
      const a = Math.atan2(ty - sy, tx - sx);
      shot.tx = sx + Math.cos(a) * len;
      shot.ty = sy + Math.sin(a) * len;
      shot.dur = len / speed;
      shot.vx = Math.cos(a);
      shot.vy = Math.sin(a);
    }
    this.shots.push(shot);
  }

  private moveShots(dt: number): void {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]!;
      s.t += dt;
      if (s.target) {
        // Homing: follow the target; if it dies, fly on to where it was.
        if (s.target.alive && !s.target.faded) {
          s.tx = s.target.x;
          s.ty = s.target.y;
        } else s.target = null;
        const dx = s.tx - s.x;
        const dy = s.ty - s.y;
        const d = Math.hypot(dx, dy);
        const step = (Math.hypot(s.tx - s.sx, s.ty - s.sy) / s.dur) * dt + 90 * dt;
        s.vx = dx / (d || 1);
        s.vy = dy / (d || 1);
        if (d <= step) {
          this.shots.splice(i, 1);
          this.impact(s);
          continue;
        }
        s.x += s.vx * step;
        s.y += s.vy * step;
        if (s.t > 3) this.shots.splice(i, 1);
        continue;
      }
      const k = Math.min(1, s.t / s.dur);
      s.x = s.sx + (s.tx - s.sx) * k;
      s.y = s.sy + (s.ty - s.sy) * k;
      if (s.kind === "bolt") {
        const r2 = (CELL * 0.45) ** 2;
        for (const e of this.enemies) {
          if (!e.alive || e.faded || s.hit!.has(e.id) || (e.x - s.x) ** 2 + (e.y - s.y) ** 2 > r2) continue;
          s.hit!.add(e.id);
          const n = this.hurt(e, s.dmg, "phys", s.from, 0.5);
          this.ev.push({ k: "hit", x: e.x, y: e.y, n, kind: "bolt" });
        }
      }
      if (k >= 1) {
        this.shots.splice(i, 1);
        if (s.kind !== "bolt") this.impact(s);
      }
    }
  }

  private impact(s: Shot): void {
    const t = s.from;
    const st = towerStats(t.def.kind, t.lvl, t.branch, this.cfg.runes);
    if (s.kind === "ball" || s.kind === "cluster") {
      const r = s.splash * CELL;
      this.inRange(s.tx, s.ty, s.splash, false, (e) => {
        this.hurt(e, s.dmg, "phys", t);
        if (st.stun && e.alive) e.stunT = Math.max(e.stunT, e.def.boss ? 0.1 : st.stun);
      });
      this.ev.push({ k: "boom", x: s.tx, y: s.ty, r, kind: s.kind });
      if (s.kind === "ball" && t.branch === 2) {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + this.rng.next();
          const d = CELL * (0.7 + this.rng.next() * 0.5);
          const tx = s.tx + Math.cos(a) * d;
          const ty = s.ty + Math.sin(a) * d;
          this.shots.push({ ...s, kind: "cluster", sx: s.tx, sy: s.ty, x: s.tx, y: s.ty, tx, ty, t: 0, dur: 0.3, dmg: s.dmg * 0.4, splash: 0.7, hit: null });
        }
        this.fires.push({ x: s.tx, y: s.ty, r: CELL * 0.9, t: 2, dps: st.fire, from: t });
      }
      return;
    }
    const e = s.target;
    if (!e || !e.alive) return;
    if (s.kind === "glob") {
      const add = t.lvl >= 3 ? 2 : 1;
      e.stacks = Math.min(5, e.stacks + add);
      e.poisonDps = Math.max(e.poisonDps, s.dmg);
      e.poisonT = 4;
      e.poisoner = t;
      if (t.branch === 1) e.plague = true;
      if (t.branch === 2) e.corrode = true;
      this.hurt(e, s.dmg * 0.5, "magic", t);
      return;
    }
    const n = this.hurt(e, s.dmg, s.type, t, st.pen);
    if (s.kind === "shard") this.chill(e, st);
    if (s.crit) this.ev.push({ k: "crit", x: e.x, y: e.y, n: Math.round(n) });
    else this.ev.push({ k: "hit", x: e.x, y: e.y, n, kind: s.kind });
    if (st.banish && e.alive && !e.def.boss && this.rng.next() < st.banish) {
      e.d = Math.max(0, e.d - 2 * CELL);
      roadAt(this.roads[e.road]!, e.d, e);
      this.ev.push({ k: "banish", x: e.x, y: e.y });
    }
  }

  private burn(dt: number): void {
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i]!;
      f.t -= dt;
      if (f.t <= 0) {
        this.fires.splice(i, 1);
        continue;
      }
      this.inRange(f.x, f.y, f.r / CELL, false, (e) => this.hurt(e, f.dps * dt, "magic", f.from));
    }
  }

  private stepMeteors(dt: number): void {
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i]!;
      m.t -= dt;
      if (m.t > 0) continue;
      this.meteors.splice(i, 1);
      const dmg = (160 + 45 * this.cfg.tier) * (1 + 0.25 * rank(this.cfg.runes, "meteor")) * (this.cfg.endless ? 1 + this.wave * 0.06 : 1);
      this.inRange(m.x, m.y, 1.4, true, (e) => this.hurt(e, e.def.boss ? dmg * 0.6 : dmg, "true", null));
      this.ev.push({ k: "meteor", x: m.x, y: m.y, r: 1.4 * CELL });
    }
  }

  // ---- Saves ----

  snapshot(): Snapshot {
    return {
      wave: this.wave,
      gold: this.gold,
      lives: this.lives,
      score: this.score,
      towers: this.towers.map((t) => ({ c: t.c, r: t.r, kind: t.def.kind, lvl: t.lvl, branch: t.branch, target: t.target, spent: t.spent, kills: t.kills, dmg: Math.round(t.dmg), cd: t.cd, off: t.off, strikes: t.strikes })),
      cds: [...this.cds],
      kills: this.kills,
      leaks: this.leaks,
      interest: this.interest,
      early: this.early,
      built: [...this.built],
      bossKills: this.bossKills,
      time: Math.round(this.time),
      countdown: this.countdown,
      settle: this.settle,
      quote: this.quote,
      rng: this.rng.s,
    };
  }

  restore(s: Snapshot): void {
    this.wave = Math.max(0, s.wave | 0);
    this.gold = Math.max(0, s.gold | 0);
    this.lives = Math.max(1, Math.min(this.maxLives, s.lives | 0));
    this.score = Math.max(0, s.score | 0);
    this.kills = s.kills | 0;
    this.leaks = s.leaks | 0;
    this.interest = s.interest | 0;
    this.early = s.early | 0;
    this.bossKills = s.bossKills | 0;
    this.time = s.time || 0;
    this.built = new Set(s.built ?? []);
    this.cds = [0, 1, 2].map((i) => Math.max(0, Math.min(this.spellCd(i), Number(s.cds?.[i]) || 0)));
    this.towers = [];
    for (const ts of s.towers ?? []) {
      if (!this.free(ts.c, ts.r)) continue;
      const def = TOWERS.find((d) => d.kind === ts.kind);
      if (!def) continue;
      const lvl = Math.max(1, Math.min(5, ts.lvl | 0));
      const branch = lvl >= 4 && (ts.branch === 1 || ts.branch === 2) ? ts.branch : 0;
      this.towers.push({
        id: this.nextId++,
        def,
        c: ts.c,
        r: ts.r,
        x: (ts.c + 0.5) * CELL,
        y: (ts.r + 0.5) * CELL,
        lvl: lvl >= 4 && !branch ? 3 : lvl,
        branch,
        target: ts.target ?? "first",
        cd: num(ts.cd, -1e6, 10),
        spent: ts.spent | 0,
        kills: ts.kills | 0,
        dmg: ts.dmg || 0,
        off: num(ts.off, 0, 30),
        rampId: 0,
        rampT: 0,
        strikes: num(ts.strikes, 0, 1e6) | 0,
        recoil: 0,
        aim: -Math.PI / 2,
        beam: null,
      });
    }
    const cd = Number(s.countdown);
    this.countdown = this.wave > 0 ? (Number.isFinite(cd) && cd >= 0 ? Math.min(14, cd) : 14) : -1;
    this.settle = num(s.settle, 0, 60);
    this.quote = num(s.quote, 0, 1e5) | 0;
    if (Number.isFinite(s.rng)) this.rng.s = (s.rng as number) >>> 0;
  }
}

/** A saved number clamped to [lo, hi]; missing or broken values from older saves read as 0. */
function num(v: unknown, lo: number, hi: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : 0;
}
