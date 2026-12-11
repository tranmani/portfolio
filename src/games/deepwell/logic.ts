import { Rand, hashString } from "../core/rng";
import { planAll } from "./ai";
import {
  BOSS_BY_ACT,
  FINAL_FLOOR,
  HEROES,
  ITEMS,
  MONS,
  PERKS,
  RELICS,
  type HeroId,
  type ItemId,
  type MonKind,
  type Perk,
  type Relic,
} from "./content";
import {
  DIRS,
  DIRS8,
  FLOOR,
  GH,
  GW,
  SPIKES,
  STAIRS,
  WALL,
  abyssTier,
  actIndex,
  bfs,
  idx,
  inside,
  isBossFloor,
  monAt,
  perk,
  relic,
  type Ev,
  type Mon,
  type Pt,
  type Run,
  type Ware,
} from "./state";

/**
 * Deepwell's rules: building floors, the player's turn and the monsters'
 * answer, damage, items, abilities, perks, relics and shops.
 *
 * Turn order: the player acts, then every monster carries out the move it
 * showed, then every monster picks and shows its next one. A shown blow only
 * lands if the player is still standing on one of its tiles.
 */

export const hero = (r: Run) => HEROES.find((h) => h.id === r.hero)!;
const lore = (r: Run) => r.hero === "mystic";

function addScore(r: Run, n: number): void {
  r.score += Math.round(n * (1 + 0.2 * r.pressure));
}

export function abilityCd(r: Run): number {
  return Math.max(2, hero(r).cd - perk(r, "focus") - (relic(r, "hourglass") ? 2 : 0));
}

export function attack(r: Run): number {
  return r.p.atk + (perk(r, "berserk") && r.p.hp * 2 <= r.p.max ? 2 : 0);
}

// ---- Building floors ----

function makeMon(r: Run, kind: MonKind, x: number, y: number, elite = false): Mon {
  const info = MONS[kind];
  let hp: number;
  if (info.boss) {
    hp = info.hp;
    if (r.pressure >= 5) hp = Math.round(hp * 1.5);
    if (r.depth > FINAL_FLOOR) hp = Math.round(hp * (1 + (r.depth - FINAL_FLOOR) / 20));
  } else {
    hp = info.hp + Math.min(5, actIndex(r.depth)) + abyssTier(r.depth) + (r.pressure >= 1 ? 1 : 0);
    if (kind === "slimelet") hp = 1 + Math.floor(actIndex(r.depth) / 2);
    if (elite) hp = Math.ceil(hp * 1.5) + 1;
  }
  if (!r.seen.includes(kind)) r.seen.push(kind);
  return { id: r.nextId++, kind, x, y, hp, max: hp, intent: { t: "idle" }, cd: 0, elite, t: 0, flag: false };
}

function pickKind(r: Run, rng: Rand): MonKind {
  const act = actIndex(r.depth) + 1;
  const pool = (Object.keys(MONS) as MonKind[]).filter((k) => MONS[k].act > 0 && MONS[k].act <= act);
  // Fresh monsters of the current act turn up more often, so each act feels new.
  return rng.weighted(pool.map((k): [MonKind, number] => [k, MONS[k].weight * (MONS[k].act === Math.min(act, 5) ? 1.6 : 1)]));
}

function eliteChance(r: Run): number {
  const a = actIndex(r.depth);
  const tier = abyssTier(r.depth);
  if (tier > 0) return Math.min(0.6, 0.3 + 0.04 * tier) * (r.pressure >= 4 ? 1.3 : 1);
  return a === 0 ? 0 : 0.06 * a * (r.pressure >= 4 ? 2 : 1);
}

const PILLARS: Pt[][] = [
  [],
  [
    [1, 2],
    [5, 2],
    [1, 6],
    [5, 6],
  ],
  [
    [2, 3],
    [4, 3],
    [2, 5],
    [4, 5],
  ],
  [
    [0, 4],
    [6, 4],
    [3, 5],
  ],
];

function buildBossFloor(r: Run, rng: Rand): void {
  const kind = BOSS_BY_ACT[(r.depth / 5 - 1) % 5]!;
  r.tiles = new Array<number>(GW * GH).fill(FLOOR);
  const layout = kind === "heart" ? [] : rng.pick(PILLARS);
  for (const [x, y] of layout) r.tiles[idx(x, y)] = WALL;
  r.p.x = 3;
  r.p.y = GH - 1;
  const at: Pt = kind === "heart" ? [3, 4] : kind === "sporemother" ? [3, 2] : [3, 1];
  r.tiles[idx(at[0], at[1])] = FLOOR;
  r.mons.push(makeMon(r, kind, at[0], at[1]));
  if (kind === "ratking") {
    r.mons.push({ ...makeMon(r, "rat", 1, 1), bare: true }, { ...makeMon(r, "rat", 5, 1), bare: true });
  }
}

function buildCaveFloor(r: Run, rng: Rand): void {
  let tiles: number[] = [];
  let start: Pt = [3, GH - 1];
  let dist: number[] = [];
  for (let tries = 0; tries < 40; tries++) {
    tiles = new Array<number>(GW * GH).fill(FLOOR);
    const density = Math.min(0.26, 0.13 + r.depth * 0.005);
    for (let i = 0; i < tiles.length; i++) if (rng.chance(density)) tiles[i] = WALL;
    start = [rng.int(1, GW - 2), GH - 1];
    tiles[idx(start[0], start[1])] = FLOOR;
    dist = bfs(tiles, start[0], start[1]);
    let reach = 0;
    let far = 0;
    for (let i = 0; i < tiles.length; i++) {
      if (dist[i]! >= 0) reach++;
      far = Math.max(far, dist[i]!);
    }
    if (reach >= GW * GH * 0.62 && far >= 9) break;
  }
  for (let i = 0; i < tiles.length; i++) if (dist[i]! < 0) tiles[i] = WALL;
  let far = 0;
  for (let i = 0; i < tiles.length; i++) if (dist[i]! > dist[far]!) far = i;
  tiles[far] = STAIRS;
  r.tiles = tiles;
  r.p.x = start[0];
  r.p.y = start[1];

  const free = (minDist: number): Pt | null => {
    for (let k = 0; k < 80; k++) {
      const x = rng.int(0, GW - 1);
      const y = rng.int(0, GH - 1);
      const i = idx(x, y);
      if (tiles[i] !== FLOOR || dist[i]! < minDist) continue;
      if (monAt(r, x, y) || r.loot.some((l) => l.x === x && l.y === y)) continue;
      return [x, y];
    }
    return null;
  };

  if (r.depth >= 2) {
    const spikes = rng.int(1, Math.min(5, 1 + Math.floor(r.depth / 3)));
    for (let i = 0; i < spikes; i++) {
      const pt = free(2);
      if (pt) tiles[idx(pt[0], pt[1])] = SPIKES;
    }
  }
  const count = Math.min(12, 4 + Math.floor(r.depth * 0.3)) + Math.min(4, abyssTier(r.depth)) + (r.pressure >= 3 ? 1 : 0);
  for (let i = 0; i < count; i++) {
    const pt = free(3);
    if (pt) r.mons.push(makeMon(r, pickKind(r, rng), pt[0], pt[1], rng.chance(eliteChance(r))));
  }
  const coins = rng.int(1, 3);
  for (let i = 0; i < coins; i++) {
    const pt = free(1);
    if (pt) r.loot.push({ x: pt[0], y: pt[1], kind: "coin", n: rng.int(2, 4 + r.depth) });
  }
  if (rng.chance(0.45)) {
    const pt = free(2);
    if (pt) r.loot.push({ x: pt[0], y: pt[1], kind: "chest", n: 0 });
  }
}

export function buildFloor(r: Run): void {
  const rng = new Rand(r.rng);
  const lay = r.seed === undefined ? rng : new Rand(hashString(`${r.seed}:${r.abyss ? "abyss" : "well"}:${r.depth}`));
  r.mons = [];
  r.loot = [];
  r.bones = [];
  if (isBossFloor(r.depth)) buildBossFloor(r, lay);
  else buildCaveFloor(r, lay);
  if (perk(r, "pockets") && r.p.items.length < r.p.slots) r.p.items.push(randomItem(rng));
  if (relic(r, "mirror")) r.p.ward = Math.max(r.p.ward, 1);
  r.floorTurns = 0;
  r.floorHits = 0;
  r.frozen = 0;
  r.phase = "play";
  r.offers = [];
  r.shop = [];
  planAll(r, rng);
  r.rng = rng.s;
}

export function randomItem(rng: Rand): ItemId {
  return rng.weighted<ItemId>([
    ["potion", 3],
    ["bomb", 2],
    ["blink", 2],
    ["freeze", 1],
    ["ward", 2],
    ["elixir", 0.7],
    ["storm", 1.3],
  ]);
}

export function newRun(seed: number, heroId: HeroId, pressure: number): Run {
  const h = HEROES.find((x) => x.id === heroId)!;
  const max = h.hp - (pressure >= 7 ? 3 : 0);
  const r: Run = {
    v: 1,
    hero: heroId,
    pressure,
    depth: 1,
    abyss: false,
    tiles: [],
    mons: [],
    loot: [],
    bones: [],
    p: { x: 0, y: 0, hp: max, max, atk: h.atk, coins: 0, items: h.items.slice(), slots: h.slots, ward: 0, cd: 0, guard: false, perks: {} },
    relics: [],
    rng: seed >>> 0,
    seed: seed >>> 0,
    score: 0,
    kills: 0,
    turns: 0,
    floorTurns: 0,
    floorHits: 0,
    frozen: 0,
    nextId: 1,
    phase: "play",
    offers: [],
    shop: [],
    phoenixUsed: false,
    seen: [],
    bossesBeaten: 0,
  };
  buildFloor(r);
  return r;
}

// ---- Damage and healing ----

/** How much a heal of n really gives before the health cap: pressure and the idol shrink it. */
export function healSize(r: Run, n: number, weak = false): number {
  if (weak && r.pressure >= 6) n = Math.ceil((n * 2) / 3);
  if (relic(r, "idol")) n = Math.ceil((n * 2) / 3);
  return n;
}

export function heal(r: Run, n: number, ev: Ev[], weak = false): void {
  n = healSize(r, n, weak);
  const h = Math.min(n, r.p.max - r.p.hp);
  if (h <= 0) return;
  r.p.hp += h;
  ev.push({ t: "heal", n: h });
}

function hurtPlayer(r: Run, n: number, from: Mon | null, ev: Ev[], rng: Rand): void {
  const p = r.p;
  if (r.phase === "dead") return;
  if (p.guard || p.ward > 0) {
    if (!p.guard) p.ward--;
    ev.push({ t: "block", x: p.x, y: p.y });
    return;
  }
  if (rng.chance(0.15 * perk(r, "dodge"))) {
    ev.push({ t: "block", x: p.x, y: p.y });
    return;
  }
  const dmg = n >= 2 ? Math.max(1, n - perk(r, "tough")) : n;
  p.hp -= dmg;
  r.floorHits++;
  ev.push({ t: "dmg", x: p.x, y: p.y, n: dmg, who: "p" });
  const thorns = perk(r, "thorns") + (relic(r, "crown") ? 2 : 0);
  if (from && thorns && from.hp > 0) hurtMon(r, from, thorns, ev, rng);
  if (p.hp > 0) return;
  if (relic(r, "phoenix") && !r.phoenixUsed) {
    r.phoenixUsed = true;
    p.hp = Math.ceil(p.max / 2);
    ev.push({ t: "phoenix" });
    return;
  }
  p.hp = 0;
  r.phase = "dead";
}

function freeAround(r: Run, x: number, y: number): Pt[] {
  return DIRS8.map(([dx, dy]): Pt => [x + dx, y + dy]).filter(
    ([nx, ny]) => inside(nx, ny) && r.tiles[idx(nx, ny)] !== WALL && r.tiles[idx(nx, ny)] !== STAIRS && !monAt(r, nx, ny) && !(r.p.x === nx && r.p.y === ny),
  );
}

function bossDown(r: Run, m: Mon, ev: Ev[]): void {
  r.bossesBeaten++;
  addScore(r, 400 * (Math.min(4, actIndex(r.depth)) + 1));
  for (const o of r.mons)
    if (o !== m && o.hp > 0) {
      o.hp = 0;
      ev.push({ t: "die", x: o.x, y: o.y, kind: o.kind, elite: o.elite });
    }
  r.bones = [];
  if (m.kind === "heart" && r.depth === FINAL_FLOOR && !r.abyss) {
    addScore(r, 5000);
    // A blast that kills the player and then the Heart is still a death.
    if (r.phase !== "dead") r.phase = "won";
    return;
  }
  r.tiles[idx(m.x, m.y)] = STAIRS;
  ev.push({ t: "stairs", x: m.x, y: m.y });
}

export function hurtMon(r: Run, m: Mon, n: number, ev: Ev[], rng: Rand): void {
  if (m.hp <= 0) return;
  m.hp -= n;
  ev.push({ t: "dmg", x: m.x, y: m.y, n, who: "m" });
  if (m.hp > 0) return;
  // At pressure 10 the Well Heart has a second heart: it rises once more.
  if (m.kind === "heart" && r.pressure >= 10 && !m.flag) {
    m.flag = true;
    m.hp = Math.ceil(m.max / 2);
    m.t = 0;
    ev.push({ t: "rise", x: m.x, y: m.y });
    return;
  }
  ev.push({ t: "die", x: m.x, y: m.y, kind: m.kind, elite: m.elite });
  r.kills++;
  if (!m.bare) addScore(r, 10 * r.depth * (m.elite ? 3 : 1));
  if (perk(r, "leech")) heal(r, perk(r, "leech"), ev);
  if (relic(r, "fang") && r.kills % 3 === 0) heal(r, 2, ev);
  if (MONS[m.kind].boss) {
    bossDown(r, m, ev);
    return;
  }
  if (m.kind === "slime") {
    for (const [x, y] of rng.shuffle(freeAround(r, m.x, m.y)).slice(0, 2)) {
      r.mons.push({ ...makeMon(r, "slimelet", x, y), bare: true });
      ev.push({ t: "spawn", x, y });
    }
  }
  if (m.kind === "skeleton" && !m.flag) r.bones.push({ x: m.x, y: m.y, t: 4 });
  const onFloor = r.tiles[idx(m.x, m.y)] === FLOOR || r.tiles[idx(m.x, m.y)] === SPIKES;
  if (onFloor && !m.bare && rng.chance(m.elite ? 1 : 0.55) && !r.loot.some((l) => l.x === m.x && l.y === m.y)) {
    r.loot.push({ x: m.x, y: m.y, kind: "coin", n: rng.int(1, 2 + Math.floor(r.depth / 3)) * (m.elite ? 3 : 1) });
  }
}

function explode(r: Run, cx: number, cy: number, dmg: number, ev: Ev[], rng: Rand, self: Mon | null): void {
  ev.push({ t: "boom", x: cx, y: cy });
  for (let y = cy - 1; y <= cy + 1; y++)
    for (let x = cx - 1; x <= cx + 1; x++) {
      if (r.p.x === x && r.p.y === y) hurtPlayer(r, dmg, null, ev, rng);
      const m = monAt(r, x, y);
      if (m && m !== self) hurtMon(r, m, dmg, ev, rng);
    }
}

// ---- The player's turn ----

function pickup(r: Run, ev: Ev[], rng: Rand): void {
  const i = r.loot.findIndex((l) => l.x === r.p.x && l.y === r.p.y);
  if (i < 0) return;
  const l = r.loot[i]!;
  r.loot.splice(i, 1);
  if (l.kind === "coin") {
    const n = Math.round(l.n * (1 + 0.5 * perk(r, "greed")) * (relic(r, "idol") ? 2 : 1));
    r.p.coins += n;
    addScore(r, n);
    ev.push({ t: "coin", x: l.x, y: l.y, n });
    return;
  }
  const finds = perk(r, "scout") ? 2 : 1;
  for (let k = 0; k < finds; k++) {
    const left = RELICS.filter((x) => !r.relics.includes(x.id));
    if (r.depth >= 6 && left.length && rng.chance(0.15)) {
      const rel = rng.pick(left);
      takeRelic(r, rel.id);
      ev.push({ t: "relic", id: rel.id });
    } else if (r.p.items.length < r.p.slots) {
      const it = randomItem(rng);
      r.p.items.push(it);
      ev.push({ t: "item", item: it });
    } else {
      const n = 8 + r.depth;
      r.p.coins += n;
      addScore(r, n);
      ev.push({ t: "coin", x: l.x, y: l.y, n });
    }
  }
}

/** Steps the player onto (x,y): spikes, bones, loot and stairs. */
function enter(r: Run, x: number, y: number, ev: Ev[], rng: Rand): void {
  r.p.x = x;
  r.p.y = y;
  const t = r.tiles[idx(x, y)];
  if (t === SPIKES) {
    const sting = (r.pressure >= 8 ? 2 : 1) + Math.floor(abyssTier(r.depth) / 2);
    // Spiked boots shrug off ordinary spikes, and halve the Abyss's sharper ones.
    const dealt = relic(r, "boots") ? Math.floor(sting / 2) : sting;
    if (dealt > 0) hurtPlayer(r, dealt, null, ev, rng);
  }
  r.bones = r.bones.filter((b) => b.x !== x || b.y !== y);
  pickup(r, ev, rng);
  if (t === STAIRS && r.phase === "play") reachStairs(r, rng);
}

function strike(r: Run, m: Mon, bonus: number, ev: Ev[], rng: Rand): void {
  const dx = Math.sign(m.x - r.p.x);
  const dy = Math.sign(m.y - r.p.y);
  const big = m.elite || MONS[m.kind].boss;
  hurtMon(r, m, attack(r) + bonus + (big && relic(r, "lantern") ? 2 : 0), ev, rng);
  const extra = Math.max(1, attack(r) - 1);
  if (perk(r, "cleave")) {
    const side: Pt = dx === 0 ? [1, 0] : [0, 1];
    for (const s of [1, -1]) {
      const o = monAt(r, m.x + side[0] * s, m.y + side[1] * s);
      if (o) hurtMon(r, o, extra, ev, rng);
    }
  }
  if (relic(r, "chain")) {
    const o = monAt(r, m.x + dx, m.y + dy);
    if (o) hurtMon(r, o, extra, ev, rng);
  }
}

function walkable(r: Run, x: number, y: number): boolean {
  return inside(x, y) && r.tiles[idx(x, y)] !== WALL;
}

export type Action =
  | { t: "move"; dx: number; dy: number }
  | { t: "wait" }
  | { t: "item"; i: number }
  | { t: "ability"; dx?: number; dy?: number };

/** True when the hero's ability needs a direction (the Rogue's dash). */
export const abilityAims = (r: Run) => r.hero === "rogue";

function dash(r: Run, dx: number, dy: number, ev: Ev[], rng: Rand): boolean {
  const p = r.p;
  const ax = p.x + dx;
  const ay = p.y + dy;
  const bx = p.x + dx * 2;
  const by = p.y + dy * 2;
  if (!walkable(r, ax, ay)) return false;
  const first = monAt(r, ax, ay);
  if (first) strike(r, first, 1, ev, rng);
  const second = walkable(r, bx, by) ? monAt(r, bx, by) : null;
  if (walkable(r, bx, by) && !second) enter(r, bx, by, ev, rng);
  else {
    if (second && !monAt(r, ax, ay)) {
      enter(r, ax, ay, ev, rng);
      if (r.phase === "play") strike(r, second, 1, ev, rng);
    } else if (!monAt(r, ax, ay)) enter(r, ax, ay, ev, rng);
  }
  return true;
}

function spark(r: Run, ev: Ev[], rng: Rand): void {
  const near = r.mons
    .filter((m) => m.hp > 0 && Math.max(Math.abs(m.x - r.p.x), Math.abs(m.y - r.p.y)) <= 3)
    .sort((a, b) => Math.abs(a.x - r.p.x) + Math.abs(a.y - r.p.y) - (Math.abs(b.x - r.p.x) + Math.abs(b.y - r.p.y)))
    .slice(0, 2);
  for (const m of near) {
    ev.push({ t: "zap", x: m.x, y: m.y });
    hurtMon(r, m, 2 + (relic(r, "lantern") && (m.elite || MONS[m.kind].boss) ? 2 : 0), ev, rng);
  }
}

function useItem(r: Run, it: ItemId, ev: Ev[], rng: Rand): void {
  const p = r.p;
  const strong = lore(r);
  if (it === "potion") heal(r, strong ? 7 : 5, ev, true);
  else if (it === "bomb") {
    ev.push({ t: "boom", x: p.x, y: p.y });
    for (const [dx, dy] of DIRS8) {
      const m = monAt(r, p.x + dx, p.y + dy);
      if (m) hurtMon(r, m, strong ? 6 : 4, ev, rng);
    }
  } else if (it === "storm") {
    for (const m of r.mons.slice())
      if (m.hp > 0 && (m.x === p.x || m.y === p.y)) {
        ev.push({ t: "zap", x: m.x, y: m.y });
        hurtMon(r, m, strong ? 4 : 3, ev, rng);
      }
  } else if (it === "blink") {
    let best: Pt = [p.x, p.y];
    let bestD = -1;
    for (let y = 0; y < GH; y++)
      for (let x = 0; x < GW; x++) {
        const t = r.tiles[idx(x, y)];
        if ((t !== FLOOR && t !== STAIRS) || monAt(r, x, y)) continue;
        let d = 99;
        for (const m of r.mons) if (m.hp > 0) d = Math.min(d, Math.abs(m.x - x) + Math.abs(m.y - y));
        for (const m of r.mons)
          if ((m.intent.t === "hit" || m.intent.t === "charge") && m.intent.tiles.some(([hx, hy]) => hx === x && hy === y)) d -= 5;
        if (d > bestD) {
          bestD = d;
          best = [x, y];
        }
      }
    enter(r, best[0], best[1], ev, rng);
  } else if (it === "freeze") {
    r.frozen = strong ? 3 : 2;
    for (const m of r.mons) if (m.intent.t !== "fuse") m.intent = { t: "idle" };
  } else if (it === "ward") p.ward += strong ? 3 : 2;
  else if (it === "elixir") {
    p.max += strong ? 2 : 1;
    heal(r, strong ? 3 : 2, ev);
  }
}

/** Applies one player action and the monsters' answer. Returns false if the action was not possible. */
export function act(r: Run, a: Action, ev: Ev[]): boolean {
  if (r.phase !== "play") return false;
  const rng = new Rand(r.rng);
  const p = r.p;
  if (a.t === "ability" && p.cd > 0) return false;
  if (a.t === "item" && !p.items[a.i]) return false;
  if (a.t === "move") {
    const nx = p.x + a.dx;
    const ny = p.y + a.dy;
    if (!walkable(r, nx, ny)) {
      ev.push({ t: "bump" });
      return false;
    }
  }
  if (a.t === "ability" && abilityAims(r) && (a.dx === undefined || a.dy === undefined)) return false;

  const before = { guard: p.guard, cd: p.cd };
  p.guard = false;
  if (p.cd > 0) p.cd--;
  if (a.t === "move") {
    const nx = p.x + a.dx;
    const ny = p.y + a.dy;
    const m = monAt(r, nx, ny);
    if (m) strike(r, m, 0, ev, rng);
    else {
      const far = perk(r, "lunge") ? monAt(r, nx + a.dx, ny + a.dy) : null;
      enter(r, nx, ny, ev, rng);
      if (far && r.phase === "play") strike(r, far, 1, ev, rng);
    }
  } else if (a.t === "item") {
    const it = p.items[a.i]!;
    if (!(relic(r, "echo") && rng.chance(1 / 3))) p.items.splice(a.i, 1);
    useItem(r, it, ev, rng);
  } else if (a.t === "ability") {
    if (r.hero === "knight") p.guard = true;
    else if (r.hero === "mystic") spark(r, ev, rng);
    else if (!dash(r, a.dx!, a.dy!, ev, rng)) {
      // A blocked dash costs nothing: no turn, no cooldown.
      p.guard = before.guard;
      p.cd = before.cd;
      return false;
    }
    p.cd = abilityCd(r);
  }
  r.turns++;
  r.floorTurns++;
  const regen = perk(r, "regen");
  if (regen && r.turns % (regen >= 2 ? 5 : 8) === 0) heal(r, 1, ev);
  if (r.phase === "play") monstersAct(r, ev, rng);
  r.rng = rng.s;
  return true;
}

function monstersAct(r: Run, ev: Ev[], rng: Rand): void {
  // Clear the fallen first, so a frozen turn never leaves them standing with a live intent.
  r.mons = r.mons.filter((m) => m.hp > 0);
  if (r.frozen > 0) {
    r.frozen--;
    if (r.frozen === 0) planAll(r, rng);
    return;
  }
  for (const m of r.mons.slice()) {
    if (m.hp <= 0 || r.phase !== "play") continue;
    const it = m.intent;
    if (it.t === "move" || it.t === "blink") {
      const t = r.tiles[idx(it.x, it.y)];
      if (!monAt(r, it.x, it.y) && !(r.p.x === it.x && r.p.y === it.y) && t !== STAIRS && (t !== WALL || m.kind === "ghost")) {
        m.x = it.x;
        m.y = it.y;
        if (t === SPIKES && m.kind !== "bat" && m.kind !== "ghost") hurtMon(r, m, relic(r, "boots") ? 2 : 1, ev, rng);
      }
    } else if (it.t === "hit") {
      if (it.tiles.some(([x, y]) => x === r.p.x && y === r.p.y)) hurtPlayer(r, it.dmg, m, ev, rng);
    } else if (it.t === "charge") {
      let stop: Pt = [m.x, m.y];
      for (const [x, y] of it.tiles) {
        if (r.p.x === x && r.p.y === y) {
          hurtPlayer(r, it.dmg, m, ev, rng);
          break;
        }
        if (monAt(r, x, y)) break;
        stop = [x, y];
      }
      m.x = stop[0];
      m.y = stop[1];
      m.cd = 3;
    } else if (it.t === "summon") {
      for (const [x, y] of it.tiles) {
        if (monAt(r, x, y) || (r.p.x === x && r.p.y === y) || r.tiles[idx(x, y)] === WALL) continue;
        r.mons.push({ ...makeMon(r, it.kind, x, y), bare: true });
        ev.push({ t: "spawn", x, y });
      }
    } else if (it.t === "fuse") {
      it.n--;
      if (it.n <= 0) {
        m.hp = 0;
        explode(r, m.x, m.y, it.dmg, ev, rng, m);
      }
    }
  }
  r.mons = r.mons.filter((m) => m.hp > 0);
  if (r.phase !== "play") return;

  for (const b of r.bones) b.t--;
  for (const b of r.bones.filter((x) => x.t <= 0)) {
    if (monAt(r, b.x, b.y) || (r.p.x === b.x && r.p.y === b.y)) continue;
    const s = makeMon(r, "skeleton", b.x, b.y);
    s.flag = true;
    s.bare = true;
    s.hp = Math.ceil(s.max / 2);
    r.mons.push(s);
    ev.push({ t: "rise", x: b.x, y: b.y });
    r.bones = r.bones.filter((x) => x !== b);
  }

  // The well grows restless if you linger: more monsters climb out.
  const linger = r.pressure >= 8 ? 30 : 45;
  if (!isBossFloor(r.depth) && r.floorTurns > linger && r.floorTurns % 10 === 0 && r.mons.length < 12) {
    const spots: Pt[] = [];
    for (let y = 0; y < GH; y++)
      for (let x = 0; x < GW; x++)
        if (r.tiles[idx(x, y)] === FLOOR && !monAt(r, x, y) && Math.abs(x - r.p.x) + Math.abs(y - r.p.y) >= 4) spots.push([x, y]);
    if (spots.length) {
      const [x, y] = rng.pick(spots);
      r.mons.push({ ...makeMon(r, pickKind(r, rng), x, y, rng.chance(eliteChance(r))), bare: true });
      ev.push({ t: "spawn", x, y });
    }
  }
  // In the Abyss the floor itself turns on you: spikes crack through, faster the deeper you go.
  const tier = abyssTier(r.depth);
  if (tier > 0 && r.floorTurns >= Math.max(6, 20 - 2 * tier)) {
    const spots: Pt[] = [];
    for (let y = 0; y < GH; y++)
      for (let x = 0; x < GW; x++) if (r.tiles[idx(x, y)] === FLOOR && (x !== r.p.x || y !== r.p.y)) spots.push([x, y]);
    for (let i = 0; i < 1 + Math.floor(tier / 3) && spots.length; i++) {
      const [x, y] = spots.splice(rng.int(0, spots.length - 1), 1)[0]!;
      r.tiles[idx(x, y)] = SPIKES;
      ev.push({ t: "crack", x, y });
    }
  }
  planAll(r, rng);
}

// ---- Between floors ----

function reachStairs(r: Run, rng: Rand): void {
  addScore(r, 50 * r.depth);
  if (relic(r, "compass")) heal(r, 3, []);
  if (isBossFloor(r.depth)) offerRelics(r, rng);
  else {
    const pool = PERKS.filter((x) => perk(r, x.id) < x.max);
    r.offers = rng.shuffle(pool.slice()).slice(0, 3).map((x) => x.id);
    r.phase = "perk";
  }
}

function offerRelics(r: Run, rng: Rand): void {
  const pool = RELICS.filter((x) => !r.relics.includes(x.id));
  r.offers = rng.shuffle(pool.slice()).slice(0, 3).map((x) => x.id);
  r.phase = "relic";
}

export const offeredPerks = (r: Run): Perk[] => r.offers.map((id) => PERKS.find((x) => x.id === id)).filter((x): x is Perk => !!x);
export const offeredRelics = (r: Run): Relic[] => r.offers.map((id) => RELICS.find((x) => x.id === id)).filter((x): x is Relic => !!x);

export function takePerk(r: Run, id: string): void {
  r.p.perks[id] = perk(r, id) + 1;
  if (id === "vigor") {
    r.p.max += 3;
    r.p.hp = Math.min(r.p.max, r.p.hp + 3);
  }
  if (id === "might") r.p.atk++;
}

export function takeRelic(r: Run, id: string): void {
  if (r.relics.includes(id)) return;
  r.relics.push(id);
  const p = r.p;
  if (id === "glass") {
    p.atk += 2;
    p.max = Math.max(3, p.max - 3);
    p.hp = Math.min(p.hp, p.max);
  } else if (id === "heartstone") {
    p.max += 5;
    p.hp += 5;
  } else if (id === "satchel") p.slots++;
}

/** Called once the perk or relic is chosen, or with null when nothing was left to offer. */
export function choose(r: Run, id: string | null): void {
  if (id && r.phase === "perk") takePerk(r, id);
  if (id && r.phase === "relic") takeRelic(r, id);
  afterOffer(r);
}

function afterOffer(r: Run): void {
  r.offers = [];
  if (isBossFloor(r.depth) || r.depth % 5 === 2) openShop(r);
  else nextFloor(r);
}

/** After the Well Heart falls: carry on into the endless Abyss. */
export function enterAbyss(r: Run): void {
  r.abyss = true;
  const rng = new Rand(r.rng);
  offerRelics(r, rng);
  r.rng = rng.s;
}

export function nextFloor(r: Run): void {
  r.depth++;
  buildFloor(r);
}

function priceScale(r: Run): number {
  return (1 + (r.depth - 1) * 0.04) * (r.pressure >= 2 ? 1.25 : 1) * (relic(r, "seal") ? 0.75 : 1);
}

function openShop(r: Run): void {
  const rng = new Rand(r.rng);
  const s = priceScale(r);
  const items = rng.shuffle(Object.keys(ITEMS) as ItemId[]).slice(0, 3);
  const wares: Ware[] = items.map((id) => ({ id, name: ITEMS[id].name, text: ITEMS[id].text, cost: Math.round(ITEMS[id].cost * s), sold: false }));
  wares.push({ id: "rest", name: "Rest", text: "Heal to full.", cost: Math.round(12 * s), sold: false });
  // Lasting upgrades get dearer each time, so a long Abyss run cannot simply buy its way down.
  const grow = (id: string) => Math.pow(1.6, r.bought?.[id] ?? 0);
  wares.push({ id: "heart", name: "Heart fruit", text: "+2 max health.", cost: Math.round(30 * s * grow("heart")), sold: false });
  wares.push({ id: "whet", name: "Whetstone", text: "+1 attack.", cost: Math.round(60 * s * grow("whet")), sold: false });
  const left = RELICS.filter((x) => !r.relics.includes(x.id));
  if (left.length && rng.chance(0.6)) {
    const rel = rng.pick(left);
    wares.push({ id: "relic:" + rel.id, name: rel.name, text: rel.text, cost: Math.round(75 * s), sold: false });
  }
  r.shop = wares;
  r.phase = "shop";
  r.rng = rng.s;
}

export function canBuy(r: Run, w: Ware): boolean {
  if (w.sold || r.p.coins < w.cost) return false;
  if (w.id === "rest") return r.p.hp < r.p.max;
  if (w.id in ITEMS) return r.p.items.length < r.p.slots;
  return true;
}

export function buy(r: Run, i: number): boolean {
  const w = r.shop[i];
  if (!w || !canBuy(r, w)) return false;
  r.p.coins -= w.cost;
  w.sold = true;
  r.bought = { ...r.bought, [w.id]: (r.bought?.[w.id] ?? 0) + 1 };
  if (w.id === "rest") heal(r, r.p.max, [], true);
  else if (w.id === "heart") {
    r.p.max += 2;
    r.p.hp += 2;
  } else if (w.id === "whet") r.p.atk++;
  else if (w.id.startsWith("relic:")) takeRelic(r, w.id.slice(6));
  else r.p.items.push(w.id as ItemId);
  return true;
}

export function leaveShop(r: Run): void {
  if (r.phase === "shop") nextFloor(r);
}

/** Directions as [dx, dy] for keyboard and swipe input. */
export const DIR = { up: DIRS[0]!, right: DIRS[1]!, down: DIRS[2]!, left: DIRS[3]! };
