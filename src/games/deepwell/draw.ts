import { roundRect, shortNum, type View } from "../core/canvas";
import { ACTS, HEROES, ITEMS, MONS, OMENS, PERKS, RELICS, type ItemId } from "./content";
import { FOUNTAIN, GH, GW, SHRINE, WALL, abyssTier, actIndex, hidden, idx, monDmg, type Ev, type Mon, type Pt, type Run } from "./state";
import { abilityCd, abilityText, itemText, kegDmg } from "./logic";
import { glowSprite } from "../core/fx";
import { MON_COLOR, bonesSprite, featureSprite, heroSprite, itemIcon, lootSprite, monSprite, resetArt, tileSprite } from "./art";

/**
 * Drawing and effects for Deepwell. The board is a fixed 7 by 9 grid scaled
 * to the stage, with the HUD above it and the item bar below. Effects are
 * short-lived and only keep the loop awake while something is moving.
 */

export const L = { w: 1, h: 1, dpr: 1, T: 40, ox: 0, oy: 0, hudH: 58, barY: 0, btn: 48, gap: 6, bx: 0, side: 0 };

const FONT = "Nunito, system-ui, sans-serif";

export function layout(v: View, slots: number): void {
  L.w = v.w;
  L.h = v.h;
  L.dpr = v.dpr;
  L.hudH = 58;
  const barH = Math.max(62, Math.min(84, v.h * 0.1));
  L.T = Math.floor(Math.max(24, Math.min(84, (v.w - 8) / GW, (v.h - L.hudH - barH - 10) / GH)));
  L.ox = Math.round((v.w - L.T * GW) / 2);
  L.oy = Math.round(L.hudH + Math.max(0, (v.h - L.hudH - barH - L.T * GH) / 2));
  const n = slots + 2;
  // Every control must fit, even eight of them on a 320px phone.
  L.gap = v.w < 400 ? 4 : 6;
  L.btn = Math.floor(Math.max(26, Math.min(barH - 12, 64, (v.w - 8 - (n - 1) * L.gap) / n)));
  L.barY = Math.round(v.h - barH + (barH - L.btn) / 2);
  L.bx = Math.round((v.w - (n * L.btn + (n - 1) * L.gap)) / 2);
  L.side = v.w - L.T * GW >= 520 ? Math.min(260, (v.w - L.T * GW) / 2 - 24) : 0;
  resetArt(v.dpr);
}

// ---- Effects ----

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}
interface Part {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}
interface Flash {
  x: number;
  y: number;
  color: string;
  life: number;
}

export const fx = {
  shake: 0,
  hurt: 0,
  floaters: [] as Floater[],
  parts: [] as Part[],
  flashes: [] as Flash[],
  vis: new Map<number, { x: number; y: number; hit: number }>(),
  px: -1,
  py: -1,
  lunge: { dx: 0, dy: 0, t: 0 },
  /** Running clock for idle breathing. */
  t: 0,
  /** 1 when the hero faces right, -1 when left. */
  face: 1,
  pops: [] as { x: number; y: number; kind: Mon["kind"]; elite: boolean; life: number }[],
};

export function resetFx(r: Run): void {
  fx.floaters.length = fx.parts.length = fx.flashes.length = fx.pops.length = 0;
  fx.vis.clear();
  fx.px = r.p.x;
  fx.py = r.p.y;
  fx.shake = fx.hurt = 0;
  for (const m of r.mons) fx.vis.set(m.id, { x: m.x, y: m.y, hit: 0 });
}

function burst(x: number, y: number, n: number, color: string, speed = 3): void {
  for (let i = 0; i < n; i++) {
    if (fx.parts.length > 200) fx.parts.shift();
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random());
    fx.parts.push({ x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5, life: 0.5 + Math.random() * 0.3, color });
  }
}

function float(x: number, y: number, text: string, color: string): void {
  fx.floaters.push({ x: x + 0.5, y: y + 0.3, text, color, life: 0.9 });
}

/** Turns the rule events from one turn into effects. */
export function feed(r: Run, ev: Ev[]): void {
  for (const e of ev) {
    if (e.t === "dmg") {
      if (e.who === "p") {
        float(r.p.x, r.p.y, `-${e.n}`, "#ff6b6b");
        fx.shake = Math.min(10, fx.shake + 4 + e.n);
        fx.hurt = 0.35;
      } else {
        float(e.x, e.y, `-${e.n}`, "#fff4e6");
        const m = r.mons.find((o) => o.x === e.x && o.y === e.y);
        const v = m ? fx.vis.get(m.id) : null;
        if (v) v.hit = 0.18;
        burst(e.x, e.y, 4, "#fff4e6", 2);
      }
    } else if (e.t === "block") float(e.x, e.y, "blocked", "#9fd0ff");
    else if (e.t === "die") {
      burst(e.x, e.y, e.elite ? 22 : 14, e.elite ? "#f2c35c" : MON_COLOR[e.kind], 4);
      if (fx.pops.length < 12) fx.pops.push({ x: e.x, y: e.y, kind: e.kind, elite: !!e.elite, life: 0.32 });
      if (MONS[e.kind].boss) fx.shake = 14;
    } else if (e.t === "boom") {
      for (let y = e.y - 1; y <= e.y + 1; y++) for (let x = e.x - 1; x <= e.x + 1; x++) fx.flashes.push({ x, y, color: e.keg ? "#ffd36b" : "#ff9a4b", life: e.keg ? 0.6 : 0.45 });
      burst(e.x, e.y, e.keg ? 28 : 18, "#ffb36b", e.keg ? 6 : 5);
      if (e.keg) burst(e.x, e.y, 10, "#5a4030", 4);
      fx.shake = Math.min(14, fx.shake + (e.keg ? 9 : 7));
    } else if (e.t === "lit") {
      float(e.x, e.y, "Hiss!", "#ffb36b");
      burst(e.x, e.y - 0.3, 6, "#ffd36b", 2);
    } else if (e.t === "wake") {
      float(e.x, e.y, "It bites!", "#e86a7a");
      fx.flashes.push({ x: e.x, y: e.y, color: "#e86a7a", life: 0.5 });
      fx.shake = Math.max(fx.shake, 4);
    } else if (e.t === "spring") {
      burst(e.x, e.y, 16, "#9fe8ff", 3);
      fx.flashes.push({ x: e.x, y: e.y, color: "#58c7e6", life: 0.6 });
    } else if (e.t === "whirl") {
      for (let y = r.p.y - 1; y <= r.p.y + 1; y++) for (let x = r.p.x - 1; x <= r.p.x + 1; x++) if (x !== r.p.x || y !== r.p.y) fx.flashes.push({ x, y, color: "#e58f6b", life: 0.3 });
      burst(r.p.x, r.p.y, 12, "#efe6d2", 5);
    } else if (e.t === "zap") {
      fx.flashes.push({ x: e.x, y: e.y, color: "#cfe8ff", life: 0.4 });
      burst(e.x, e.y, 6, "#cfe8ff", 3);
    } else if (e.t === "coin") float(e.x, e.y, `+${e.n}`, "#f2c35c");
    else if (e.t === "item") float(r.p.x, r.p.y, ITEMS[e.item].name, "#e7d7ff");
    else if (e.t === "relic") float(r.p.x, r.p.y, RELICS.find((x) => x.id === e.id)?.name ?? "Relic", "#f2c35c");
    else if (e.t === "heal") float(r.p.x, r.p.y, `+${e.n}`, "#8fe08b");
    else if (e.t === "spawn" || e.t === "rise") {
      burst(e.x, e.y, 10, e.t === "rise" ? "#ece4d2" : "#b58ee8", 2.5);
      fx.flashes.push({ x: e.x, y: e.y, color: "#b58ee8", life: 0.35 });
    } else if (e.t === "stairs") fx.flashes.push({ x: e.x, y: e.y, color: ACTS[actIndex(r.depth)]!.accent, life: 0.8 });
    else if (e.t === "phoenix") {
      burst(r.p.x, r.p.y, 30, "#ffb36b", 5);
      float(r.p.x, r.p.y, "Reborn!", "#ffb36b");
    } else if (e.t === "crack") {
      fx.flashes.push({ x: e.x, y: e.y, color: "#f2c35c", life: 0.5 });
      burst(e.x, e.y, 5, "#8a8a94", 2);
    } else if (e.t === "bump") fx.shake = Math.max(fx.shake, 2);
  }
}

/** Advances effects; true while anything still moves. */
export function tick(dt: number, r: Run | null): boolean {
  let busy = false;
  const k = Math.min(1, dt * 16);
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
        v = { x: m.x, y: m.y, hit: 0 };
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
      if (v.hit > 0) {
        v.hit -= dt;
        busy = true;
      }
    }
    for (const id of fx.vis.keys()) if (!alive.has(id)) fx.vis.delete(id);
  }
  fx.t += dt;
  for (let i = fx.pops.length - 1; i >= 0; i--) {
    fx.pops[i]!.life -= dt;
    if (fx.pops[i]!.life <= 0) fx.pops.splice(i, 1);
  }
  if (fx.pops.length) busy = true;
  if (fx.lunge.t > 0) {
    if (Math.abs(fx.lunge.dx) > 0) fx.face = fx.lunge.dx > 0 ? 1 : -1;
    fx.lunge.t = Math.max(0, fx.lunge.t - dt);
    busy = true;
  }
  if (fx.shake > 0) {
    fx.shake = Math.max(0, fx.shake - dt * 40);
    busy = true;
  }
  if (fx.hurt > 0) {
    fx.hurt = Math.max(0, fx.hurt - dt);
    busy = true;
  }
  for (let i = fx.floaters.length - 1; i >= 0; i--) {
    const f = fx.floaters[i]!;
    f.life -= dt;
    f.y -= dt * 0.9;
    if (f.life <= 0) fx.floaters.splice(i, 1);
  }
  for (let i = fx.parts.length - 1; i >= 0; i--) {
    const p = fx.parts[i]!;
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += dt * 6;
    if (p.life <= 0) fx.parts.splice(i, 1);
  }
  for (let i = fx.flashes.length - 1; i >= 0; i--) {
    fx.flashes[i]!.life -= dt;
    if (fx.flashes[i]!.life <= 0) fx.flashes.splice(i, 1);
  }
  return busy || fx.floaters.length > 0 || fx.parts.length > 0 || fx.flashes.length > 0;
}

// ---- Danger map ----

export interface Danger {
  dmg: number[];
  /** Tiles a monster will move, blink or summon onto. */
  soft: number[];
}

/** Sums the damage every monster has telegraphed for its next turn, tile by tile. */
export function danger(r: Run): Danger {
  const dmg = new Array<number>(GW * GH).fill(0);
  const soft = new Array<number>(GW * GH).fill(0);
  if (r.frozen > 0) return { dmg, soft };
  const add = (pts: Pt[], n: number) => {
    for (const [x, y] of pts) if (x >= 0 && y >= 0 && x < GW && y < GH) dmg[idx(x, y)]! += n;
  };
  for (const m of r.mons) {
    const it = m.intent;
    if (it.t === "hit" || it.t === "charge") add(it.tiles, it.dmg);
    else if (it.t === "fuse" && it.n <= 1) {
      // With the Powder Horn a keg's blast spares you anywhere, so it marks no tile.
      if (MONS[m.kind].prop && r.relics.includes("keg")) continue;
      const pts: Pt[] = [];
      for (let y = m.y - 1; y <= m.y + 1; y++) for (let x = m.x - 1; x <= m.x + 1; x++) pts.push([x, y]);
      add(pts, it.dmg);
    } else if (it.t === "summon") for (const [x, y] of it.tiles) soft[idx(x, y)] = 2;
    else if (it.t === "move" || it.t === "blink") soft[idx(it.x, it.y)] = 1;
  }
  return { dmg, soft };
}

// ---- Board ----

export interface UiState {
  aim: boolean;
  info: Mon | null;
  hover: Pt | null;
  hint: string;
  /** The bar button whose tooltip is up: held on touch, hovered with a mouse. */
  tip: Tip | null;
}

const tx = (x: number) => L.ox + x * L.T;
const ty = (y: number) => L.oy + y * L.T;

function variant(r: Run, x: number, y: number): number {
  return ((x * 73856093) ^ (y * 19349663) ^ (r.depth * 83492791)) >>> 0;
}

export function draw(c: CanvasRenderingContext2D, r: Run | null, ui: UiState, frozenTint: boolean): void {
  c.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
  const act = r ? actIndex(r.depth) : 0;
  const a = ACTS[act]!;
  c.fillStyle = "#121016";
  c.fillRect(0, 0, L.w, L.h);
  if (!r) return;

  const sx = fx.shake ? (Math.random() - 0.5) * fx.shake : 0;
  const sy = fx.shake ? (Math.random() - 0.5) * fx.shake : 0;
  c.save();
  c.translate(sx, sy);
  const T = L.T;
  for (let y = 0; y < GH; y++)
    for (let x = 0; x < GW; x++) {
      const t = r.tiles[idx(x, y)]!;
      c.drawImage(tileSprite(act, t, t === WALL ? variant(r, x, y) % 2 : variant(r, x, y) % 4, T), tx(x), ty(y), T, T);
      if (t === FOUNTAIN || t === SHRINE) c.drawImage(featureSprite(t, T), tx(x), ty(y), T, T);
    }

  // Telegraphs: everything that will happen after your next step.
  const d: Danger = r.phase === "play" ? danger(r) : { dmg: new Array<number>(GW * GH).fill(0), soft: new Array<number>(GW * GH).fill(0) };
  c.font = `900 ${Math.round(T * 0.24)}px ${FONT}`;
  c.textAlign = "right";
  c.textBaseline = "top";
  for (let i = 0; i < GW * GH; i++) {
    const x = i % GW;
    const y = Math.floor(i / GW);
    if (d.dmg[i]! > 0) {
      c.fillStyle = "rgba(226,56,75,0.32)";
      c.fillRect(tx(x) + 1, ty(y) + 1, T - 2, T - 2);
      c.strokeStyle = "rgba(255,107,107,0.85)";
      c.lineWidth = 2;
      c.strokeRect(tx(x) + 2, ty(y) + 2, T - 4, T - 4);
      c.fillStyle = "#ffd0d0";
      c.fillText(String(d.dmg[i]), tx(x) + T - 4, ty(y) + 3);
    } else if (d.soft[i] === 2) {
      c.strokeStyle = "rgba(181,142,232,0.8)";
      c.setLineDash([4, 4]);
      c.lineWidth = 2;
      c.beginPath();
      c.arc(tx(x) + T / 2, ty(y) + T / 2, T * 0.32, 0, Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
    }
  }
  for (const m of r.mons) {
    const it = m.intent;
    if (it.t === "fuse" && it.n > 1) {
      c.strokeStyle = "rgba(255,154,75,0.75)";
      c.setLineDash([5, 4]);
      c.lineWidth = 2;
      c.strokeRect(tx(m.x - 1) + 3, ty(m.y - 1) + 3, T * 3 - 6, T * 3 - 6);
      c.setLineDash([]);
    } else if (it.t === "charge" && it.tiles.length) {
      const last = it.tiles[it.tiles.length - 1]!;
      arrow(c, tx(m.x) + T / 2, ty(m.y) + T / 2, tx(last[0]) + T / 2, ty(last[1]) + T / 2, "rgba(255,154,75,0.9)");
    }
  }

  for (const b of r.bones) {
    c.drawImage(bonesSprite(T), tx(b.x), ty(b.y), T, T);
    badge(c, tx(b.x) + T * 0.8, ty(b.y) + T * 0.24, String(Math.max(0, b.t)), "#d9d0bd", "#2a2520");
  }
  for (const l of r.loot) c.drawImage(lootSprite(l.kind, T), tx(l.x), ty(l.y), T, T);

  // Monsters breathe on their own beat; a hit flashes them white and squashes them.
  for (const m of r.mons) {
    const v = fx.vis.get(m.id) ?? { x: m.x, y: m.y, hit: 0 };
    // A sleeping mimic is drawn as the chest it pretends to be, with nothing to give it away.
    if (hidden(m)) {
      c.drawImage(lootSprite("chest", T), tx(v.x), ty(v.y), T, T);
      continue;
    }
    const prop = !!MONS[m.kind].prop;
    const boss = !!MONS[m.kind].boss;
    const big = boss ? 1.3 : 1;
    const S = Math.round(T * big);
    const lit = prop && m.intent.t === "fuse";
    const beat = prop ? (lit ? Math.sin(fx.t * 18) * 0.8 : 0) : Math.sin(fx.t * (m.kind === "bat" || m.kind === "ghost" ? 5 : 2.6) + m.id * 1.7);
    const fly = m.kind === "bat" || m.kind === "ghost" || m.kind === "wraith";
    const hitK = v.hit > 0 ? v.hit / 0.18 : 0;
    const sx = S * (1 + beat * 0.03 + hitK * 0.12);
    const sy = S * (1 - beat * 0.03 - hitK * 0.1);
    const px = tx(v.x) + (T - sx) / 2;
    const py = ty(v.y) + (T - S) / 2 + (S - sy) - (boss ? T * 0.1 : 0) + (fly ? beat * T * 0.05 - T * 0.04 : 0);
    if (boss || m.elite) {
      c.globalCompositeOperation = "lighter";
      c.globalAlpha = 0.3 + beat * 0.08;
      const g = S * 1.5;
      c.drawImage(glowSprite(m.elite ? "#f2c35c" : MON_COLOR[m.kind]), tx(v.x) + T / 2 - g / 2, ty(v.y) + T / 2 - g / 2, g, g);
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
    }
    c.drawImage(monSprite(m.kind, m.elite || lit, S, v.hit > 0.06, !prop && v.x > fx.px), px, py, sx, sy);
    if (frozenTint && r.frozen > 0) {
      c.fillStyle = "rgba(159,224,255,0.35)";
      roundRect(c, tx(v.x) + 3, ty(v.y) + 3, T - 6, T - 6, 6);
      c.fill();
    }
    if (!prop) hpPips(c, m, tx(v.x), ty(v.y) + T - 5, T);
    intentMark(c, m, tx(v.x), ty(v.y), T);
  }

  for (const p of fx.pops) {
    const k = 1 - p.life / 0.32;
    const S = Math.round(T * (1 + k * 0.5) * (MONS[p.kind].boss ? 1.3 : 1));
    c.globalAlpha = 1 - k;
    c.drawImage(monSprite(p.kind, p.elite, S, true), tx(p.x) + (T - S) / 2, ty(p.y) + (T - S) / 2, S, S);
  }
  c.globalAlpha = 1;

  // The hero.
  const h = HEROES.find((x) => x.id === r.hero)!;
  const lk = fx.lunge.t > 0 ? Math.sin((fx.lunge.t / 0.14) * Math.PI) * 0.3 : 0;
  const hx = tx(fx.px + fx.lunge.dx * lk);
  const hy = ty(fx.py + fx.lunge.dy * lk);
  if (d.dmg[idx(r.p.x, r.p.y)]! > 0) {
    c.strokeStyle = "#ff6b6b";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(hx + T / 2, hy + T / 2, T * 0.46, 0, Math.PI * 2);
    c.stroke();
  }
  if (r.p.guard || r.p.ward > 0) {
    c.strokeStyle = r.p.guard ? "rgba(159,208,255,0.95)" : "rgba(159,208,255,0.6)";
    c.lineWidth = r.p.guard ? 3 : 2;
    c.beginPath();
    c.arc(hx + T / 2, hy + T / 2, T * 0.42, 0, Math.PI * 2);
    c.stroke();
  }
  const hb = Math.sin(fx.t * 3) * 0.025;
  const step = Math.abs(fx.px - r.p.x) + Math.abs(fx.py - r.p.y);
  const hop = Math.min(1, step) * T * 0.12;
  c.drawImage(heroSprite(h.id, T, fx.face < 0), hx - (T * hb) / 2, hy - T * hb - hop, T * (1 + hb), T * (1 + hb));

  if (ui.aim) {
    for (const [dx, dy] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ] as const) {
      const ax = r.p.x + dx * 2;
      const ay = r.p.y + dy * 2;
      if (ax < 0 || ay < 0 || ax >= GW || ay >= GH) continue;
      c.fillStyle = "rgba(143,209,139,0.3)";
      c.fillRect(tx(ax) + 2, ty(ay) + 2, T - 4, T - 4);
      arrow(c, tx(r.p.x) + T / 2, ty(r.p.y) + T / 2, tx(ax) + T / 2, ty(ay) + T / 2, "#8fd18b");
    }
  }

  for (const f of fx.flashes) {
    c.globalAlpha = Math.min(1, f.life * 2) * 0.6;
    c.fillStyle = f.color;
    c.fillRect(tx(f.x), ty(f.y), T, T);
  }
  c.globalAlpha = 1;
  for (const p of fx.parts) {
    c.globalAlpha = Math.min(1, p.life * 2);
    c.fillStyle = p.color;
    const s = Math.max(2, T * 0.06);
    c.fillRect(tx(p.x) - s / 2, ty(p.y) - s / 2, s, s);
  }
  c.globalAlpha = 1;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = `900 ${Math.round(T * 0.32)}px ${FONT}`;
  for (const f of fx.floaters) {
    c.globalAlpha = Math.min(1, f.life * 2.2);
    c.lineWidth = 3;
    c.strokeStyle = "rgba(0,0,0,0.7)";
    c.strokeText(f.text, tx(f.x), ty(f.y));
    c.fillStyle = f.color;
    c.fillText(f.text, tx(f.x), ty(f.y));
  }
  c.globalAlpha = 1;
  c.restore();

  if (fx.hurt > 0) {
    const g = c.createRadialGradient(L.w / 2, L.h / 2, Math.min(L.w, L.h) * 0.3, L.w / 2, L.h / 2, Math.max(L.w, L.h) * 0.7);
    g.addColorStop(0, "rgba(226,56,75,0)");
    g.addColorStop(1, `rgba(226,56,75,${fx.hurt})`);
    c.fillStyle = g;
    c.fillRect(0, 0, L.w, L.h);
  }

  hud(c, r, a.accent);
  bar(c, r);
  if (L.side) side(c, r, ui);
  const card = pointed(r, ui);
  if (card && !L.side) infoCard(c, card, r);
  if (ui.hint && !(card && !L.side)) hintLine(c, ui.hint);
  if (ui.tip) tipCard(c, r, ui.tip);
}

function arrow(c: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string): void {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hl = L.T * 0.18;
  c.strokeStyle = color;
  c.fillStyle = color;
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(x1 + Math.cos(a) * L.T * 0.4, y1 + Math.sin(a) * L.T * 0.4);
  c.lineTo(x2 - Math.cos(a) * hl, y2 - Math.sin(a) * hl);
  c.stroke();
  c.beginPath();
  c.moveTo(x2, y2);
  c.lineTo(x2 - Math.cos(a - 0.5) * hl * 1.6, y2 - Math.sin(a - 0.5) * hl * 1.6);
  c.lineTo(x2 - Math.cos(a + 0.5) * hl * 1.6, y2 - Math.sin(a + 0.5) * hl * 1.6);
  c.closePath();
  c.fill();
}

function badge(c: CanvasRenderingContext2D, x: number, y: number, text: string, bg: string, fg: string): void {
  const r = Math.max(7, L.T * 0.16);
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = bg;
  c.fill();
  c.fillStyle = fg;
  c.font = `900 ${Math.round(r * 1.3)}px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, x, y + 0.5);
}

function hpPips(c: CanvasRenderingContext2D, m: Mon, x: number, y: number, T: number): void {
  if (MONS[m.kind].boss) return;
  const w = T * 0.7;
  const x0 = x + (T - w) / 2;
  if (m.max <= 8) {
    const g = 2;
    const pw = (w - g * (m.max - 1)) / m.max;
    for (let i = 0; i < m.max; i++) {
      c.fillStyle = i < m.hp ? "#ff6b6b" : "rgba(0,0,0,0.5)";
      c.fillRect(x0 + i * (pw + g), y, pw, 3);
    }
  } else {
    c.fillStyle = "rgba(0,0,0,0.5)";
    c.fillRect(x0, y, w, 3);
    c.fillStyle = "#ff6b6b";
    c.fillRect(x0, y, (w * Math.max(0, m.hp)) / m.max, 3);
  }
}

function intentMark(c: CanvasRenderingContext2D, m: Mon, x: number, y: number, T: number): void {
  const it = m.intent;
  if (it.t === "fuse") badge(c, x + T * 0.82, y + T * 0.2, String(it.n), "#ff9a4b", "#2a1408");
  else if (it.t === "rest" || m.cd > 0) {
    c.fillStyle = "#cfd6e2";
    c.font = `900 ${Math.round(T * 0.22)}px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("z", x + T * 0.84, y + T * 0.18);
  } else if (it.t === "move" || it.t === "blink") {
    const dx = Math.sign(it.x - m.x);
    const dy = Math.sign(it.y - m.y);
    if (it.t === "blink") {
      c.strokeStyle = "rgba(181,142,232,0.8)";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(tx(it.x) + T / 2, ty(it.y) + T / 2, T * 0.2, 0, Math.PI * 2);
      c.stroke();
      return;
    }
    const cx = x + T / 2 + dx * T * 0.42;
    const cy = y + T / 2 + dy * T * 0.42;
    c.fillStyle = "rgba(255,255,255,0.45)";
    c.beginPath();
    c.moveTo(cx + dx * 5, cy + dy * 5);
    c.lineTo(cx - dy * 4 - dx * 2, cy + dx * 4 - dy * 2);
    c.lineTo(cx + dy * 4 - dx * 2, cy - dx * 4 - dy * 2);
    c.closePath();
    c.fill();
  }
}

// ---- HUD, bar and side panels ----

function text(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "left", weight = 800): number {
  c.font = `${weight} ${size}px ${FONT}`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillStyle = color;
  c.fillText(s, x, y);
  return c.measureText(s).width;
}

function hud(c: CanvasRenderingContext2D, r: Run, accent: string): void {
  const p = r.p;
  const x0 = Math.max(10, L.ox);
  const x1 = Math.min(L.w - 10, L.ox + L.T * GW);
  const bw = Math.min(140, (x1 - x0) * 0.36);
  c.fillStyle = "rgba(0,0,0,0.45)";
  roundRect(c, x0, 9, bw, 16, 8);
  c.fill();
  c.fillStyle = p.hp * 3 <= p.max ? "#ff6b6b" : "#e2505f";
  roundRect(c, x0, 9, Math.max(8, (bw * Math.max(0, p.hp)) / p.max), 16, 8);
  c.fill();
  text(c, `${Math.max(0, p.hp)} / ${p.max}`, x0 + bw / 2, 17.5, 12, "#fff", "center", 900);
  let x = x0 + bw + 10;
  x += text(c, `⚔ ${p.atk}`, x, 17, 14, "#f3ead8") + 10;
  if (p.ward > 0) x += text(c, `◈ ${p.ward}`, x, 17, 14, "#9fd0ff") + 10;
  text(c, `● ${p.coins}`, x, 17, 14, "#f2c35c");
  text(c, shortNum(r.score), x1, 17, 17, "#fff4e6", "right", 900);

  const boss = r.mons.find((m) => MONS[m.kind].boss);
  const tier = abyssTier(r.depth);
  const where = r.abyss ? `Abyss ${r.depth}${tier ? ` · tier ${tier}` : ""}` : `Floor ${r.depth} · ${ACTS[actIndex(r.depth)]!.name}`;
  if (boss) {
    const w = text(c, MONS[boss.kind].name, x0, 41, 13, accent);
    const bx = x0 + w + 8;
    const bwid = Math.max(40, x1 - bx);
    c.fillStyle = "rgba(0,0,0,0.5)";
    roundRect(c, bx, 36, bwid, 10, 5);
    c.fill();
    c.fillStyle = "#ff6b6b";
    roundRect(c, bx, 36, Math.max(4, (bwid * boss.hp) / boss.max), 10, 5);
    c.fill();
  } else {
    const w = text(c, where, x0, 41, 13, accent);
    if (r.pressure > 0) {
      c.fillStyle = "rgba(255,107,107,0.2)";
      roundRect(c, x0 + w + 8, 33, 30, 16, 8);
      c.fill();
      text(c, `D${r.pressure}`, x0 + w + 23, 41.5, 11, "#ff9a9a", "center", 900);
    }
    if (r.frozen > 0) text(c, `Frozen ${r.frozen}`, x1, 41, 12, "#9fe0ff", "right");
    else if (r.omen) {
      // The floor's omen replaces the kill count: it changes how this floor plays.
      const name = OMENS[r.omen].name;
      c.font = `800 12px ${FONT}`;
      if (x0 + w + (r.pressure > 0 ? 38 : 0) + 10 + c.measureText(name).width <= x1) text(c, name, x1, 41, 12, "#f2c35c", "right", 800);
    } else {
      // The kill count is the first thing to go when a narrow board leaves no room beside the floor name.
      const kills = `${r.kills} kills`;
      c.font = `700 12px ${FONT}`;
      if (x0 + w + (r.pressure > 0 ? 38 : 0) + 10 + c.measureText(kills).width <= x1) text(c, kills, x1, 41, 12, "#a99f96", "right", 700);
    }
  }
}

export type Hit = { k: "tile"; x: number; y: number } | { k: "item"; i: number } | { k: "ability" } | { k: "wait" } | { k: "hud" } | null;

export type Tip = { k: "item"; i: number } | { k: "ability" } | { k: "wait" };

/** What a bar button does, for its tooltip. */
function tipText(r: Run, t: Tip): { title: string; side: string; body: string; foot: string } {
  if (t.k === "wait") return { title: "Wait", side: "", body: "Stand still for a turn. Monsters still act.", foot: "Tap, or press Space" };
  if (t.k === "ability") {
    const h = HEROES.find((x) => x.id === r.hero)!;
    const cd = r.p.cd;
    return {
      title: h.ability,
      side: cd > 0 ? `ready in ${cd}` : "ready",
      body: abilityText(r),
      foot: `Cooldown ${abilityCd(r)} turns · tap, or press Q`,
    };
  }
  const it = r.p.items[t.i];
  if (!it) return { title: "Empty slot", side: "", body: "Chests and the shop fill your item slots.", foot: "" };
  return { title: ITEMS[it].name, side: "", body: itemText(r, it), foot: `${r.relics.includes("echo") ? "Echo Charm may keep it" : "One use"} · tap, or press ${t.i + 1}` };
}

function tipSlot(t: Tip): number {
  return t.k === "wait" ? 0 : t.k === "ability" ? 1 : t.i + 2;
}

/** The tooltip over a held or hovered bar button, pointing down at it. */
function tipCard(c: CanvasRenderingContext2D, r: Run, t: Tip): void {
  const d = tipText(r, t);
  const b = L.btn;
  const sx = slotX(tipSlot(t));
  c.strokeStyle = "#f3ead8";
  c.lineWidth = 2;
  roundRect(c, sx - 1, L.barY - 1, b + 2, b + 2, 11);
  c.stroke();
  const w = Math.min(L.w - 16, 280);
  c.font = `600 13px ${FONT}`;
  const lines = wrap(c, d.body, w - 24);
  const item = t.k === "item" ? r.p.items[t.i] : undefined;
  const icon = item ? 30 : 0;
  const hgt = 34 + lines.length * 17 + (d.foot ? 20 : 0) + 6;
  const x = Math.max(8, Math.min(L.w - w - 8, sx + b / 2 - w / 2));
  const y = Math.max(L.hudH, L.barY - hgt - 12);
  c.fillStyle = "rgba(18,16,22,0.96)";
  roundRect(c, x, y, w, hgt, 10);
  c.fill();
  c.beginPath();
  const ax = Math.max(x + 14, Math.min(x + w - 14, sx + b / 2));
  c.moveTo(ax - 8, y + hgt);
  c.lineTo(ax, y + hgt + 8);
  c.lineTo(ax + 8, y + hgt);
  c.closePath();
  c.fill();
  c.strokeStyle = t.k === "ability" ? HEROES.find((x) => x.id === r.hero)!.color : "#5a5060";
  c.lineWidth = 1.5;
  roundRect(c, x + 0.75, y + 0.75, w - 1.5, hgt - 1.5, 10);
  c.stroke();
  if (item) c.drawImage(itemIcon(item, icon), x + 8, y + 3, icon, icon);
  text(c, d.title, x + 12 + (icon ? icon : 0), y + 18, 15, "#fff4e6", "left", 900);
  if (d.side) text(c, d.side, x + w - 12, y + 18, 12, r.p.cd > 0 ? "#cfc4b8" : "#9fe08a", "right", 800);
  lines.forEach((l, i) => text(c, l, x + 12, y + 40 + i * 17, 13, "#cfc4b8", "left", 600));
  if (d.foot) text(c, d.foot, x + 12, y + 40 + lines.length * 17 + 4, 11, "#8a8090", "left", 700);
}

function slotX(i: number): number {
  return L.bx + i * (L.btn + L.gap);
}

function bar(c: CanvasRenderingContext2D, r: Run): void {
  const b = L.btn;
  const y = L.barY;
  const p = r.p;
  // Wait button.
  c.fillStyle = "#2a2530";
  roundRect(c, slotX(0), y, b, b, 10);
  c.fill();
  text(c, "Wait", slotX(0) + b / 2, y + b / 2, Math.round(b * 0.24), "#cfc4b8", "center", 800);
  // Ability.
  const h = HEROES.find((x) => x.id === r.hero)!;
  const ready = p.cd <= 0;
  c.fillStyle = ready ? h.color : "#2a2530";
  roundRect(c, slotX(1), y, b, b, 10);
  c.fill();
  if (!ready) {
    const k = p.cd / Math.max(1, abilityCd(r));
    c.fillStyle = "rgba(255,255,255,0.12)";
    c.beginPath();
    c.moveTo(slotX(1) + b / 2, y + b / 2);
    c.arc(slotX(1) + b / 2, y + b / 2, b * 0.4, -Math.PI / 2, -Math.PI / 2 + (1 - k) * Math.PI * 2);
    c.closePath();
    c.fill();
  }
  text(c, h.ability, slotX(1) + b / 2, y + b * 0.4, Math.round(b * 0.22), ready ? "#1b1414" : "#cfc4b8", "center", 900);
  text(c, ready ? "Q" : String(p.cd), slotX(1) + b / 2, y + b * 0.72, Math.round(b * 0.2), ready ? "#1b1414" : "#f3ead8", "center", 800);
  for (let i = 0; i < p.slots; i++) {
    const x = slotX(i + 2);
    c.fillStyle = "#1e1a22";
    roundRect(c, x, y, b, b, 10);
    c.fill();
    c.strokeStyle = "#3a3340";
    c.lineWidth = 1.5;
    roundRect(c, x + 0.75, y + 0.75, b - 1.5, b - 1.5, 10);
    c.stroke();
    const it = p.items[i];
    if (it) {
      c.drawImage(itemIcon(it, Math.round(b * 0.7)), x + b * 0.15, y + b * 0.12, b * 0.7, b * 0.7);
      text(c, String(i + 1), x + 6, y + 9, 10, "#a99f96", "left", 800);
    }
  }
}

export function hitTest(r: Run, x: number, y: number): Hit {
  if (y < L.hudH - 4) return { k: "hud" };
  const b = L.btn;
  if (y >= L.barY - 4 && y <= L.barY + b + 4) {
    const n = r.p.slots + 2;
    for (let i = 0; i < n; i++) {
      const sx = slotX(i);
      if (x >= sx - 3 && x <= sx + b + 3) return i === 0 ? { k: "wait" } : i === 1 ? { k: "ability" } : { k: "item", i: i - 2 };
    }
    return null;
  }
  const gx = Math.floor((x - L.ox) / L.T);
  const gy = Math.floor((y - L.oy) / L.T);
  if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) return null;
  return { k: "tile", x: gx, y: gy };
}

function wrap(c: CanvasRenderingContext2D, s: string, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const w of s.split(" ")) {
    const t = line ? `${line} ${w}` : w;
    if (c.measureText(t).width > max && line) {
      out.push(line);
      line = w;
    } else line = t;
  }
  if (line) out.push(line);
  return out;
}

function infoCard(c: CanvasRenderingContext2D, m: Mon, r: Run): void {
  const info = MONS[m.kind];
  const w = Math.min(L.T * GW - 12, 340);
  const x = (L.w - w) / 2;
  c.font = `700 13px ${FONT}`;
  const lines = wrap(c, info.text, w - 24);
  const hgt = 30 + lines.length * 17 + 8;
  // Prefer the gap above the board; otherwise the half of the board away from the hero.
  const gap = L.oy - L.hudH;
  const y = gap >= hgt + 8 ? L.oy - hgt - 6 : r.p.y >= GH / 2 ? L.oy + 6 : L.oy + L.T * GH - hgt - 6;
  c.fillStyle = "rgba(18,16,22,0.94)";
  roundRect(c, x, y, w, hgt, 10);
  c.fill();
  c.strokeStyle = MON_COLOR[m.kind];
  c.lineWidth = 1.5;
  roundRect(c, x + 0.75, y + 0.75, w - 1.5, hgt - 1.5, 10);
  c.stroke();
  text(c, `${m.elite ? "Elite " : ""}${info.name}`, x + 12, y + 16, 14, "#fff4e6");
  text(c, `${Math.max(0, m.hp)}/${m.max} hp · hits ${monHit(r, m)}`, x + w - 12, y + 16, 12, "#ff9a9a", "right", 800);
  lines.forEach((l, i) => text(c, l, x + 12, y + 36 + i * 17, 13, "#cfc4b8", "left", 600));
}

/** The monster the info card is about: the tapped one, else the one under the cursor. A sleeping mimic is just a chest. */
function pointed(r: Run, ui: UiState): Mon | null {
  const m = ui.info ?? (ui.hover ? (r.mons.find((o) => o.x === ui.hover![0] && o.y === ui.hover![1]) ?? null) : null);
  return m && !hidden(m) && m.hp > 0 ? m : null;
}

function monHit(r: Run, m: Mon): number {
  const it = m.intent;
  if (MONS[m.kind].prop) return kegDmg(r);
  if (it.t === "hit" || it.t === "charge" || it.t === "fuse") return it.dmg;
  return monDmg(r, m);
}

function hintLine(c: CanvasRenderingContext2D, s: string): void {
  c.font = `800 13px ${FONT}`;
  // With side panels the hint stays between them; they start 24px out from the board.
  const max = Math.min(L.w - 28, 420, L.side ? L.T * GW + 40 : Infinity);
  const lines: string[] = [];
  let cur = "";
  for (const word of s.split(" ")) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && c.measureText(next).width > max - 24) {
      lines.push(cur);
      cur = word;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  const w = Math.min(max, Math.max(...lines.map((l) => c.measureText(l).width)) + 24);
  const hgt = lines.length * 18 + 10;
  const x = (L.w - w) / 2;
  // Sit in the gap above the board when there is room, otherwise over its top row.
  const gap = L.oy - L.hudH;
  const y = gap >= hgt + 8 ? L.oy - hgt - 6 : L.oy + 6;
  c.fillStyle = "rgba(18,16,22,0.9)";
  roundRect(c, x, y, w, hgt, 12);
  c.fill();
  lines.forEach((l, i) => text(c, l, L.w / 2, y + 14 + i * 18, 13, "#f3ead8", "center", 800));
}

/** Desktop only: the build on the left, the monster under the cursor on the right. */
function side(c: CanvasRenderingContext2D, r: Run, ui: UiState): void {
  const w = L.side;
  let x = Math.max(16, L.ox - w - 24);
  let y = L.oy + 4;
  text(c, "Your build", x, y + 8, 15, "#f3ead8", "left", 900);
  y += 30;
  const perks = Object.entries(r.p.perks).filter(([, n]) => n > 0);
  if (!perks.length && !r.relics.length) {
    text(c, "Perks and relics show here.", x, y, 12, "#a99f96", "left", 600);
    y += 22;
  }
  for (const id of r.relics) {
    text(c, `◆ ${RELICS.find((o) => o.id === id)?.name ?? id}`, x, y, 13, "#f2c35c", "left", 800);
    y += 20;
  }
  for (const [id, n] of perks) {
    text(c, `${PERKS.find((o) => o.id === id)?.name ?? id}${n > 1 ? ` ×${n}` : ""}`, x, y, 13, "#cfc4b8", "left", 700);
    y += 20;
  }
  y += 10;
  // Full rows (icon, name, wrapped text) when they fit above the bar; one line each otherwise.
  c.font = `600 12px ${FONT}`;
  const rows = r.p.items.map((it) => wrap(c, itemText(r, it as ItemId), w - 40));
  const full = rows.reduce((sum, l) => sum + Math.max(40, 22 + l.length * 15) + 4, 0) <= L.barY - 8 - y;
  r.p.items.forEach((it, i) => {
    const name = ITEMS[it as ItemId].name;
    if (!full) {
      c.drawImage(itemIcon(it, 18), x, y - 9, 18, 18);
      text(c, `${name}: ${itemText(r, it as ItemId)}`, x + 24, y, 12, "#a99f96", "left", 600);
      y += 22;
      return;
    }
    c.fillStyle = "#1e1a22";
    roundRect(c, x, y - 6, 32, 32, 7);
    c.fill();
    c.drawImage(itemIcon(it, 26), x + 3, y - 3, 26, 26);
    text(c, `${i + 1}. ${name}`, x + 40, y + 2, 13, "#f3ead8", "left", 800);
    rows[i]!.forEach((l, j) => text(c, l, x + 40, y + 19 + j * 15, 12, "#a99f96", "left", 600));
    y += Math.max(40, 22 + rows[i]!.length * 15) + 4;
  });

  x = L.ox + L.T * GW + 24;
  y = L.oy + 4;
  const m = pointed(r, ui);
  if (!m) {
    text(c, "Point at a monster", x, y + 8, 15, "#f3ead8", "left", 900);
    c.font = `600 12px ${FONT}`;
    wrap(c, "Red tiles will be hit after your next move; the number is the damage. Dashed circles are where something will appear.", w).forEach((l, i) =>
      text(c, l, x, y + 34 + i * 18, 12, "#a99f96", "left", 600),
    );
    return;
  }
  const info = MONS[m.kind];
  c.drawImage(monSprite(m.kind, m.elite, 44), x, y - 4, 44, 44);
  text(c, `${m.elite ? "Elite " : ""}${info.name}`, x + 52, y + 8, 15, "#fff4e6", "left", 900);
  text(c, `HP ${Math.max(0, m.hp)}/${m.max} · DMG ${monHit(r, m)}`, x + 52, y + 28, 12, "#ff9a9a", "left", 700);
  c.font = `600 12px ${FONT}`;
  wrap(c, info.text, w).forEach((l, i) => text(c, l, x, y + 58 + i * 18, 12, "#cfc4b8", "left", 600));
}
