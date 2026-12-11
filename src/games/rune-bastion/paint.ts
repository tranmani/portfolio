/**
 * Rune Bastion drawing for the battlefield: the painted ground (rendered once
 * per map), towers, enemies, shots and spell effects. The HUD and the build
 * tray live in hud.ts.
 */
import { picAt, picLoading, preloadEach, sprite } from "../core/canvas";
import { glowSprite } from "../core/fx";
import { CELL, COLS, ROWS, TOWERS, ENEMIES, type Biome, type MapDef } from "./content";
import type { Enemy, Shot, Tower, World, Zap } from "./sim";

const BASE = "/games/rune-bastion/";
export const url = (name: string) => `${BASE}${name}.webp`;
export const towerUrl = (k: string) => url(`t-${k}`);
export const enemyUrl = (k: string, boss?: boolean) => url(`${boss ? "b" : "e"}-${k}`);
export const spellUrl = (id: string) => url(id === "meteor" ? "s-meteor" : id === "nova" ? "s-freeze" : "s-gold");

/** Every picture the game draws, so the loader can decode them before play. */
export function loadArt(): Promise<void> {
  const names = [
    ...TOWERS.map((t) => `t-${t.kind}`),
    ...ENEMIES.map((e) => `${e.boss ? "b" : "e"}-${e.kind}`),
    "gate",
    "portal",
    "s-meteor",
    "s-freeze",
    "s-gold",
    "relic",
    "g-meadow",
    "g-desert",
    "g-snow",
    "g-ash",
    "g-road",
  ];
  return preloadEach(names.map(url), () => undefined);
}

export const BIOME_TINT: Record<Biome, { sky: string; road: string; rock: string; leaf: string }> = {
  meadow: { sky: "#1d2a17", road: "rgba(120,86,48,0.18)", rock: "#7d7a70", leaf: "#3f7d38" },
  desert: { sky: "#2b2114", road: "rgba(150,100,50,0.12)", rock: "#a07a52", leaf: "#7d8a3a" },
  snow: { sky: "#1b2430", road: "rgba(90,110,140,0.16)", rock: "#8d9aab", leaf: "#2f5f4f" },
  ash: { sky: "#1e1414", road: "rgba(160,60,30,0.16)", rock: "#5a4a48", leaf: "#6b3a2a" },
};

/**
 * Paints the whole field once into a canvas at the drawn size: tiled ground,
 * the road, rocks and trees on blocked cells, the portals and the gate.
 * The hot loop then draws it with one drawImage. Missing art falls back to
 * flat colours, and `waiting` says whether any of it is still loading, so the
 * caller repaints only while there is a chance the art arrives.
 */
const GROUND_FALLBACK: Record<Biome, string> = { meadow: "#4f7a36", desert: "#c8a466", snow: "#d6e0ea", ash: "#4a3530" };

export function paintField(m: MapDef, blocked: Set<string>, road: Set<string>, px: number): { cv: HTMLCanvasElement; waiting: boolean } {
  const W = COLS * CELL;
  const H = ROWS * CELL;
  const ground = picAt(url(`g-${m.biome}`), CELL * 2 * px);
  const roadTile = picAt(url("g-road"), CELL * px);
  const cv = document.createElement("canvas");
  cv.width = Math.ceil(W * px);
  cv.height = Math.ceil(H * px);
  const c = cv.getContext("2d")!;
  c.scale(px, px);
  const tint = BIOME_TINT[m.biome];
  if (ground) for (let y = 0; y < H; y += CELL * 2) for (let x = 0; x < W; x += CELL * 2) c.drawImage(ground, x, y, CELL * 2, CELL * 2);
  else {
    c.fillStyle = GROUND_FALLBACK[m.biome];
    c.fillRect(0, 0, W, H);
  }
  // Soft vignette so the field reads as a place, not a grid.
  const vg = c.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.75);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.38)");
  c.fillStyle = vg;
  c.fillRect(0, 0, W, H);
  // Faint build grid on free cells.
  c.strokeStyle = "rgba(255,255,255,0.05)";
  c.lineWidth = 1;
  for (let r = 0; r < ROWS; r++)
    for (let col = 0; col < COLS; col++) {
      const k = `${col},${r}`;
      if (road.has(k) || blocked.has(k)) continue;
      c.strokeRect(col * CELL + 2.5, r * CELL + 2.5, CELL - 5, CELL - 5);
    }
  // Road: a dark edge first, then the tiles, so corners join cleanly.
  c.fillStyle = "rgba(30,18,8,0.55)";
  for (const k of road) {
    const [col, r] = k.split(",").map(Number) as [number, number];
    c.fillRect(col * CELL - 2, r * CELL - 2, CELL + 4, CELL + 4);
  }
  for (const k of road) {
    const [col, r] = k.split(",").map(Number) as [number, number];
    if (roadTile) c.drawImage(roadTile, col * CELL, r * CELL, CELL, CELL);
    else {
      c.fillStyle = "#a9895f";
      c.fillRect(col * CELL, r * CELL, CELL, CELL);
    }
  }
  c.fillStyle = tint.road;
  for (const k of road) {
    const [col, r] = k.split(",").map(Number) as [number, number];
    c.fillRect(col * CELL, r * CELL, CELL, CELL);
  }
  // Blocked cells: a boulder or a tree, picked by position so it never changes.
  for (const k of blocked) {
    const [col, r] = k.split(",").map(Number) as [number, number];
    const x = col * CELL + CELL / 2;
    const y = r * CELL + CELL / 2;
    if ((col * 7 + r * 3) % 2) drawRock(c, x, y, tint.rock);
    else drawTree(c, x, y, tint.leaf, m.biome);
  }
  const portal = picAt(url("portal"), CELL * 1.3 * px);
  const gate = picAt(url("gate"), CELL * 1.7 * px);
  const starts = new Set<string>();
  for (const p of m.paths) {
    const [c0, r0] = p[0]!;
    const key = `${c0},${r0}`;
    if (starts.has(key)) continue;
    starts.add(key);
    if (portal) c.drawImage(portal, (c0 + 0.5) * CELL - portal.width / px / 2, (r0 + 0.5) * CELL - portal.height / px / 2, portal.width / px, portal.height / px);
    else {
      c.fillStyle = "#8a4fe0";
      c.beginPath();
      c.arc((c0 + 0.5) * CELL, (r0 + 0.5) * CELL, CELL * 0.42, 0, Math.PI * 2);
      c.fill();
    }
  }
  const end = m.paths[0]![m.paths[0]!.length - 1]!;
  if (gate) c.drawImage(gate, (end[0] + 0.5) * CELL - gate.width / px / 2, (end[1] + 0.5) * CELL - gate.height / px * 0.62, gate.width / px, gate.height / px);
  else {
    c.fillStyle = "#c9b48a";
    c.fillRect(end[0] * CELL + 4, end[1] * CELL - CELL * 0.2, CELL - 8, CELL * 1.1);
  }
  return { cv, waiting: ["g-" + m.biome, "g-road", "portal", "gate"].some((n) => picLoading(url(n))) };
}

function drawRock(c: CanvasRenderingContext2D, x: number, y: number, col: string): void {
  c.fillStyle = "rgba(0,0,0,0.35)";
  c.beginPath();
  c.ellipse(x + 2, y + 9, 16, 6, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x - 15, y + 8);
  c.lineTo(x - 11, y - 6);
  c.lineTo(x - 2, y - 12);
  c.lineTo(x + 10, y - 8);
  c.lineTo(x + 15, y + 6);
  c.closePath();
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.22)";
  c.beginPath();
  c.moveTo(x - 11, y - 6);
  c.lineTo(x - 2, y - 12);
  c.lineTo(x + 2, y - 2);
  c.closePath();
  c.fill();
}

function drawTree(c: CanvasRenderingContext2D, x: number, y: number, leaf: string, biome: Biome): void {
  c.fillStyle = "rgba(0,0,0,0.35)";
  c.beginPath();
  c.ellipse(x + 2, y + 12, 13, 5, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#5a3a22";
  c.fillRect(x - 2.5, y + 2, 5, 10);
  if (biome === "desert") {
    // A cactus.
    c.fillStyle = leaf;
    c.fillRect(x - 4, y - 14, 8, 26);
    c.fillRect(x - 12, y - 6, 6, 4);
    c.fillRect(x - 12, y - 12, 4, 8);
    c.fillRect(x + 6, y - 2, 6, 4);
    c.fillRect(x + 8, y - 9, 4, 8);
    return;
  }
  for (let i = 0; i < 3; i++) {
    c.fillStyle = i === 2 && biome === "snow" ? "#e8f2ff" : leaf;
    c.beginPath();
    c.moveTo(x, y - 18 + i * 6);
    c.lineTo(x - 13 + i * 2, y + 3 - i * 4);
    c.lineTo(x + 13 - i * 2, y + 3 - i * 4);
    c.closePath();
    c.fill();
  }
}

const pip = sprite(8, (c, s) => {
  c.fillStyle = "#ffe9a8";
  c.strokeStyle = "#5a3a10";
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(s / 2, 0.5);
  c.lineTo(s - 0.5, s / 2);
  c.lineTo(s / 2, s - 0.5);
  c.lineTo(0.5, s / 2);
  c.closePath();
  c.fill();
  c.stroke();
});

/** Draws one tower: sprite, recoil squash, level pips, a branch glow and a disabled state. */
export function drawTower(c: CanvasRenderingContext2D, t: Tower, px: number, clock: number, sel: boolean): void {
  // One drawn size for every level: the picture cache keeps only a few sizes per picture.
  const size = CELL * 1.15;
  const im = picAt(towerUrl(t.def.kind), size * px);
  const x = t.x;
  const base = t.y + CELL * 0.42;
  c.fillStyle = "rgba(0,0,0,0.35)";
  c.beginPath();
  c.ellipse(x, base - 2, CELL * 0.4, CELL * 0.14, 0, 0, Math.PI * 2);
  c.fill();
  if (t.branch) {
    const g = glowSprite(t.def.color);
    const a = 0.35 + Math.sin(clock * 3 + t.id) * 0.12;
    c.globalAlpha = t.lvl >= 5 ? a + 0.2 : a;
    c.drawImage(g, x - CELL * 0.7, base - CELL * 0.55, CELL * 1.4, CELL * 0.8);
    c.globalAlpha = 1;
  }
  if (sel) {
    c.strokeStyle = "#ffe9a8";
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(x, base - 2, CELL * 0.46, CELL * 0.18, 0, 0, Math.PI * 2);
    c.stroke();
  }
  if (im) {
    const w = im.width / px;
    const h = im.height / px;
    const sq = t.recoil * t.recoil * 0.08;
    const dw = w * (1 + sq);
    const dh = h * (1 - sq);
    if (t.off > 0) c.globalAlpha = 0.55;
    c.drawImage(im, x - dw / 2, base - dh, dw, dh);
    c.globalAlpha = 1;
  }
  // Level pips: one per level, gold for branch levels.
  for (let i = 0; i < t.lvl; i++) {
    c.globalAlpha = i >= 3 ? 1 : 0.8;
    c.drawImage(pip, x - (t.lvl * 9) / 2 + i * 9, base + 1, 8, 8);
  }
  c.globalAlpha = 1;
  if (t.off > 0) {
    c.fillStyle = "#ffcf5a";
    c.font = "800 10px Nunito, system-ui, sans-serif";
    c.textAlign = "center";
    c.fillText("STUNNED", x, t.y - CELL * 0.62);
  }
}

/** Draws one enemy with walk bob, facing, status tints and an HP bar. */
export function drawEnemy(c: CanvasRenderingContext2D, e: Enemy, px: number, clock: number): void {
  const d = e.def;
  const size = d.size * CELL;
  const frozen = e.freezeT > 0;
  const tint = frozen ? "#9fe3ff" : e.flash > 0 ? "#ffffff" : null;
  const im = picAt(enemyUrl(d.kind, d.boss), size * px);
  const moving = !frozen && e.stunT <= 0;
  const bob = moving ? Math.abs(Math.sin(e.clock * (d.flying ? 6 : 9))) * (d.flying ? 4 : 2.5) : 0;
  const fly = d.flying ? 12 : 0;
  const footY = e.y + size * 0.3 - fly;
  c.fillStyle = "rgba(0,0,0,0.3)";
  c.beginPath();
  c.ellipse(e.x, e.y + size * 0.3, size * 0.3, size * 0.1, 0, 0, Math.PI * 2);
  c.fill();
  if (e.faded) c.globalAlpha = 0.3;
  if (im) {
    const w = im.width / px;
    const h = im.height / px;
    const tilt = moving && !d.boss ? Math.sin(e.clock * 9) * 0.06 : 0;
    c.save();
    c.translate(e.x, footY - bob);
    c.rotate(tilt);
    c.scale(e.face < 0 ? -1 : 1, 1);
    c.drawImage(im, -w / 2, -h, w, h);
    if (tint) {
      const ov = picAt(enemyUrl(d.kind, d.boss), size * px, tint);
      if (ov) {
        c.globalAlpha = (e.faded ? 0.3 : 1) * (frozen ? 0.55 : Math.min(0.8, e.flash * 10));
        c.drawImage(ov, -w / 2, -h, w, h);
      }
    }
    c.restore();
  }
  c.globalAlpha = 1;
  if (e.stacks > 0) {
    const g = glowSprite(e.corrode ? "#c8ff5a" : "#7be05a");
    c.globalAlpha = 0.25 + e.stacks * 0.06;
    c.drawImage(g, e.x - size * 0.35, footY - size * 0.55 - bob, size * 0.7, size * 0.6);
    c.globalAlpha = 1;
  }
  if (e.stunT > 0) {
    for (let i = 0; i < 3; i++) {
      const a = clock * 6 + (i * Math.PI * 2) / 3;
      c.fillStyle = "#ffe066";
      c.fillRect(e.x + Math.cos(a) * size * 0.3 - 2, footY - size - 4 + Math.sin(a) * 3, 4, 4);
    }
  }
  if (e.ward) {
    c.strokeStyle = "rgba(160,200,255,0.55)";
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(e.x, footY - size * 0.45, size * 0.42, 0, Math.PI * 2);
    c.stroke();
  }
  if (e.hp < e.max || d.boss) {
    const bw = d.boss ? CELL * 1.5 : CELL * 0.7;
    const bx = e.x - bw / 2;
    const by = footY - size * 0.95 - bob - 6;
    c.fillStyle = "rgba(0,0,0,0.65)";
    c.fillRect(bx - 1, by - 1, bw + 2, d.boss ? 6 : 5);
    c.fillStyle = d.boss ? "#ff5a7a" : e.hp / e.max > 0.5 ? "#7be05a" : e.hp / e.max > 0.25 ? "#ffcf5a" : "#ff6a4a";
    c.fillRect(bx, by, bw * Math.max(0, e.hp / e.max), d.boss ? 4 : 3);
  }
}

/** Range circle for a tower or a placement preview. */
export function drawRange(c: CanvasRenderingContext2D, x: number, y: number, r: number, ok: boolean): void {
  c.fillStyle = ok ? "rgba(255,233,168,0.10)" : "rgba(255,90,90,0.12)";
  c.strokeStyle = ok ? "rgba(255,233,168,0.65)" : "rgba(255,90,90,0.7)";
  c.lineWidth = 1.5;
  c.setLineDash([5, 4]);
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.setLineDash([]);
}

export function drawShot(c: CanvasRenderingContext2D, s: Shot): void {
  if (s.kind === "arrow" || s.kind === "bolt") {
    const len = s.kind === "bolt" ? 18 : 11;
    const a = Math.atan2(s.vy || s.ty - s.sy, s.vx || s.tx - s.sx);
    c.strokeStyle = s.kind === "bolt" ? "#d8c7a0" : s.crit ? "#ffd84a" : "#f2e2c0";
    c.lineWidth = s.kind === "bolt" ? 3 : 2;
    c.beginPath();
    c.moveTo(s.x - Math.cos(a) * len, s.y - Math.sin(a) * len);
    c.lineTo(s.x, s.y);
    c.stroke();
    return;
  }
  if (s.kind === "ball" || s.kind === "cluster") {
    // Lobbed: the shell rises and falls on its way, its shadow stays on the ground.
    const k = Math.min(1, s.t / s.dur);
    const lift = Math.sin(k * Math.PI) * (s.kind === "ball" ? 46 : 18);
    c.fillStyle = "rgba(0,0,0,0.3)";
    c.beginPath();
    c.ellipse(s.x, s.y, 4, 2, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = s.kind === "ball" ? "#2b2420" : "#4a3020";
    c.beginPath();
    c.arc(s.x, s.y - lift, s.kind === "ball" ? 5 : 3.5, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#ffb060";
    c.fillRect(s.x - 1, s.y - lift - 3, 2, 2);
    return;
  }
  const col = s.kind === "shard" ? "#bdeeff" : s.kind === "orb" ? "#e078ff" : "#8be05a";
  const g = glowSprite(col);
  const r = s.kind === "orb" ? 14 : 10;
  c.drawImage(g, s.x - r, s.y - r, r * 2, r * 2);
  c.fillStyle = "#ffffff";
  c.beginPath();
  c.arc(s.x, s.y, s.kind === "orb" ? 3 : 2, 0, Math.PI * 2);
  c.fill();
}

export function drawZap(c: CanvasRenderingContext2D, z: Zap): void {
  c.globalAlpha = Math.max(0, z.life / z.max);
  c.strokeStyle = z.color;
  c.lineWidth = z.width;
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(z.pts[0]!, z.pts[1]!);
  for (let i = 2; i < z.pts.length; i += 2) {
    // Jagged lightning between links.
    const x0 = z.pts[i - 2]!;
    const y0 = z.pts[i - 1]!;
    const x1 = z.pts[i]!;
    const y1 = z.pts[i + 1]!;
    for (let k = 1; k < 4; k++) {
      const f = k / 4;
      c.lineTo(x0 + (x1 - x0) * f + (Math.random() - 0.5) * 10, y0 + (y1 - y0) * f + (Math.random() - 0.5) * 10);
    }
    c.lineTo(x1, y1);
  }
  c.stroke();
  c.globalAlpha = 1;
}

export function drawBeam(c: CanvasRenderingContext2D, t: Tower, clock: number): void {
  const e = t.beam;
  if (!e) return;
  const k = Math.min(1, t.rampT / 2.5);
  const w = 2 + k * 5 + Math.sin(clock * 30) * 0.8;
  const sx = t.x;
  const sy = t.y - CELL * 0.55;
  c.strokeStyle = `rgba(255,${200 - k * 80},${120 - k * 80},0.45)`;
  c.lineWidth = w + 5;
  c.beginPath();
  c.moveTo(sx, sy);
  c.lineTo(e.x, e.y - e.def.size * CELL * 0.3);
  c.stroke();
  c.strokeStyle = "#fff6d0";
  c.lineWidth = w * 0.45;
  c.stroke();
}

/** Burning ground, meteors on their way down and frost on frozen ground. */
export function drawWorldFx(c: CanvasRenderingContext2D, w: World, clock: number): void {
  for (const f of w.fires) {
    c.globalAlpha = Math.min(1, f.t) * 0.7;
    c.drawImage(glowSprite("#ff7a2a"), f.x - f.r, f.y - f.r * 0.7, f.r * 2, f.r * 1.4);
    for (let i = 0; i < 4; i++) {
      const a = clock * 5 + i * 1.7;
      c.fillStyle = "#ffd060";
      c.fillRect(f.x + Math.cos(a * 1.3) * f.r * 0.6, f.y + Math.sin(a) * f.r * 0.35 - ((clock * 40 + i * 13) % 14), 3, 3);
    }
  }
  c.globalAlpha = 1;
  for (const m of w.meteors) {
    const k = 1 - m.t / 0.6;
    const x = m.x + (1 - k) * 90;
    const y = m.y - (1 - k) * 260;
    drawRange(c, m.x, m.y, 1.4 * CELL * (0.4 + k * 0.6), true);
    c.drawImage(glowSprite("#ff9a3a"), x - 22, y - 22, 44, 44);
    const im = picAt(spellUrl("meteor"), 34);
    if (im) c.drawImage(im, x - 17, y - 17, 34, 34);
  }
}
