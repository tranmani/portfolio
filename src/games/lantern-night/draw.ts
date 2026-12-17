import { sprite, roundRect, shortNum, compact } from "../core/canvas";
import { demo, demoBounds } from "../core/demo";
import { statPill } from "../core/hudkit";
import { ENEMIES, WEAPONS, CHARMS, DAWN, xpNeed, lv, weaponById, type EnemyKind } from "./content";
import { lightRadius, statsOf, bossAlive, watch, weaponNow, type World } from "./sim";
import { art, glow, rgb, darkness, keeperArt, enemyArt, weaponIcon, awakeIcon, charmIcon, url } from "./art";
import { flameTint } from "./looks";
import { drawPal } from "./companion-draw";
import { starOf } from "./constellations";
import { drawOmens, markAura, markLabel, omenHud } from "./omen-draw";
import { airLift, arenaLamps, bossBarMark, bossHud, drawArena, drawWarns, rageAura } from "./boss-draw";
import { bossTitle } from "./bosses";
import { counters } from "./hud-counters";
import { rootMark, skillOver, skillUnder } from "./skill-draw";
import { FLIES } from "./enemies";
import { finalBoss, nightDef } from "./nights";
import { SHADOW_TIME, shadowDraftFill } from "./shadow";
import { POOL, drawBeams, drawCoin, drawProps, drawSeals, drawZaps, poolRim, propArrows, propBeacons } from "./arsenal-draw";
import { behindPillar, drawFloor, drawPillar, pillarBase, pillarShadow, pillarsInView } from "./map-draw";

/**
 * Lantern Night on a canvas. The camera follows the keeper; the night is a
 * dark wash with a hole of lantern light, and shadows outside it show only
 * their eyes. Bodies are painted sprites scaled once into small canvases, and
 * light effects are soft glow sprites added on top, so a crowd of three hundred
 * costs a few hundred drawImage calls and no gradients per frame.
 */

export interface Screen {
  w: number;
  h: number;
  dpr: number;
  /** World units to CSS pixels. */
  s: number;
  /** A control over the field's lower right (the skill button) that warning arrows keep clear of. */
  avoid?: { left: number; top: number } | null;
}

export interface Stick {
  on: boolean;
  ox: number;
  oy: number;
  x: number;
  y: number;
}

/** Drawn height of each shadow's picture, as a multiple of its radius. */
const SIZE: Record<EnemyKind, number> = {
  wisp: 2.9,
  shade: 2.7,
  bat: 1.8,
  brute: 2.4,
  spitter: 2.2,
  splitter: 2.6,
  wraith: 3.2,
  moth: 1.9,
  warden: 2.5,
  eclipse: 2.5,
  ferryman: 2.6,
  wyrm: 2.4,
  gargoyle: 2.3,
  king: 2.6,
  cinder: 2.5,
  bellman: 2.3,
  umbra: 2.5,
};
const KEEPER_H = 40;

const GEM_COL = ["#8fe3ff", "#9cff9a", "#ffcf5a"];
const gemSprites = GEM_COL.map((col, tier) =>
  sprite(12 + tier * 4, (c, s) => {
    const m = s / 2;
    const r = m - 1;
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(m, m - r);
    c.lineTo(m + r * 0.72, m);
    c.lineTo(m, m + r);
    c.lineTo(m - r * 0.72, m);
    c.closePath();
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.8)";
    c.beginPath();
    c.moveTo(m, m - r);
    c.lineTo(m + r * 0.36, m - r * 0.1);
    c.lineTo(m, m);
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(20,12,40,0.7)";
    c.lineWidth = 1;
    c.stroke();
  }, 3),
);
const shadowBlob = sprite(32, (c) => {
  c.fillStyle = "rgba(0,0,0,0.38)";
  c.beginPath();
  c.ellipse(16, 16, 15, 6, 0, 0, Math.PI * 2);
  c.fill();
}, 1);

// ---------- Effects that live only on screen ----------

interface Num {
  x: number;
  y: number;
  v: number;
  t: number;
  big: boolean;
  crit: boolean;
}
interface Pop {
  x: number;
  y: number;
  k: EnemyKind;
  r: number;
  t: number;
  elite: boolean;
}
interface Burst {
  x: number;
  y: number;
  t: number;
  max: number;
  color: string;
}
const nums: Num[] = [];
const pops: Pop[] = [];
const bursts: Burst[] = [];
let shake = 0;
let lastNow = 0;
let numGap = 0;

watch.hit = (x, y, dmg, big, crit) => {
  // Small ticks come in floods; show every big hit and a sample of the rest.
  if (nums.length >= 24 || (!big && numGap > 0)) return;
  numGap = 0.035;
  nums.push({ x: x + (Math.random() - 0.5) * 10, y, v: Math.max(1, Math.round(dmg)), t: 0, big, crit });
};
watch.kill = (x, y, k, r, elite) => {
  if (pops.length < 36) pops.push({ x, y, k, r, t: 0, elite });
};

/** Shakes the camera. Bigger numbers shake harder; it settles on its own. */
export function kick(n: number): void {
  shake = Math.min(16, shake + n);
}

/** A ring of light that grows and fades: level-ups, boss arrivals, chests. */
export function burst(x: number, y: number, color: string, max = 140): void {
  if (bursts.length < 8) bursts.push({ x, y, t: 0, max, color });
}

/** Forgets every effect, for a new night. */
export function clearFx(): void {
  nums.length = 0;
  pops.length = 0;
  bursts.length = 0;
  shake = 0;
}

const numAlive = (n: Num) => n.t < 0.75;
const popAlive = (p: Pop) => p.t < 0.32;
const burstAlive = (b: Burst) => b.t < 0.7;

function age(dt: number): void {
  numGap -= dt;
  for (const n of nums) n.t += dt;
  for (const p of pops) p.t += dt;
  for (const b of bursts) b.t += dt;
  compact(nums, numAlive);
  compact(pops, popAlive);
  compact(bursts, burstAlive);
  shake *= Math.exp(-dt * 9);
  if (shake < 0.2) shake = 0;
}

/** Fills the screen outside a square with the night colour, skipping empty strips. */
function frame(c: CanvasRenderingContext2D, dark: string, W: number, H: number, x0: number, y0: number, x1: number, y1: number): void {
  c.fillStyle = dark;
  if (y0 > 0) c.fillRect(0, 0, W, y0);
  if (y1 < H) c.fillRect(0, y1, W, H - y1);
  const top = Math.max(0, y0);
  const bot = Math.min(H, y1);
  if (bot <= top) return;
  if (x0 > 0) c.fillRect(0, top, x0, bot - top);
  if (x1 < W) c.fillRect(x1, top, W - x1, bot - top);
}

/** A shadow's painted body, squashed by sq and lifted by hop; a plain disc until its picture loads. */
function body(c: CanvasRenderingContext2D, w: World, e: World["enemies"][number], k: number, H: number, sq: number, hop: number): void {
  const im = art(enemyArt(e.k), H * k, e.x > w.x, e.flash > 0);
  if (!im) {
    c.fillStyle = e.flash > 0 ? "#fff" : ENEMIES[e.k].color;
    c.beginPath();
    c.arc(e.x, e.y, e.r, 0, Math.PI * 2);
    c.fill();
    return;
  }
  const dh = H * (1 + sq);
  const dw = (im.width / im.height) * H * (1 - sq * 0.8);
  c.drawImage(im, e.x - dw / 2, e.y + e.r * 0.85 - dh + hop, dw, dh);
}

function glowAt(c: CanvasRenderingContext2D, color: string, x: number, y: number, r: number): void {
  c.drawImage(glow(color), x - r, y - r, r * 2, r * 2);
}

const AMBER = rgb("#ffcf7a");
/**
 * Where each keeper's painted lantern hangs, in world units from the keeper's
 * position, facing right: Wren's on her staff, Oren's, Bram's and Ivy's at the
 * belt, Sable's firefly jar held in front. The third number is the flame's
 * radius, for the worn flame's colour painted over the art's own.
 */
const LANTERN_AT: Partial<Record<string, readonly [number, number, number]>> = { wren: [10, -22, 4], oren: [-3, -4, 3], bram: [-7, -4, 3], ivy: [-4, -6, 3], sable: [4, -15, 4.5] };
/** The keeper's lantern offset, mirrored when the sprite faces left. */
function lanternAt(w: World): readonly [number, number, number] {
  const [x, y, r] = LANTERN_AT[w.keeper] ?? [9, -8, 3];
  return [w.fx0 < 0 ? -x : x, y, r];
}
/** The flame the keeper wears (looks.ts), as a hex colour, or null for Lamplight. Set by the page; replays and tests leave it at null. */
let flameOf: (keeper: string) => string | null = () => null;
export function setFlameSource(f: (keeper: string) => string | null): void {
  flameOf = f;
}
const EMBER = rgb("#ff7a45");
const BRIAR = rgb("#7cff6b");
const FLY = rgb("#f4ff7a");
const ORB = rgb("#c44dff");
const GOLD = rgb("#ffd36b");
const GEM_GLOW = GEM_COL.map(rgb);
const ITEM_GLOW: Partial<Record<string, string>> = { heart: rgb("#ff6b81"), magnet: rgb("#8fe3ff"), bomb: rgb("#fff1c4") };

/** The keeper, with whatever its skill draws under and over it, and its companion moth. */
function drawKeeper(c: CanvasRenderingContext2D, w: World, k: number, moving: boolean): void {
  const blink = w.inv > 0 && Math.floor(w.t * 20) % 2 === 0;
  skillUnder(c, w);
  if (!blink) {
    c.drawImage(shadowBlob, w.x - 11, w.y + 6, 22, 7);
    const step = moving ? Math.abs(Math.sin(w.t * 11)) : 0;
    const breathe = Math.sin(w.t * 2.5) * 0.025;
    const im = art(keeperArt(w.keeper), KEEPER_H * k, w.fx0 < 0);
    if (im) {
      const dh = KEEPER_H * (1 + breathe - step * 0.05);
      const dw = (im.width / im.height) * KEEPER_H * (1 - breathe + step * 0.04);
      c.drawImage(im, w.x - dw / 2, w.y + 9 - dh - step * 3, dw, dh);
      // A worn flame paints over the art's amber flame, moving and squashing with the sprite.
      const fl = flameOf(w.keeper);
      if (fl) {
        const [lx, ly, lr] = lanternAt(w);
        const fx = w.x + lx * (dw / ((im.width / im.height) * KEEPER_H));
        const fy = w.y + 9 - step * 3 + (ly - 9) * (dh / KEEPER_H);
        glowAt(c, rgb(fl), fx, fy, lr);
        glowAt(c, rgb(fl), fx, fy, lr * 0.7);
      }
    } else {
      c.fillStyle = "#f6dcc0";
      c.beginPath();
      c.arc(w.x, w.y - 4, 9, 0, Math.PI * 2);
      c.fill();
    }
  }
  skillOver(c, w);
  drawPal(c, w, k);
}

export function draw(c: CanvasRenderingContext2D, w: World, S: Screen, stick: Stick, alpha: number): void {
  void alpha;
  const now = performance.now() / 1000;
  const dt = lastNow ? Math.min(0.05, now - lastNow) : 0;
  lastNow = now;
  age(dt);

  const { s } = S;
  const k = s * S.dpr;
  const hw = S.w / 2 / s;
  const hh = S.h / 2 / s;
  const sx = shake ? (Math.random() - 0.5) * shake : 0;
  const sy = shake ? (Math.random() - 0.5) * shake : 0;
  const box = demoBounds();
  const cx = box ? box.x + box.w / 2 : S.w / 2;
  const cy = box ? box.y + box.h / 2 : S.h / 2;
  const camX = w.x + (sx + S.w / 2 - cx) / s;
  const camY = w.y + (sy + S.h / 2 - cy) / s;
  const inView = (x: number, y: number, pad: number) => Math.abs(x - camX) < hw + pad && Math.abs(y - camY) < hh + pad;
  const world = () => c.setTransform(k, 0, 0, k, S.dpr * (S.w / 2 - camX * s), S.dpr * (S.h / 2 - camY * s));

  world();
  drawFloor(c, w, { x0: camX - hw - 2, y0: camY - hh - 2, x1: camX + hw + 2, y1: camY + hh + 2 });

  // Embers on the ground glow from below; Moon Pools glow cool and still, with a rim.
  if (w.patches.length) {
    c.globalCompositeOperation = "lighter";
    let pools = false;
    for (const p of w.patches) {
      if (!inView(p.x, p.y, p.r)) continue;
      pools ||= !!p.pl;
      const flick = p.pl ? 0.6 + Math.sin(w.t * 2 + p.x) * 0.06 : 0.75 + Math.sin(w.t * 12 + p.x) * 0.15;
      c.globalAlpha = Math.min(1, p.life * 1.5) * flick;
      glowAt(c, p.pl ? POOL : EMBER, p.x, p.y, p.r * 1.25);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    if (pools) for (const p of w.patches) if (p.pl && inView(p.x, p.y, p.r)) poolRim(c, w, p.x, p.y, p.r, p.life);
  }

  drawArena(c, w, k, inView);

  // Falling-star warnings
  c.strokeStyle = "rgba(255,179,107,0.85)";
  c.lineWidth = 1.5;
  for (const st of w.strikes) {
    c.beginPath();
    // Delays can exceed a second (Meteor Shower), so t is clamped: arc throws on a negative radius.
    c.arc(st.x, st.y, st.r * Math.max(0.05, 1 - Math.min(1, st.t)), 0, Math.PI * 2);
    c.stroke();
  }

  // Ground shadows first, so no body is drawn under another's shadow.
  for (const e of w.enemies) {
    if (FLIES[e.k] || !inView(e.x, e.y, e.r + 8)) continue;
    // A leaping boss's shadow shrinks as it rises.
    const sh = e.boss ? 1 - airLift(e) / 140 : 1;
    c.drawImage(shadowBlob, e.x - e.r * sh, e.y + e.r * (0.95 - 0.4 * sh), e.r * 2 * sh, e.r * 0.8 * sh);
  }

  // The court's pillars stand among the bodies, in depth order: each pillar is
  // drawn just before the first body whose feet are in front of its base, so
  // every body is drawn once, in its own pose.
  const pillars = pillarsInView(w, inView).sort((a, b) => a[1] - b[1]);
  for (const [px, py] of pillars) pillarShadow(c, shadowBlob, px, py);
  const feet = (e: (typeof w.enemies)[number]) => e.y + e.r * 0.85;
  const order = pillars.length ? w.enemies.slice().sort((a, b) => feet(a) - feet(b)) : w.enemies;
  let pi = 0;
  // A pillar in front of the keeper turns see-through, so the keeper is never
  // lost behind stone. The keeper is drawn just before the first such pillar,
  // which then goes down half clear at its own depth: bodies in front of the
  // stone still cover both.
  let keeperDone = false;
  const keeperNow = () => {
    if (keeperDone) return;
    keeperDone = true;
    drawKeeper(c, w, k, stick.on);
  };
  const nextPillar = () => {
    const [px, py] = pillars[pi++]!;
    const hides = behindPillar(px, py, w.x, w.y + 9, 8, KEEPER_H);
    if (hides) {
      keeperNow();
      c.globalAlpha = 0.5;
    }
    drawPillar(c, k, px, py);
    c.globalAlpha = 1;
  };

  // Shadows, painted, each breathing on its own beat.
  for (const e of order) {
    while (pi < pillars.length && pillarBase(pillars[pi]![1]) <= feet(e)) nextPillar();
    const H = e.r * SIZE[e.k];
    if (!inView(e.x, e.y, H)) continue;
    const beat = w.t * (e.k === "bat" ? 16 : e.boss ? 3 : 7) + e.id * 1.7;
    const sq = Math.sin(beat) * (e.k === "bat" ? 0.12 : 0.06);
    const hop = (FLIES[e.k] ? Math.sin(beat * 0.5) * e.r * 0.15 : 0) - (e.boss ? airLift(e) : 0);
    if (e.boss) rageAura(c, w, e);
    if (e.elite) {
      c.globalAlpha = 0.75;
      glowAt(c, GOLD, e.x, e.y, e.r * 2);
      c.globalAlpha = 1;
    }
    if (e.ax || e.rich !== undefined) markAura(c, w, e);
    if (e.root) rootMark(c, w, e);
    // Bond marks: Burn glows ember-red, Briar Mark green.
    if (e.burn > 0 || e.mark) {
      c.globalAlpha = 0.55 + 0.25 * Math.sin(w.t * 12 + e.id);
      glowAt(c, e.burn > 0 ? EMBER : BRIAR, e.x, e.y, e.r * 1.6);
      c.globalAlpha = 1;
    }
    body(c, w, e, k, H, sq, hop);
  }
  while (pi < pillars.length) nextPillar();
  for (const e of w.enemies) if (e.ax && inView(e.x, e.y, e.r * SIZE[e.k])) markLabel(c, e, e.y + e.r * (0.85 - SIZE[e.k]) - 6);

  // Death pops: the shape flashes white and swells away.
  for (const p of pops) {
    const f = p.t / 0.32;
    const H = p.r * SIZE[p.k] * (1 + f * 0.6);
    const im = art(enemyArt(p.k), p.r * SIZE[p.k] * k, false, true);
    if (!im) continue;
    c.globalAlpha = (1 - f) * 0.9;
    const dw = (im.width / im.height) * H;
    c.drawImage(im, p.x - dw / 2, p.y + p.r * 0.85 - H, dw, H);
  }
  c.globalAlpha = 1;

  // Keeper, unless a pillar in front of it already put it down.
  keeperNow();

  // Thorns
  const th = lv(w.weapons, "thorns");
  if (th) {
    const f = weaponNow(w, "thorns");
    const n = f.count;
    const area = f.area;
    c.fillStyle = "#9be07a";
    c.strokeStyle = "#2d4a1e";
    c.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      const a = w.thornA + (i / n) * Math.PI * 2;
      const x = w.x + Math.cos(a) * area;
      const y = w.y + Math.sin(a) * area;
      c.beginPath();
      c.moveTo(x + Math.cos(a + 1.6) * 10, y + Math.sin(a + 1.6) * 10);
      c.lineTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4);
      c.lineTo(x - Math.cos(a + 1.6) * 10, y - Math.sin(a + 1.6) * 10);
      c.lineTo(x - Math.cos(a) * 4, y - Math.sin(a) * 4);
      c.closePath();
      c.fill();
      c.stroke();
    }
  }
  drawSeals(c, w);

  // Darkness with a hole of lantern light: one cached picture and four flat strips.
  // Drawn on whole device pixels: a picture edge and a strip edge that share a fractional
  // pixel both blend there, which left a pale seam flickering as the light pulses.
  c.setTransform(1, 0, 0, 1, 0, 0);
  const lightW = lightRadius(w);
  const lr = lightW * s * (1 + Math.sin(w.t * 3) * 0.02) * S.dpr;
  const hx = Math.round((cx - sx) * S.dpr - lr);
  const hy = Math.round((cy - sy) * S.dpr - lr);
  const hs = Math.round(lr * 2);
  const nd = nightDef(w.night);
  // A worn flame colours the warm heart of the light in place of the night's tint.
  const fl = flameOf(w.keeper);
  c.drawImage(darkness(nd.dark, fl ? flameTint(fl) : nd.tint), hx, hy, hs, hs);
  frame(c, nd.dark, c.canvas.width, c.canvas.height, hx, hy, hx + hs, hy + hs);

  // Everything that glows sits above the dark.
  world();
  propBeacons(c, w, inView);
  const eyeR2 = (lightW * 0.8) ** 2;
  for (const e of w.enemies) {
    if (!inView(e.x, e.y, 4)) continue;
    const dx = e.x - w.x;
    const dy = e.y - w.y;
    if (dx * dx + dy * dy < eyeR2) continue;
    const eo = e.r * 0.3;
    const es = Math.max(1.6, e.r * 0.17);
    const ey = e.y - e.r * 0.3;
    c.fillStyle = e.elite || e.rich !== undefined ? "#ffd36b" : e.boss ? "#ffb36b" : "#ff8b8b";
    c.fillRect(e.x - eo - es / 2, ey - es / 2, es, es);
    c.fillRect(e.x + eo - es / 2, ey - es / 2, es, es);
  }

  drawWarns(c, w);
  arenaLamps(c, w, inView);

  c.globalCompositeOperation = "lighter";
  // Lantern light pulses with the flame, and sits on the lantern each keeper's art holds.
  c.globalAlpha = 0.55 + Math.sin(w.t * 9) * 0.08;
  const [lx, ly] = lanternAt(w);
  glowAt(c, fl ? rgb(fl) : AMBER, w.x + lx, w.y + ly, 22);
  c.globalAlpha = 1;
  for (let i = 0; i < w.gems.length; i++) {
    const gm = w.gems[i]!;
    if (!inView(gm.x, gm.y, 8)) continue;
    const tier = gm.v >= 25 ? 2 : gm.v >= 5 ? 1 : 0;
    c.globalAlpha = 0.35 + 0.2 * Math.sin(w.t * 6 + i);
    glowAt(c, GEM_GLOW[tier]!, gm.x, gm.y, 7 + tier * 3);
  }
  c.globalAlpha = 1;
  for (const sh of w.shots) {
    if (!inView(sh.x, sh.y, 10)) continue;
    if (sh.k === "fly") glowAt(c, FLY, sh.x, sh.y, 9);
    else if (sh.k === "orb") glowAt(c, ORB, sh.x, sh.y, sh.r * 2.4);
  }
  for (const f of w.fx) {
    c.globalAlpha = Math.min(1, f.life * 2.5);
    c.fillStyle = f.color;
    c.fillRect(f.x - f.size / 2, f.y - f.size / 2, f.size, f.size);
  }
  c.globalAlpha = 1;
  c.globalCompositeOperation = "source-over";

  for (let i = 0; i < w.gems.length; i++) {
    const gm = w.gems[i]!;
    if (!inView(gm.x, gm.y, 8)) continue;
    const tier = gm.v >= 25 ? 2 : gm.v >= 5 ? 1 : 0;
    const sp = gemSprites[tier]!;
    const r = 3.4 + tier * 1.6;
    const tw = 1 + Math.sin(w.t * 5 + i * 0.7) * 0.12;
    c.drawImage(sp, gm.x - r * tw, gm.y - r, r * 2 * tw, r * 2);
  }
  drawProps(c, w, k, inView);
  for (const it of w.items) {
    if (!inView(it.x, it.y, 16)) continue;
    if (it.k === "coin") {
      drawCoin(c, w, it);
      continue;
    }
    const b = Math.sin(w.t * 4 + it.x) * 2;
    const H = it.k === "chest" ? (it.big ? 22 : 16) : it.k === "bomb" ? 15 : 13;
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = 0.5 + Math.sin(w.t * 5) * 0.15;
    glowAt(c, ITEM_GLOW[it.k] ?? GOLD, it.x, it.y, it.k === "bomb" ? H * 1.5 : H * 1.1);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    const im = art(url(it.k), H * k);
    if (im) {
      const dw = (im.width / im.height) * H;
      c.drawImage(im, it.x - dw / 2, it.y - H / 2 + b, dw, H);
    } else {
      c.fillStyle = "#ffd36b";
      c.fillRect(it.x - 6, it.y - 6 + b, 12, 12);
    }
  }

  drawOmens(c, w);

  // Shots
  for (const sh of w.shots) {
    if (!inView(sh.x, sh.y, 14)) continue;
    if (sh.k === "arrow") {
      const l = Math.hypot(sh.vx, sh.vy) || 1;
      const ux = sh.vx / l;
      const uy = sh.vy / l;
      c.strokeStyle = "rgba(201,240,255,0.35)";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(sh.x - ux * 6, sh.y - uy * 6);
      c.lineTo(sh.x - ux * 22, sh.y - uy * 22);
      c.stroke();
      c.strokeStyle = "#f2fbff";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(sh.x, sh.y);
      c.lineTo(sh.x - ux * 11, sh.y - uy * 11);
      c.stroke();
    } else if (sh.k === "fly") {
      c.fillStyle = "#fbffd0";
      c.fillRect(sh.x - 1.5, sh.y - 1.5, 3, 3);
    } else if (sh.k === "kite") {
      const im = art(weaponIcon("kite"), sh.r * 2.6 * k);
      c.save();
      c.translate(sh.x, sh.y);
      c.rotate(w.t * 9);
      if (im) {
        const H = sh.r * 2.6;
        const dw = (im.width / im.height) * H;
        c.drawImage(im, -dw / 2, -H / 2, dw, H);
      } else {
        c.fillStyle = "#ff9ac4";
        c.fillRect(-sh.r / 2, -sh.r / 2, sh.r, sh.r);
      }
      c.restore();
    } else {
      c.fillStyle = "#f0c0ff";
      c.beginPath();
      c.arc(sh.x, sh.y, sh.r * 0.5, 0, Math.PI * 2);
      c.fill();
    }
  }

  drawBeams(c, w, { x0: camX - hw, y0: camY - hh, x1: camX + hw, y1: camY + hh });
  drawZaps(c, w);

  // Rings
  for (const r of w.rings) {
    if (r.r <= 0) continue;
    const f = Math.max(0, 1 - r.r / r.max);
    c.globalAlpha = 0.25 + f * 0.6;
    c.strokeStyle = r.c ?? (r.k === "bell" ? "#ffe6a8" : r.k === "flare" ? "#ffd77a" : r.k === "wind" ? "#ffffff" : "#ffb36b");
    c.lineWidth = r.k === "bell" ? 4 : r.k === "wind" ? 8 : r.k === "skill" ? 6 : 3;
    c.beginPath();
    c.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    c.stroke();
    if (r.k !== "wind") {
      c.globalAlpha *= 0.35;
      c.lineWidth *= 3;
      c.stroke();
    }
  }
  c.globalAlpha = 1;

  // Screen-only bursts
  for (const b of bursts) {
    const f = b.t / 0.7;
    const e = 1 - (1 - f) ** 3;
    c.globalAlpha = (1 - f) * 0.9;
    c.strokeStyle = b.color;
    c.lineWidth = 6 * (1 - f) + 1;
    c.beginPath();
    c.arc(b.x, b.y, b.max * e, 0, Math.PI * 2);
    c.stroke();
  }
  c.globalAlpha = 1;

  // Damage numbers float up and fade.
  if (nums.length) {
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (const n of nums) {
      const f = n.t / 0.75;
      const y = n.y - 6 - f * 18;
      c.globalAlpha = f < 0.7 ? 1 : (1 - f) / 0.3;
      // Crits pop in large and red-orange, then settle.
      const pop = n.crit ? 1 + Math.max(0, 0.15 - n.t) * 4 : 1;
      c.font = n.crit ? `900 ${Math.round(13 * pop)}px Nunito, system-ui, sans-serif` : n.big ? "900 11px Nunito, system-ui, sans-serif" : "800 8px Nunito, system-ui, sans-serif";
      const txt = n.crit ? `${shortNum(n.v)}!` : shortNum(n.v);
      c.fillStyle = "rgba(20,10,30,0.85)";
      c.fillText(txt, n.x + 0.8, y + 0.8);
      c.fillStyle = n.crit ? "#ff7a3d" : n.big ? "#ffd36b" : "#fff4e0";
      c.fillText(txt, n.x, y);
    }
    c.globalAlpha = 1;
  }

  if (demo()) return;
  hud(c, w, S, stick);
  omenHud(c, w, S);
  propArrows(c, w, S);
  bossHud(c, w, S);
}

function hud(c: CanvasRenderingContext2D, w: World, S: Screen, stick: Stick): void {
  c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  const st = statsOf(w);
  // Health bar under the keeper
  const px = S.w / 2;
  const py = S.h / 2 + 16 * S.s;
  c.fillStyle = "rgba(0,0,0,0.6)";
  c.fillRect(px - 17, py, 34, 4);
  c.fillStyle = w.hp / st.maxHp < 0.3 ? "#ff5a5a" : "#7ee08a";
  c.fillRect(px - 17, py, 34 * Math.max(0, w.hp / st.maxHp), 4);

  // Spark bar across the top
  const need = xpNeed(w.level, w.gen);
  c.fillStyle = "rgba(10,8,26,0.75)";
  c.fillRect(0, 0, S.w, 8);
  c.fillStyle = "#8fe3ff";
  // Long Shadow has no XP: the bar fills toward the next draft pick instead.
  const shadow = w.mode === "shadow";
  if (shadow) c.fillStyle = "#ffd36b";
  c.fillRect(0, 0, S.w * Math.min(1, shadow ? shadowDraftFill(w) : w.xp / need), 8);

  // The keeper's level as a pill with a star, like the counters on the right.
  statPill(c, 8, 11, 21, { glyph: "star", label: "", value: `Lv ${w.level}`, bg: "rgba(10,8,26,0.62)", ink: "#fff4e0", disc: "#8fe3ff", discInk: "#1b1530", size: 14 });
  c.textBaseline = "middle";
  counters(c, w, S, performance.now());
  c.fillStyle = "#fff4e0";
  c.textAlign = "center";
  c.font = "700 20px Fraunces, Georgia, serif";
  // Long Shadow counts down its three minutes.
  const t = shadow ? Math.ceil(SHADOW_TIME - w.t) : Math.floor(w.t);
  c.fillText(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`, S.w / 2, 24);
  // A line under the clock sits there when it clears the weapon row (six icons with a
  // constellation); on a narrow screen it moves above the boss bar instead.
  const packEnd = 10 + 24 * WEAPONS.filter((x) => lv(w.weapons, x.id) > 0).length;
  const under = (label: string, y: number): void => {
    const clear = S.w / 2 - c.measureText(label).width / 2 > packEnd + 6;
    c.fillText(label, S.w / 2, clear ? y : S.h - 52);
  };
  if (shadow) {
    c.font = "800 11px Nunito, system-ui, sans-serif";
    c.fillStyle = "#ffd77a";
    under(`${Math.floor(w.dmg ?? 0).toLocaleString("en")} damage`, 41);
  } else if (w.mode !== "endless" && !w.dawn) {
    c.font = "700 10px Nunito, system-ui, sans-serif";
    c.fillStyle = "rgba(255,244,224,0.7)";
    under(t < DAWN ? `final boss in ${Math.ceil((DAWN - t) / 60)} min` : `kill the ${ENEMIES[finalBoss(w.night)].name.replace(/^The /, "")}`, 40);
  } else if (w.dawn) {
    c.font = "700 10px Nunito, system-ui, sans-serif";
    c.fillStyle = "#ffd77a";
    under("overtime", 40);
  }

  // Slots: weapons then charms. A constellation's fused pair comes first, framed as one slot.
  let x = 10;
  const y = 34;
  const star = starOf(w);
  const pair = star ? [star.a, star.b] : [];
  for (const wp of [...pair.map(weaponById), ...WEAPONS.filter((x) => !pair.includes(x.id))]) {
    const l = lv(w.weapons, wp.id);
    if (!l) continue;
    const up = w.awake.includes(wp.id);
    slot(c, x, y, up ? awakeIcon(wp.id) : weaponIcon(wp.id), lv(w.limit, wp.id) ? `+${lv(w.limit, wp.id)}` : l, up, S.dpr, weaponIcon(wp.id));
    x += 24;
  }
  if (star) starFrame(c, 10, y);
  x = 10;
  for (const ch of CHARMS) {
    const l = lv(w.charms, ch.id);
    if (!l) continue;
    slot(c, x, y + 24, charmIcon(ch.id), l, false, S.dpr);
    x += 24;
  }

  const boss = bossAlive(w);
  if (boss) {
    const bw = Math.min(S.w - 40, 320);
    const bx = (S.w - bw) / 2;
    const by = S.h - 30;
    c.fillStyle = "rgba(10,8,26,0.8)";
    roundRect(c, bx - 4, by - 16, bw + 8, 26, 6);
    c.fill();
    // A boss that cannot fall shows the time left instead of its health; it enrages at the halfway mark all the same.
    const fill = shadow ? 1 - w.t / SHADOW_TIME : boss.hp / boss.max;
    c.fillStyle = "#c44dff";
    c.fillRect(bx, by, bw * Math.max(0, fill), 6);
    c.fillStyle = "#fff4e0";
    c.font = "800 10px Nunito, system-ui, sans-serif";
    c.textAlign = "center";
    bossBarMark(c, w, boss, bx, by, bw, fill);
    c.fillStyle = "#fff4e0";
    c.font = "800 10px Nunito, system-ui, sans-serif";
    c.textAlign = "center";
    c.fillText(w.gen >= 3 ? `${ENEMIES[boss.k].name} · ${bossTitle(boss.k)}` : ENEMIES[boss.k].name, S.w / 2, by - 7);
  }

  if (stick.on) {
    c.strokeStyle = "rgba(255,244,224,0.35)";
    c.lineWidth = 2;
    c.beginPath();
    c.arc(stick.ox, stick.oy, 44, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = "rgba(255,244,224,0.45)";
    c.beginPath();
    c.arc(stick.x, stick.y, 18, 0, Math.PI * 2);
    c.fill();
  }
}

/** One pack slot. fallback is drawn until icon has loaded (an evolved painting arrives on first use). */
/** The constellation's frame: one outline around its two slots, with a star where they meet. */
function starFrame(c: CanvasRenderingContext2D, x: number, y: number): void {
  c.strokeStyle = "#fff1b8";
  c.lineWidth = 1.5;
  roundRect(c, x - 2, y - 2, 49, 25, 7);
  c.stroke();
  const sx = x + 22.5;
  const sy = y - 2;
  c.fillStyle = "#fff1b8";
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 1.6 : 4.5;
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    c.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
  }
  c.closePath();
  c.fill();
}

function slot(c: CanvasRenderingContext2D, x: number, y: number, icon: string, l: number | string, awake: boolean, dpr: number, fallback = icon): void {
  c.fillStyle = awake ? "rgba(255,211,107,0.9)" : "rgba(10,8,26,0.72)";
  roundRect(c, x, y, 21, 21, 5);
  c.fill();
  const im = art(icon, 17 * dpr) ?? art(fallback, 17 * dpr);
  if (im) {
    const dw = (im.width / im.height) * 17;
    c.drawImage(im, x + 10.5 - dw / 2, y + 2, dw, 17);
  }
  c.font = "900 8px Nunito, system-ui, sans-serif";
  c.textAlign = "right";
  c.fillStyle = "rgba(10,8,26,0.85)";
  c.fillText(String(l), x + 21.5, y + 18.5);
  c.fillStyle = "#fff4e0";
  c.fillText(String(l), x + 21, y + 18);
}
