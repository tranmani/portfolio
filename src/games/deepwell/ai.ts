import type { Rand } from "../core/rng";
import { MONS, ACTS, type MonKind } from "./content";
import {
  DIRS,
  DIRS8,
  GH,
  GW,
  SPIKES,
  STAIRS,
  WALL,
  actIndex,
  bfs,
  idx,
  inside,
  line,
  monAt,
  monDmg,
  open,
  ring,
  type Ev,
  type Intent,
  type Mon,
  type Pt,
  type Run,
} from "./state";

/**
 * Monster and boss planning. Every monster picks its next move after the
 * player acts and shows it on the board, so the player always sees a hit
 * coming one turn ahead. Nothing here changes the board except intents,
 * cooldowns and pattern counters.
 */

interface Ctx {
  r: Run;
  rng: Rand;
  dist: number[];
  /** Tiles that a monster has already claimed for its move this turn. */
  taken: Set<number>;
  ev: Ev[];
}

function blocked(c: Ctx, x: number, y: number, m: Mon): boolean {
  if (!inside(x, y)) return true;
  const t = c.r.tiles[idx(x, y)]!;
  if (t === WALL && m.kind !== "ghost") return true;
  if (t === STAIRS) return true;
  if (c.r.p.x === x && c.r.p.y === y) return true;
  if (c.taken.has(idx(x, y))) return true;
  const o = monAt(c.r, x, y);
  return !!o && o !== m;
}

function move(c: Ctx, x: number, y: number): Intent {
  c.taken.add(idx(x, y));
  return { t: "move", x, y };
}

function step(c: Ctx, m: Mon, away = false, eight = false): Intent {
  const p = c.r.p;
  let best: Pt | null = null;
  let bestScore = away ? -1e9 : 1e9;
  for (const [dx, dy] of eight ? DIRS8 : DIRS) {
    const nx = m.x + dx;
    const ny = m.y + dy;
    if (blocked(c, nx, ny, m)) continue;
    let d = m.kind === "ghost" ? Math.abs(nx - p.x) + Math.abs(ny - p.y) : c.dist[idx(nx, ny)]!;
    if (d < 0) continue;
    if (eight) d = Math.max(Math.abs(nx - p.x), Math.abs(ny - p.y));
    if (c.r.tiles[idx(nx, ny)] === SPIKES && m.kind !== "bat" && m.kind !== "ghost") d += away ? -0.5 : 0.5;
    if (away ? d > bestScore : d < bestScore) {
      bestScore = d;
      best = [nx, ny];
    }
  }
  return best ? move(c, best[0], best[1]) : { t: "idle" };
}

function freeTilesNear(c: Ctx, x: number, y: number, n: number, minFromPlayer = 1): Pt[] {
  const out: Pt[] = [];
  for (let d = 1; d <= 4 && out.length < n; d++) {
    const cand = c.rng.shuffle(open(c.r, ring(x, y, d)));
    for (const [tx, ty] of cand) {
      if (out.length >= n) break;
      if (c.r.tiles[idx(tx, ty)] !== 0) continue;
      if (monAt(c.r, tx, ty) || c.taken.has(idx(tx, ty))) continue;
      if (Math.abs(tx - c.r.p.x) + Math.abs(ty - c.r.p.y) < minFromPlayer + 1) continue;
      out.push([tx, ty]);
      c.taken.add(idx(tx, ty));
    }
  }
  return out;
}

function living(r: Run): number {
  let n = 0;
  for (const m of r.mons) if (m.hp > 0) n++;
  return n;
}

/** The three tiles a brute-style blow covers: the player's tile and both sides of it. */
function sweep(r: Run, m: Mon): Pt[] {
  const p = r.p;
  const side: Pt = p.x === m.x ? [1, 0] : [0, 1];
  return open(r, [
    [p.x, p.y],
    [p.x + side[0], p.y + side[1]],
    [p.x - side[0], p.y - side[1]],
  ]);
}

function plain(c: Ctx, m: Mon): Intent {
  const r = c.r;
  const p = r.p;
  const dx = p.x - m.x;
  const dy = p.y - m.y;
  const man = Math.abs(dx) + Math.abs(dy);
  const cheb = Math.max(Math.abs(dx), Math.abs(dy));
  const dmg = monDmg(r, m);
  const me: Pt[] = [[p.x, p.y]];
  if (m.cd > 0) {
    m.cd--;
    return { t: "rest" };
  }
  switch (m.kind) {
    case "rat":
    case "slimelet":
    case "skeleton":
    case "ghost":
      if (man === 1) return { t: "hit", tiles: me, dmg };
      return step(c, m);
    case "slime":
      if (man === 1) return { t: "hit", tiles: me, dmg };
      m.cd = 1;
      return step(c, m);
    case "bat":
      if (cheb === 1) return { t: "hit", tiles: me, dmg };
      if (c.rng.chance(0.4)) {
        const [ddx, ddy] = c.rng.pick(DIRS8);
        if (!blocked(c, m.x + ddx, m.y + ddy, m)) return move(c, m.x + ddx, m.y + ddy);
      }
      return step(c, m, false, true);
    case "archer": {
      if ((dx === 0 || dy === 0) && man > 1 && man <= 6) {
        const tiles = line(r, m.x, m.y, Math.sign(dx), Math.sign(dy), 6);
        if (tiles.some(([x, y]) => x === p.x && y === p.y)) {
          m.cd = 1;
          return { t: "hit", tiles, dmg };
        }
      }
      return step(c, m, man <= 2);
    }
    case "bomber":
      if (cheb === 1) return { t: "fuse", n: 2, dmg };
      return step(c, m);
    case "brute":
      if (man === 1) {
        m.cd = 1;
        return { t: "hit", tiles: sweep(r, m), dmg };
      }
      m.cd = 1;
      return step(c, m);
    case "spore": {
      if (man > 6) return { t: "idle" };
      m.cd = 2;
      const tiles: Pt[] = [];
      for (const [ddx, ddy] of DIRS) tiles.push(...line(r, m.x, m.y, ddx, ddy, 2));
      return { t: "hit", tiles, dmg };
    }
    case "mage":
      if (man <= 5 && c.rng.chance(0.55)) {
        m.cd = 2;
        return { t: "hit", tiles: open(r, diagonals(p.x, p.y, 1)), dmg };
      }
      if (man < 3) return step(c, m, true);
      if (man > 4) return step(c, m);
      return { t: "idle" };
    case "mimic":
      // Asleep it is a chest. Come next to it and it wakes with a bite you can still step away from.
      if (!m.flag) {
        if (man !== 1) return { t: "idle" };
        m.flag = true;
        if (!r.seen.includes("mimic")) r.seen.push("mimic");
        c.ev.push({ t: "wake", x: m.x, y: m.y });
        return { t: "hit", tiles: me, dmg };
      }
      if (man === 1) return { t: "hit", tiles: me, dmg };
      return step(c, m);
    case "wraith": {
      if (man === 1) return { t: "hit", tiles: me, dmg };
      if (man > 2 && c.rng.chance(0.5)) {
        const spots = DIRS.map(([ddx, ddy]): Pt => [p.x + ddx, p.y + ddy]).filter(([x, y]) => !blocked(c, x, y, m) && r.tiles[idx(x, y)] !== WALL);
        if (spots.length) {
          const [x, y] = c.rng.pick(spots);
          c.taken.add(idx(x, y));
          m.cd = 2;
          return { t: "blink", x, y };
        }
      }
      return step(c, m);
    }
    default:
      return { t: "idle" };
  }
}

/** The tile and its diagonal neighbours out to n: an X that one straight step always escapes. */
function diagonals(x: number, y: number, n: number): Pt[] {
  const out: Pt[] = [[x, y]];
  for (let i = 1; i <= n; i++) out.push([x + i, y + i], [x - i, y + i], [x + i, y - i], [x - i, y - i]);
  return out;
}

/** A random monster kind from the current act, used by bosses that call for help. */
function minion(c: Ctx): MonKind {
  const act = Math.min(4, actIndex(c.r.depth)) + 1;
  const pool = (Object.keys(MONS) as MonKind[]).filter((k) => MONS[k].act > 0 && MONS[k].act <= act && k !== "spore");
  return c.rng.pick(pool);
}

function boss(c: Ctx, m: Mon): Intent {
  const r = c.r;
  const p = r.p;
  const dmg = monDmg(r, m);
  const man = Math.abs(p.x - m.x) + Math.abs(p.y - m.y);
  const cheb = Math.max(Math.abs(p.x - m.x), Math.abs(p.y - m.y));
  const half = m.hp * 2 <= m.max;
  const t = m.t++;
  switch (m.kind) {
    case "ratking": {
      if (m.cd > 0) {
        m.cd--;
        return { t: "rest" };
      }
      if (t % 4 === 3 && living(r) < 7) return { t: "summon", tiles: freeTilesNear(c, m.x, m.y, half ? 3 : 2), kind: "rat" };
      if (cheb <= 1) {
        m.cd = 2;
        return { t: "hit", tiles: open(r, ring(m.x, m.y, 1)), dmg };
      }
      if (!half && t % 2 === 1) return { t: "idle" };
      return step(c, m);
    }
    case "boneknight": {
      if (m.cd > 0) {
        m.cd--;
        return { t: "rest" };
      }
      if (half && !m.flag) {
        m.flag = true;
        return { t: "summon", tiles: freeTilesNear(c, m.x, m.y, 2), kind: "skeleton" };
      }
      if (cheb === 1) {
        // A full spin: every tile around him. Step away, then punish the rest.
        m.cd = 2;
        return { t: "hit", tiles: open(r, ring(m.x, m.y, 1)), dmg };
      }
      if (p.x === m.x || p.y === m.y) {
        const dx = Math.sign(p.x - m.x);
        const dy = Math.sign(p.y - m.y);
        const tiles = line(r, m.x, m.y, dx, dy);
        const clear = tiles.findIndex(([x, y]) => x === p.x && y === p.y);
        if (clear >= 0 && tiles.slice(0, clear).every(([x, y]) => !monAt(r, x, y))) return { t: "charge", tiles, dmg };
      }
      return step(c, m);
    }
    case "sporemother": {
      const k = t % 4;
      if (k === 0) return { t: "hit", tiles: open(r, ring(m.x, m.y, 2)), dmg };
      if (k === 1) {
        const tiles: Pt[] = [];
        for (const [dx, dy] of DIRS) tiles.push(...line(r, m.x, m.y, dx, dy));
        return { t: "hit", tiles, dmg };
      }
      if (k === 2) {
        const tiles: Pt[] = [];
        for (const [dx, dy] of DIRS8.slice(4)) tiles.push(...line(r, m.x, m.y, dx, dy));
        if (half) tiles.push(...open(r, ring(m.x, m.y, 3)));
        return { t: "hit", tiles: open(r, tiles), dmg };
      }
      if (living(r) < 5) return { t: "summon", tiles: freeTilesNear(c, m.x, m.y, 2, 2), kind: "spore" };
      return { t: "hit", tiles: open(r, ring(m.x, m.y, 3)), dmg };
    }
    case "serpent": {
      // Waves come every third turn, every second once it is hurt, down the
      // player's row or column in turn. A single step across always escapes.
      const every = half ? 2 : 3;
      if (t % every === every - 1) {
        const tiles: Pt[] = [];
        if (Math.floor(t / every) % 2 === 0) for (let x = 0; x < GW; x++) tiles.push([x, p.y]);
        else for (let y = 0; y < GH; y++) tiles.push([p.x, y]);
        return { t: "hit", tiles: open(r, tiles.filter(([x, y]) => x !== m.x || y !== m.y)), dmg };
      }
      if (m.cd > 0) {
        m.cd--;
        return { t: "rest" };
      }
      if (man === 1) {
        m.cd = 2;
        return { t: "hit", tiles: [[p.x, p.y]], dmg };
      }
      return step(c, m);
    }
    case "heart": {
      const cycle = half ? 4 : 5;
      const k = t % cycle;
      if (k === 0) {
        const par = (p.x + p.y) % 2;
        const tiles: Pt[] = [];
        for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if ((x + y) % 2 === par && !(x === m.x && y === m.y)) tiles.push([x, y]);
        return { t: "hit", tiles: open(r, tiles), dmg };
      }
      if (k === 1) return { t: "hit", tiles: open(r, [...ring(m.x, m.y, 1), ...ring(m.x, m.y, 3)]), dmg };
      if (k === 2) return { t: "hit", tiles: open(r, diagonals(p.x, p.y, 8).filter(([x, y]) => x !== m.x || y !== m.y)), dmg };
      if (k === 3) return { t: "hit", tiles: open(r, [...ring(m.x, m.y, 2), ...ring(m.x, m.y, 4)]), dmg };
      if (living(r) < 6) return { t: "summon", tiles: freeTilesNear(c, m.x, m.y, 2, 2), kind: minion(c) };
      return { t: "hit", tiles: open(r, ring(m.x, m.y, 1)), dmg };
    }
    default:
      return { t: "idle" };
  }
}

/** Every living monster picks and shows its next move. Fuses keep burning. */
export function planAll(r: Run, rng: Rand, ev: Ev[] = []): void {
  const c: Ctx = { r, rng, dist: bfs(r.tiles, r.p.x, r.p.y), taken: new Set(), ev };
  for (const m of r.mons) {
    if (m.hp <= 0 || m.intent.t === "fuse") continue;
    m.intent = MONS[m.kind].boss ? boss(c, m) : plain(c, m);
  }
}

export function actName(depth: number): string {
  return ACTS[actIndex(depth)]!.name;
}
