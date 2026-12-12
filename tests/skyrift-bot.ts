import { SHIP_R, XL, YL, type ShipId } from "../src/games/skyrift/content";
import { step } from "../src/games/skyrift/sim";
import { calcStats, carryOf, newCarry, newWorld, type Carry, type World } from "../src/games/skyrift/world";
import { type Card } from "../src/games/skyrift/upgrades";
import { buy, goEndless, launch, maxHp, openHangar, pickCard, pickMod, shop } from "../src/games/skyrift/hangar";

/**
 * A plain Skyrift bot for the tests and the balance report. Each step it
 * scores a ring of nearby spots by the danger crossing them soon and flies to
 * the safest one, leaning toward enemies so its guns hit. It is a fair but
 * not great pilot.
 */

export interface RunResult {
  sector: number;
  won: boolean;
  alive: boolean;
  score: number;
  kills: number;
  grazes: number;
  evolved: number;
  hp: number;
  /** Seconds per boss fight. */
  bossT: number[];
  /** Hits taken and DMG taken over the run. */
  hits: number;
  taken: number;
}

const SPOTS: [number, number][] = [[0, 0]];
for (const r of [0.6, 1.2, 2]) for (let i = 0; i < 8; i++) SPOTS.push([Math.cos((i / 8) * Math.PI * 2) * r, Math.sin((i / 8) * Math.PI * 2) * r]);

/** A human's guess of where a bullet crosses: off by up to `skill.noise` units, and blind to the last fraction of a second. */
export const skill = { noise: 0.35, react: 0.15, every: 6 };

function danger(w: World, x: number, y: number): number {
  if (Math.abs(x) > XL || Math.abs(y) > YL) return 1e9;
  let d = 0;
  for (let i = 0; i < w.bullets.length; i++) {
    const b = w.bullets[i]!;
    if (b.z <= 0 || b.vz >= 0) continue;
    const t = b.z / -b.vz;
    if (t > 0.9 || t < skill.react) continue;
    const err = Math.sin(i * 12.9898 + b.x * 78.233) * skill.noise;
    const px = b.x + b.vx * t + err;
    const py = b.y + b.vy * t - err;
    if (Math.hypot(px - x, py - y) < b.r + SHIP_R + 0.35) d += 10 / (t + 0.1);
  }
  for (const l of w.lasers) if (l.warn < 0.7 && Math.hypot(l.x - x, l.y - y) < l.r + SHIP_R + 0.35) d += 40;
  for (const o of w.obstacles) {
    if (o.done || o.z > 16) continue;
    let hit = false;
    if (o.k === "pillar") hit = Math.abs(x - o.x) < o.r + SHIP_R + 0.2;
    else if (o.k === "beam") hit = Math.abs(y - o.y) < o.r + SHIP_R + 0.2;
    else if (o.k === "gate") hit = Math.hypot(x - o.x, y - o.y) > o.r - SHIP_R - 0.2;
    else if (Math.hypot(x - o.x, y - o.y) < o.r * 0.8) d -= 3;
    if (hit) d += 60;
  }
  for (const e of w.enemies) {
    if (e.hp <= 0 || e.z > 14 || e.z < -1) continue;
    if (Math.hypot(e.x - x, e.y - y) < e.r + SHIP_R + 0.4) d += 25;
  }
  return d;
}

function aimBias(w: World, x: number, y: number): number {
  let best = 0;
  for (const e of w.enemies) {
    if (e.hp <= 0 || e.z < 8 || e.z > 60) continue;
    best = Math.max(best, 1 / (1 + Math.hypot(e.x - x, e.y - y)));
  }
  if (w.boss && w.boss.hp > 0) best = Math.max(best, 1 / (1 + Math.hypot(w.boss.x - x, w.boss.y - y)));
  return best;
}

let tick = 0;

/** Starts the bot's think timer over, so two runs of one seed match. */
export function resetBot(): void {
  tick = 0;
}

export function botInput(w: World): void {
  if (tick++ % skill.every !== 0) return;
  let bx = w.x;
  let by = w.y;
  let bs = Infinity;
  for (const [dx, dy] of SPOTS) {
    const x = w.x + dx;
    const y = w.y + dy;
    const s = danger(w, x, y) - aimBias(w, x, y) * 1.5 + Math.hypot(dx, dy) * 0.05 + Math.hypot(x, y) * 0.03;
    if (s < bs) {
      bs = s;
      bx = x;
      by = y;
    }
  }
  w.input.tx = bx;
  w.input.ty = by;
  w.input.od = w.od >= 100 && (w.bullets.length > 25 || (!!w.boss && w.boss.hp > 0) || w.hp < w.st.maxHp * 0.4);
}

function rank(c: Carry, card: Card): number {
  if (card.kind === "evo") return 10;
  if (card.kind === "repair") return c.hp < calcStats(c).maxHp * 0.45 ? 9 : 0;
  if (card.kind === "weapon") return card.lv > 1 ? 4 + card.lv * 0.2 : 3.6;
  if (card.kind === "module") return card.lv > 1 ? 3 : 3.2;
  return 0.5;
}

/** The hangar, as a bot would play it, through the same seeded offers a player sees. */
export function hangar(c: Carry, cores: number): void {
  const h = openHangar(c, cores);
  if (h.step === "won") goEndless(c, h);
  for (let guard = 0; guard < 20 && h.step !== "shop"; guard++) {
    if (h.step === "mod") pickMod(c, h, h.mods[0] ?? null);
    else if (h.step === "cards") {
      const best = h.cards.reduce((a, b) => (rank(c, b) > rank(c, a) ? b : a));
      pickCard(c, h, h.cards.indexOf(best));
    }
  }
  for (let guard = 0; guard < 8; guard++) {
    if (h.step === "cards") {
      const best = h.cards.reduce((a, b) => (rank(c, b) > rank(c, a) ? b : a));
      pickCard(c, h, h.cards.indexOf(best));
      continue;
    }
    const items = shop(c, h);
    const want = c.hp < maxHp(c) * 0.6 ? items.find((x) => x.id === "repair") : items.find((x) => x.id === "pick");
    if (!want || want.cost > c.scrap || !buy(c, h, want.id)) break;
  }
  launch(c);
}

export function playRun(ship: ShipId, diff: number, seed: number, lastSector = 16): RunResult {
  resetBot();
  let c = newCarry("run", seed, ship, diff);
  const bossT: number[] = [];
  let hits = 0;
  let taken = 0;
  let w = newWorld(c);
  for (;;) {
    w = newWorld(c);
    const dt = 1 / 60;
    let t = 0;
    let bossStart = -1;
    while (w.phase !== "done" && w.phase !== "dead" && t < 400) {
      botInput(w);
      step(w, dt);
      for (const f of w.fx) if (f.k === "hurt") {
        hits++;
        taken += f.n;
      }
      w.fx.length = 0;
      if (w.boss && bossStart < 0) bossStart = t;
      t += dt;
    }
    if (bossStart >= 0) bossT.push(Math.round(t - bossStart));
    if (w.phase !== "done") break;
    c = carryOf(w);
    if (c.sector >= lastSector) {
      return { sector: c.sector, won: true, alive: true, score: c.score, kills: c.run.kills, grazes: c.run.grazes, evolved: c.evo.length, hp: c.hp, bossT, hits, taken };
    }
    hangar(c, w.cores);
  }
  return { sector: w.sector, won: false, alive: w.phase !== "dead", score: Math.round(w.score), kills: w.run.kills, grazes: w.run.grazes, evolved: w.evo.length, hp: Math.round(w.hp), bossT, hits, taken };
}
