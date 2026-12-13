import { ACTS, ITEMS, MONS, RELICS, type MonKind } from "./content";
import { GH, GW, actIndex, type Ev, type Pt, type Run } from "./state";
import { MON_COLOR } from "./art";
import { glowSprite } from "../core/fx";

/**
 * Deepwell's effects: what every rule event looks like on the board. Monsters
 * lunge into their swings, archers loose arrows, mages call lightning, bosses
 * send shockwaves; the hero's hits slash, items burst. Effects only keep the
 * loop awake while they run, except the idle breathing during play.
 */

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  /** Large text, for a hit on the hero. */
  big?: boolean;
}
interface Part {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  /** Gravity in tiles per second squared; negative floats up. */
  g: number;
  size: number;
  glow?: boolean;
}
interface Flash {
  x: number;
  y: number;
  color: string;
  life: number;
}
/** A crescent swing across one tile. */
interface Slash {
  x: number;
  y: number;
  ang: number;
  color: string;
  life: number;
  max: number;
  size: number;
}
/** Something that travels from one tile to another: an arrow, an orb, or a beam that is there at once. */
interface Bolt {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  life: number;
  max: number;
  kind: "arrow" | "orb" | "beam" | "sky";
}
interface Ring {
  x: number;
  y: number;
  /** Final radius in tiles. */
  r: number;
  color: string;
  life: number;
  max: number;
  width: number;
}
interface Vis {
  x: number;
  y: number;
  hit: number;
  /** Lunge direction and time left, for a monster's swing. */
  lx: number;
  ly: number;
  lt: number;
  /** Knockback offset in tiles; it springs back. */
  kx: number;
  ky: number;
}

export const LUNGE = 0.2;

export const fx = {
  shake: 0,
  hurt: 0,
  floaters: [] as Floater[],
  parts: [] as Part[],
  flashes: [] as Flash[],
  slashes: [] as Slash[],
  bolts: [] as Bolt[],
  rings: [] as Ring[],
  /** Effects waiting for their moment, such as the impact after a wind-up. */
  later: [] as { t: number; fn: () => void }[],
  vis: new Map<number, Vis>(),
  px: -1,
  py: -1,
  lunge: { dx: 0, dy: 0, t: 0 },
  /** Hero recoil from a hit, in tiles. */
  kx: 0,
  ky: 0,
  /** Hit-stop: everything holds still for a beat on a heavy blow. */
  stop: 0,
  /** A full-screen tint, for frost and storms. */
  screen: { color: "#fff", life: 0, max: 1 },
  /** Running clock for idle breathing. */
  t: 0,
  /** 1 when the hero faces right, -1 when left. */
  face: 1,
  /** Dying monsters; `wait` keeps one standing until the blow that kills it lands. */
  pops: [] as { x: number; y: number; kind: MonKind; elite: boolean; life: number; wait: number }[],
  /** Counts fed turns, so a blow that lands late never jolts the hero after a later step. */
  turn: 0,
};

const vis0 = (x: number, y: number): Vis => ({ x, y, hit: 0, lx: 0, ly: 0, lt: 0, kx: 0, ky: 0 });

export function resetFx(r: Run): void {
  fx.floaters.length = fx.parts.length = fx.flashes.length = fx.pops.length = 0;
  fx.slashes.length = fx.bolts.length = fx.rings.length = fx.later.length = 0;
  fx.vis.clear();
  fx.px = r.p.x;
  fx.py = r.p.y;
  fx.shake = fx.hurt = fx.stop = fx.kx = fx.ky = fx.screen.life = 0;
  for (const m of r.mons) fx.vis.set(m.id, vis0(m.x, m.y));
}

const later = (t: number, fn: () => void) => (t > 0 ? fx.later.push({ t, fn }) : fn());

/** Seconds until every queued effect has played, counting any hit-stop that holds them back. */
export function fxPending(): number {
  let t = 0;
  for (const l of fx.later) t = Math.max(t, l.t);
  // A blow that has not landed yet may still start a boss's hit-stop and defeat burst.
  return t > 0 ? t + fx.stop + 0.25 : fx.stop;
}

function burst(x: number, y: number, n: number, color: string, speed = 3, o: { g?: number; glow?: boolean; size?: number; life?: number } = {}): void {
  for (let i = 0; i < n; i++) {
    if (fx.parts.length > 260) fx.parts.shift();
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random());
    const g = o.g ?? 6;
    fx.parts.push({
      x: x + 0.5,
      y: y + 0.5,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - (g > 0 ? 1.5 : 0),
      life: (o.life ?? 0.5) + Math.random() * 0.3,
      color,
      g,
      size: (o.size ?? 1) * (0.7 + Math.random() * 0.6),
      glow: o.glow,
    });
  }
}

/** Soft motes that drift up from a tile: healing, souls, sparkle. */
function rise(x: number, y: number, n: number, color: string): void {
  for (let i = 0; i < n; i++) {
    if (fx.parts.length > 260) fx.parts.shift();
    fx.parts.push({ x: x + 0.2 + Math.random() * 0.6, y: y + 0.5 + Math.random() * 0.4, vx: (Math.random() - 0.5) * 0.6, vy: -0.8 - Math.random() * 1.2, life: 0.6 + Math.random() * 0.5, color, g: -0.4, size: 1.2, glow: true });
  }
}

function float(x: number, y: number, text: string, color: string, big = false): void {
  fx.floaters.push({ x: x + 0.5, y: y + 0.3, text, color, life: 0.9, big });
}

const slash = (x: number, y: number, ang: number, color: string, size = 1, max = 0.22) => fx.slashes.push({ x, y, ang, color, life: max, max, size });
const ring = (x: number, y: number, r: number, color: string, max = 0.45, width = 3) => {
  // Expanding rings are pure motion; with reduced motion the tile flashes and numbers carry the cue.
  if (!calm()) fx.rings.push({ x, y, r, color, life: max, max, width });
};
const bolt = (kind: Bolt["kind"], x0: number, y0: number, x1: number, y1: number, color: string, max: number) => fx.bolts.push({ kind, x0, y0, x1, y1, color, life: max, max });
/** Lights one tile; a blast at the edge of the board lights nothing past it. */
const flash = (x: number, y: number, color: string, life = 0.35) => {
  if (x >= 0 && y >= 0 && x < GW && y < GH) fx.flashes.push({ x, y, color, life });
};
const screen = (color: string, max: number) => (fx.screen = { color, life: max, max });

/** How long a monster's swing takes to land, by the way it attacks. */
function windup(kind: MonKind): number {
  if (kind === "archer") return 0.16;
  if (kind === "mage" || kind === "spore" || kind === "sporemother" || kind === "serpent" || kind === "heart") return 0.12;
  return 0.08;
}

/** When a blow reaches a tile `d` tiles from the attacker: waves and bursts spread outward. */
function arrive(kind: MonKind, d: number): number {
  const per = kind === "serpent" ? 0.05 : kind === "spore" || kind === "sporemother" || kind === "heart" ? 0.04 : kind === "mage" ? 0.02 : 0;
  return windup(kind) + d * per;
}

/** When a charging monster, rushing at the speed its sprite eases across the board, reaches a tile `d` tiles away. */
const rush = (d: number) => Math.min(0.22, 0.05 + d * 0.035);

/** The look of one monster attack: a lunge, then the blow on each tile it covers. */
function attack(r: Run, id: number, x: number, y: number, kind: MonKind, tiles: Pt[], charge: boolean): void {
  const v = fx.vis.get(id);
  const col = MON_COLOR[kind];
  const first = tiles.find(([a, b]) => a === r.p.x && b === r.p.y) ?? tiles[0];
  const dx = first ? Math.sign(first[0] - x) : 0;
  const dy = first ? Math.sign(first[1] - y) : 0;
  const ang = Math.atan2(dy, dx);
  const land = windup(kind);
  if (v && !charge && !calm()) {
    v.lx = dx;
    v.ly = dy;
    v.lt = LUNGE;
  }
  const dist = (a: Pt) => Math.hypot(a[0] - x, a[1] - y);
  if (charge) {
    // A charge kicks up dust along the whole run.
    tiles.forEach((t, i) => later(i * 0.035, () => burst(t[0], t[1], 4, "#8a7a66", 1.6, { size: 1.3 })));
    // The blow lands where the rush ends: on the hero it caught, or on the tile where it stopped short.
    const end = tiles[tiles.length - 1];
    if (end) later(rush(dist(end)), () => slash(end[0], end[1], ang, "#ffd0a0", 1.3));
    fx.shake = Math.max(fx.shake, 5);
    return;
  }
  if (kind === "archer") {
    const end = tiles.find(([a, b]) => a === r.p.x && b === r.p.y) ?? tiles[tiles.length - 1]!;
    bolt("arrow", x, y, end[0], end[1], "#f3ead8", land);
    later(land, () => burst(end[0], end[1], 5, "#c9a46b", 2));
    return;
  }
  if (kind === "mage") {
    for (const t of tiles)
      later(arrive(kind, dist(t)), () => {
        bolt("sky", t[0], t[1] - 2.2, t[0], t[1], "#cfe8ff", 0.22);
        flash(t[0], t[1], "#cfe8ff", 0.3);
        burst(t[0], t[1], 4, "#e6f3ff", 2.5, { glow: true });
      });
    ring(x, y, 0.7, "#b58ee8", 0.3, 2);
    return;
  }
  if (kind === "spore" || kind === "sporemother") {
    ring(x, y, kind === "spore" ? 0.8 : 1.6, "#9fd07a", 0.4, 3);
    for (const t of tiles)
      later(arrive(kind, dist(t)), () => {
        burst(t[0], t[1], 5, "#a6d98a", 1.2, { g: -1, size: 2, life: 0.6 });
        flash(t[0], t[1], "#7ccf6a", 0.3);
      });
    return;
  }
  if (kind === "serpent") {
    for (const t of tiles)
      later(arrive(kind, dist(t)), () => {
        flash(t[0], t[1], "#58c7e6", 0.35);
        burst(t[0], t[1], 4, "#bfefff", 2.4, { size: 1.1 });
      });
    fx.shake = Math.max(fx.shake, 4);
    return;
  }
  if (kind === "heart") {
    ring(x, y, 2.4, "#e86a7a", 0.55, 4);
    for (const t of tiles)
      later(arrive(kind, dist(t)), () => {
        flash(t[0], t[1], "#e86a7a", 0.35);
        burst(t[0], t[1], 3, "#ffb3c0", 2, { glow: true });
      });
    fx.shake = Math.max(fx.shake, 6);
    return;
  }
  const heavy = kind === "brute" || !!MONS[kind].boss;
  later(land, () => {
    for (const t of tiles) {
      const a = t[0] === x && t[1] === y ? ang : Math.atan2(t[1] - y, t[0] - x);
      slash(t[0], t[1], a, heavy ? "#ffd0a0" : col, heavy ? 1.25 : 1);
    }
    if (heavy) {
      ring(x, y, 1.6, "#d9c0a0", 0.35, 4);
      for (const t of tiles) burst(t[0], t[1], 3, "#8a7a66", 2, { size: 1.4 });
      fx.shake = Math.max(fx.shake, 6);
    }
  });
}

/** Turns the rule events from one turn into effects. */
export function feed(r: Run, ev: Ev[]): void {
  // Blows on the hero land when the swing that caused them does: each attack event comes just before its outcome.
  let last: Extract<Ev, { t: "atk" }> | null = null;
  const hitAt = (x: number, y: number) => {
    if (!last) return 0;
    const d = Math.hypot(x - last.x, y - last.y);
    return last.charge ? rush(d) : arrive(last.kind, d);
  };
  // What a blow on the hero sets off (Thorns striking back, a kill, a rebirth) shows after that blow lands.
  let lag = 0;
  const lagAt = (x: number, y: number) => (last && x === last.x && y === last.y ? lag : 0);
  const turn = ++fx.turn;
  // A new turn plays out whatever the last one still had queued, so rapid play never leaves blows unshown.
  if (fx.later.length) {
    const due = fx.later.map((l) => l.fn);
    fx.later.length = 0;
    for (const p of fx.pops) p.wait = 0;
    for (const fn of due) fn();
  }
  // Deaths that follow a delayed killing blow (a Heart's minions after the Heart) wait with it.
  let dieLag = 0;
  // Spark and Storm draw a beam from the hero to everything they zap.
  const storm = ev.some((e) => e.t === "use" && e.item === "storm");
  const beam = storm ? "#cfe8ff" : r.hero === "mystic" && ev.some((e) => e.t === "skill") ? "#d9c8ff" : "";
  for (const e of ev) {
    if (e.t === "atk") {
      attack(r, e.id, e.x, e.y, e.kind, e.tiles, !!e.charge);
      last = e;
      lag = dieLag = 0;
    } else if (e.t === "dmg") {
      if (e.who === "p") {
        const { x, y, n } = e;
        lag = hitAt(x, y);
        later(lag, () => {
          float(x, y, `-${n}`, "#ff6b6b", true);
          fx.shake = Math.min(12, fx.shake + 4 + n);
          fx.hurt = 0.4;
          fx.stop = Math.max(fx.stop, 0.05 + n * 0.01);
          // The hero has moved on if another turn came first; the jolt would land on a safe tile.
          if (fx.turn === turn && !calm()) {
            fx.kx = (Math.random() - 0.5) * 0.25;
            fx.ky = (Math.random() - 0.5) * 0.25;
          }
          burst(x, y, 6 + n * 2, "#e2384b", 3);
        });
      } else {
        const { x, y, n } = e;
        const m = r.mons.find((o) => o.x === x && o.y === y);
        const dx = x - r.p.x;
        const dy = y - r.p.y;
        const d = Math.hypot(dx, dy) || 1;
        later(lagAt(x, y), () => {
          float(x, y, `-${n}`, "#fff4e6");
          const v = m ? fx.vis.get(m.id) : null;
          if (v) {
            v.hit = 0.18;
            if (!calm()) {
              v.kx += (dx / d) * 0.14;
              v.ky += (dy / d) * 0.14;
            }
          }
          slash(x, y, Math.atan2(dy, dx) + Math.PI / 2, "#fff4e6", 1);
          burst(x, y, 5, "#fff4e6", 2.4);
          if (n >= 3) fx.stop = Math.max(fx.stop, 0.04);
        });
      }
    } else if (e.t === "block") {
      const { x, y } = e;
      lag = hitAt(x, y);
      later(lag, () => {
        float(x, y, "blocked", "#9fd0ff");
        ring(x, y, 0.6, "#9fd0ff", 0.35, 4);
        burst(x, y, 8, "#cfe8ff", 3, { glow: true });
      });
    } else if (e.t === "die") {
      const { x, y, kind } = e;
      const elite = !!e.elite;
      const wait = lagAt(x, y) || dieLag;
      dieLag = wait;
      // The monster has left the board already; its sprite stands in until the blow lands.
      if (fx.pops.length < 12) fx.pops.push({ x, y, kind, elite, life: 0.32, wait });
      later(wait, () => {
        const boss = !!MONS[kind].boss;
        burst(x, y, elite ? 22 : 14, elite ? "#f2c35c" : MON_COLOR[kind], 4);
        ring(x, y, boss ? 2.5 : 0.9, elite || boss ? "#f2c35c" : "#fff4e6", boss ? 0.7 : 0.35, boss ? 5 : 3);
        if (!MONS[kind].prop) rise(x, y, boss ? 16 : 5, "#d9d0ff");
        if (boss) {
          fx.shake = 14;
          fx.stop = 0.18;
          screen("#fff4e6", 0.5);
        }
      });
    } else if (e.t === "boom") {
      last = null;
      lag = dieLag = 0;
      for (let y = e.y - 1; y <= e.y + 1; y++) for (let x = e.x - 1; x <= e.x + 1; x++) flash(x, y, e.keg ? "#ffd36b" : "#ff9a4b", e.keg ? 0.6 : 0.45);
      burst(e.x, e.y, e.keg ? 28 : 18, "#ffb36b", e.keg ? 6 : 5, { glow: true });
      burst(e.x, e.y, e.keg ? 12 : 6, "#5a4030", 3, { g: -0.8, size: 2.2, life: 0.8 });
      ring(e.x, e.y, 1.7, "#ffd36b", 0.4, 5);
      fx.shake = Math.min(14, fx.shake + (e.keg ? 9 : 7));
      fx.stop = Math.max(fx.stop, 0.06);
    } else if (e.t === "lit") {
      float(e.x, e.y, "Hiss!", "#ffb36b");
      burst(e.x, e.y - 0.3, 6, "#ffd36b", 2, { glow: true });
    } else if (e.t === "wake") {
      float(e.x, e.y, "It bites!", "#e86a7a");
      flash(e.x, e.y, "#e86a7a", 0.5);
      ring(e.x, e.y, 0.8, "#e86a7a", 0.4, 3);
      fx.shake = Math.max(fx.shake, 4);
    } else if (e.t === "spring") {
      burst(e.x, e.y, 16, "#9fe8ff", 3, { glow: true });
      flash(e.x, e.y, "#58c7e6", 0.6);
      ring(e.x, e.y, 0.9, "#9fe8ff", 0.5, 3);
    } else if (e.t === "whirl") {
      // The spin stays where it happened, even if the next step comes before its last slash.
      const { x, y } = r.p;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        later(i * 0.025, () => slash(x + Math.round(Math.cos(a) * 1.4), y + Math.round(Math.sin(a) * 1.4), a + Math.PI / 2, "#efe6d2", 1.1));
      }
      ring(r.p.x, r.p.y, 1.5, "#e58f6b", 0.35, 5);
      burst(r.p.x, r.p.y, 12, "#efe6d2", 5);
    } else if (e.t === "zap") {
      flash(e.x, e.y, "#cfe8ff", 0.4);
      burst(e.x, e.y, 6, "#cfe8ff", 3, { glow: true });
      if (beam) bolt("beam", r.p.x, r.p.y, e.x, e.y, beam, 0.25);
    } else if (e.t === "coin") {
      const { x, y, n } = e;
      later(lagAt(x, y), () => {
        float(x, y, `+${n}`, "#f2c35c");
        rise(x, y, 5, "#f2c35c");
      });
    } else if (e.t === "item") {
      float(r.p.x, r.p.y, ITEMS[e.item].name, "#e7d7ff");
      rise(r.p.x, r.p.y, 6, "#e7d7ff");
    } else if (e.t === "relic") {
      float(r.p.x, r.p.y, RELICS.find((x) => x.id === e.id)?.name ?? "Relic", "#f2c35c");
      ring(r.p.x, r.p.y, 1.2, "#f2c35c", 0.6, 4);
      rise(r.p.x, r.p.y, 12, "#f2c35c");
    } else if (e.t === "heal") {
      float(r.p.x, r.p.y, `+${e.n}`, "#8fe08b");
      rise(r.p.x, r.p.y, 10, "#8fe08b");
      ring(r.p.x, r.p.y, 0.7, "#8fe08b", 0.4, 2);
    } else if (e.t === "spawn" || e.t === "rise") {
      burst(e.x, e.y, 10, e.t === "rise" ? "#ece4d2" : "#b58ee8", 2.5);
      flash(e.x, e.y, "#b58ee8", 0.35);
      ring(e.x, e.y, 0.6, e.t === "rise" ? "#ece4d2" : "#b58ee8", 0.35, 2);
    } else if (e.t === "warp") {
      // A wraith vanishes in smoke and steps out of more smoke.
      const v = fx.vis.get(e.id);
      const m = r.mons.find((o) => o.id === e.id);
      burst(e.x, e.y, 10, "#6a5a8a", 2, { g: -1, size: 2, life: 0.6 });
      if (m) {
        if (v) {
          v.x = m.x;
          v.y = m.y;
        }
        burst(m.x, m.y, 10, "#8b6fb8", 2, { g: -1, size: 2, life: 0.6 });
        ring(m.x, m.y, 0.7, "#b58ee8", 0.35, 3);
      }
    } else if (e.t === "stairs") {
      flash(e.x, e.y, ACTS[actIndex(r.depth)]!.accent, 0.8);
      ring(e.x, e.y, 1, ACTS[actIndex(r.depth)]!.accent, 0.7, 3);
    } else if (e.t === "phoenix") {
      const { x, y } = r.p;
      later(lag, () => {
        burst(x, y, 30, "#ffb36b", 5, { glow: true });
        rise(x, y, 16, "#ffd36b");
        ring(x, y, 2, "#ffb36b", 0.7, 5);
        screen("#ffb36b", 0.6);
        float(x, y, "Reborn!", "#ffb36b");
      });
    } else if (e.t === "crack") {
      flash(e.x, e.y, "#f2c35c", 0.5);
      burst(e.x, e.y, 5, "#8a8a94", 2);
    } else if (e.t === "bump") fx.shake = Math.max(fx.shake, 2);
    else if (e.t === "use") {
      const it = e.item;
      if (it === "storm") {
        screen("#cfe8ff", 0.3);
        bolt("beam", r.p.x, r.p.y, -0.5, r.p.y, "#cfe8ff", 0.3);
        bolt("beam", r.p.x, r.p.y, GW - 0.5, r.p.y, "#cfe8ff", 0.3);
        bolt("beam", r.p.x, r.p.y, r.p.x, -0.5, "#cfe8ff", 0.3);
        bolt("beam", r.p.x, r.p.y, r.p.x, GH - 0.5, "#cfe8ff", 0.3);
      } else if (it === "freeze") {
        screen("#9fe0ff", 0.5);
        ring(r.p.x, r.p.y, 4, "#cfefff", 0.6, 4);
        for (const m of r.mons) {
          burst(m.x, m.y, 8, "#e6f7ff", 2.2, { glow: true, g: 2 });
          flash(m.x, m.y, "#9fe0ff", 0.5);
        }
      } else if (it === "ward") {
        ring(r.p.x, r.p.y, 0.6, "#9fd0ff", 0.4, 4);
        const { x, y } = r.p;
        later(0.12, () => ring(x, y, 0.9, "#9fd0ff", 0.4, 2));
        burst(r.p.x, r.p.y, 10, "#cfe8ff", 2, { glow: true });
      } else if (it === "blink") {
        burst(fx.px, fx.py, 14, "#b58ee8", 2.5, { g: -1, size: 1.8, life: 0.6 });
        fx.px = r.p.x;
        fx.py = r.p.y;
        burst(r.p.x, r.p.y, 14, "#d9c8ff", 2.5, { glow: true });
        ring(r.p.x, r.p.y, 0.8, "#b58ee8", 0.4, 3);
      } else if (it === "elixir") {
        ring(r.p.x, r.p.y, 1, "#f2c35c", 0.5, 3);
        rise(r.p.x, r.p.y, 10, "#ffd36b");
      } else if (it === "potion") burst(r.p.x, r.p.y, 8, "#e86a7a", 2, { glow: true });
    } else if (e.t === "skill") {
      if (r.hero === "knight") {
        ring(r.p.x, r.p.y, 0.55, "#9fd0ff", 0.4, 5);
        burst(r.p.x, r.p.y, 12, "#cfe8ff", 3, { glow: true });
      } else if (r.hero === "rogue") {
        // Afterimages along the dash.
        const n = 6;
        for (let i = 0; i < n; i++) {
          const x = fx.px + ((r.p.x - fx.px) * i) / n;
          const y = fx.py + ((r.p.y - fx.py) * i) / n;
          burst(x, y, 3, "#8fd18b", 0.8, { glow: true, g: 0, life: 0.35 });
        }
      }
    }
  }
}

const calmQ = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
/** The player asked for less motion: warnings hold still and nothing breathes between turns. */
export const calm = (): boolean => !!calmQ?.matches;
/** Calls `fn` when the player changes the reduced-motion setting, so idle motion can resume. */
export function onCalmChange(fn: () => void): void {
  calmQ?.addEventListener?.("change", fn);
}

/**
 * Advances effects; true while anything still moves. While `idle` (the board is in view and
 * the player has not asked for less motion), a run in play also keeps breathing.
 */
export function tick(dt: number, r: Run | null, idle = false): boolean {
  fx.t += dt;
  // Hit-stop freezes the effects, never the board: a turn played during it still shows where everyone stands.
  const frozen = fx.stop > 0;
  if (frozen) fx.stop = Math.max(0, fx.stop - dt);
  const k = Math.min(1, dt * 16);
  const step = frozen ? 0 : dt;
  let busy = frozen;
  // Effects due on the same frame run in the order they were queued, so a later cue paints on top.
  const due: (() => void)[] = [];
  fx.later = fx.later.filter((l) => {
    l.t -= step;
    if (l.t > 0) return true;
    due.push(l.fn);
    return false;
  });
  for (const fn of due) fn();
  if (r) {
    const dx = r.p.x - fx.px;
    const dy = r.p.y - fx.py;
    if (Math.abs(dx) > 0.05) fx.face = dx > 0 ? 1 : -1;
    if (Math.abs(dx) + Math.abs(dy) > 0.01) {
      fx.px += dx * k;
      fx.py += dy * k;
      busy = true;
    } else {
      fx.px = r.p.x;
      fx.py = r.p.y;
    }
    const alive = new Set<number>();
    for (const m of r.mons) {
      alive.add(m.id);
      let v = fx.vis.get(m.id);
      if (!v) {
        v = vis0(m.x, m.y);
        fx.vis.set(m.id, v);
      }
      const ex = m.x - v.x;
      const ey = m.y - v.y;
      if (Math.abs(ex) + Math.abs(ey) > 0.01) {
        v.x += ex * k;
        v.y += ey * k;
        busy = true;
      } else {
        v.x = m.x;
        v.y = m.y;
      }
      if (v.hit > 0) v.hit -= step;
      if (v.lt > 0) v.lt = Math.max(0, v.lt - step);
      v.kx *= 1 - k * 0.6;
      v.ky *= 1 - k * 0.6;
      if (Math.abs(v.kx) + Math.abs(v.ky) < 0.002) v.kx = v.ky = 0;
      if (v.hit > 0 || v.lt > 0 || v.kx || v.ky) busy = true;
    }
    for (const id of fx.vis.keys()) if (!alive.has(id)) fx.vis.delete(id);
    if (idle && r.phase === "play") busy = true;
  }
  fx.kx *= 1 - k * 0.5;
  fx.ky *= 1 - k * 0.5;
  for (let i = fx.pops.length - 1; i >= 0; i--) {
    const p = fx.pops[i]!;
    if (p.wait > 0) {
      p.wait = Math.max(0, p.wait - step);
      continue;
    }
    p.life -= step;
    if (fx.pops[i]!.life <= 0) fx.pops.splice(i, 1);
  }
  if (fx.lunge.t > 0) {
    if (Math.abs(fx.lunge.dx) > 0) fx.face = fx.lunge.dx > 0 ? 1 : -1;
    fx.lunge.t = Math.max(0, fx.lunge.t - step);
    busy = true;
  }
  if (fx.shake > 0) {
    fx.shake = Math.max(0, fx.shake - step * 40);
    busy = true;
  }
  if (fx.hurt > 0) {
    fx.hurt = Math.max(0, fx.hurt - step);
    busy = true;
  }
  if (fx.screen.life > 0) {
    fx.screen.life = Math.max(0, fx.screen.life - step);
    busy = true;
  }
  for (let i = fx.floaters.length - 1; i >= 0; i--) {
    const f = fx.floaters[i]!;
    f.life -= step;
    f.y -= step * 0.9;
    if (f.life <= 0) fx.floaters.splice(i, 1);
  }
  for (let i = fx.parts.length - 1; i >= 0; i--) {
    const p = fx.parts[i]!;
    p.life -= step;
    p.x += p.vx * step;
    p.y += p.vy * step;
    p.vy += step * p.g;
    if (p.g < 0) {
      p.vx *= 1 - step * 2;
    }
    if (p.life <= 0) fx.parts.splice(i, 1);
  }
  const fade = <T extends { life: number }>(list: T[]) => {
    for (let i = list.length - 1; i >= 0; i--) {
      list[i]!.life -= step;
      if (list[i]!.life <= 0) list.splice(i, 1);
    }
  };
  fade(fx.flashes);
  fade(fx.slashes);
  fade(fx.bolts);
  fade(fx.rings);
  return busy || fx.later.length > 0 || fx.pops.length > 0 || fx.floaters.length > 0 || fx.parts.length > 0 || fx.flashes.length > 0 || fx.slashes.length > 0 || fx.bolts.length > 0 || fx.rings.length > 0;
}

/** Where a monster's sprite sits this frame, beyond its tile: its lunge and its knockback, in tiles. */
export function monOffset(v: Vis): [number, number] {
  const lk = v.lt > 0 ? Math.sin((1 - v.lt / LUNGE) * Math.PI) * 0.32 : 0;
  return [v.lx * lk + v.kx, v.ly * lk + v.ky];
}

/** A jagged line, new each frame, so lightning crackles. */
function jag(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, amp: number): void {
  const n = 6;
  c.beginPath();
  c.moveTo(x0, y0);
  const nx = -(y1 - y0);
  const ny = x1 - x0;
  const len = Math.hypot(nx, ny) || 1;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const o = (Math.random() - 0.5) * amp;
    c.lineTo(x0 + (x1 - x0) * t + (nx / len) * o, y0 + (y1 - y0) * t + (ny / len) * o);
  }
  c.lineTo(x1, y1);
  c.stroke();
}

/**
 * Draws the effects that sit above the board and the units: tile flashes, swings,
 * shots, shockwaves, particles and floating numbers. `tx`/`ty` map a tile to pixels.
 */
export function drawFx(c: CanvasRenderingContext2D, T: number, tx: (x: number) => number, ty: (y: number) => number, font: string): void {
  for (const f of fx.flashes) {
    c.globalAlpha = Math.min(1, f.life * 2) * 0.6;
    c.fillStyle = f.color;
    c.fillRect(tx(f.x), ty(f.y), T, T);
  }
  c.globalAlpha = 1;
  c.lineCap = "round";
  c.globalCompositeOperation = "lighter";
  for (const r of fx.rings) {
    const k = 1 - r.life / r.max;
    c.globalAlpha = (1 - k) * 0.9;
    c.strokeStyle = r.color;
    c.lineWidth = r.width * (1 - k * 0.6);
    c.beginPath();
    c.arc(tx(r.x) + T / 2, ty(r.y) + T / 2, Math.max(1, T * r.r * (0.25 + 0.75 * Math.sqrt(k))), 0, Math.PI * 2);
    c.stroke();
  }
  for (const s of fx.slashes) {
    const k = 1 - s.life / s.max;
    const cx = tx(s.x) + T / 2;
    const cy = ty(s.y) + T / 2;
    const rad = T * 0.36 * s.size;
    // The swing sweeps across the tile and thins out as it goes.
    const a0 = s.ang - 1.3 + k * 0.9;
    const a1 = s.ang - 1.3 + Math.min(1, k * 2.2) * 2.6;
    c.globalAlpha = 1 - k * k;
    c.strokeStyle = s.color;
    c.lineWidth = Math.max(1.5, T * 0.09 * s.size * (1 - k));
    c.beginPath();
    c.arc(cx, cy, rad, a0, Math.max(a0 + 0.01, a1));
    c.stroke();
    c.lineWidth = Math.max(1, T * 0.03 * s.size);
    c.strokeStyle = "#ffffff";
    c.beginPath();
    c.arc(cx, cy, rad * 0.92, a0, Math.max(a0 + 0.01, a1));
    c.stroke();
  }
  for (const b of fx.bolts) {
    const k = 1 - b.life / b.max;
    const x0 = tx(b.x0) + T / 2;
    const y0 = ty(b.y0) + T / 2;
    const x1 = tx(b.x1) + T / 2;
    const y1 = ty(b.y1) + T / 2;
    c.strokeStyle = b.color;
    if (b.kind === "arrow" || b.kind === "orb") {
      const hx = x0 + (x1 - x0) * k;
      const hy = y0 + (y1 - y0) * k;
      const tk = Math.max(0, k - 0.25);
      const sx = x0 + (x1 - x0) * tk;
      const sy = y0 + (y1 - y0) * tk;
      c.globalAlpha = 0.5;
      c.lineWidth = Math.max(1, T * 0.04);
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(hx, hy);
      c.stroke();
      c.globalAlpha = 1;
      if (b.kind === "orb") c.drawImage(glowSprite(b.color), hx - T * 0.3, hy - T * 0.3, T * 0.6, T * 0.6);
      else {
        const a = Math.atan2(y1 - y0, x1 - x0);
        c.lineWidth = Math.max(1.5, T * 0.05);
        c.beginPath();
        c.moveTo(hx - Math.cos(a) * T * 0.3, hy - Math.sin(a) * T * 0.3);
        c.lineTo(hx, hy);
        c.lineTo(hx - Math.cos(a - 0.5) * T * 0.12, hy - Math.sin(a - 0.5) * T * 0.12);
        c.moveTo(hx, hy);
        c.lineTo(hx - Math.cos(a + 0.5) * T * 0.12, hy - Math.sin(a + 0.5) * T * 0.12);
        c.stroke();
      }
    } else {
      c.globalAlpha = 1 - k;
      c.lineWidth = Math.max(2, T * 0.08 * (1 - k));
      jag(c, x0, y0, x1, y1, T * 0.35);
      c.lineWidth = Math.max(1, T * 0.025);
      c.strokeStyle = "#ffffff";
      jag(c, x0, y0, x1, y1, T * 0.2);
    }
  }
  for (const p of fx.parts) {
    if (!p.glow) continue;
    c.globalAlpha = Math.min(1, p.life * 2);
    const s = T * 0.16 * p.size;
    c.drawImage(glowSprite(p.color), tx(p.x) - s / 2, ty(p.y) - s / 2, s, s);
  }
  c.globalCompositeOperation = "source-over";
  for (const p of fx.parts) {
    if (p.glow) continue;
    c.globalAlpha = Math.min(1, p.life * 2);
    c.fillStyle = p.color;
    const s = Math.max(2, T * 0.06 * p.size);
    c.fillRect(tx(p.x) - s / 2, ty(p.y) - s / 2, s, s);
  }
  c.globalAlpha = 1;
  c.textAlign = "center";
  c.textBaseline = "middle";
  for (const f of fx.floaters) {
    // Numbers pop in large and settle.
    const pop = 1 + Math.max(0, f.life - 0.75) * (f.big ? 4 : 2.5);
    c.font = `900 ${Math.round(T * (f.big ? 0.42 : 0.32) * pop)}px ${font}`;
    c.globalAlpha = Math.min(1, f.life * 2.2);
    c.lineWidth = 3;
    c.strokeStyle = "rgba(0,0,0,0.7)";
    c.strokeText(f.text, tx(f.x), ty(f.y));
    c.fillStyle = f.color;
    c.fillText(f.text, tx(f.x), ty(f.y));
  }
  c.globalAlpha = 1;
}

/** The full-screen tint and the red edge of a hit, drawn over the board. */
export function drawScreen(c: CanvasRenderingContext2D, w: number, h: number): void {
  if (fx.screen.life > 0) {
    c.globalAlpha = (fx.screen.life / fx.screen.max) * 0.18;
    c.fillStyle = fx.screen.color;
    c.fillRect(0, 0, w, h);
    c.globalAlpha = 1;
  }
  if (fx.hurt > 0) {
    const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7);
    g.addColorStop(0, "rgba(226,56,75,0)");
    g.addColorStop(1, `rgba(226,56,75,${fx.hurt})`);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }
}
