import { TOUGH_GEN, lv } from "./content";
import { weaponNow, type Item, type World } from "./world";
import { art, glow, rgb, url } from "./art";
import { beamFrom, sealAt } from "./arsenal";
import { PROP_R } from "./props";
import { coinIcon } from "./hud-counters";
import { pointTo } from "./omen-draw";
import type { Screen } from "./draw";

/**
 * Drawing for the second arsenal (generation 7) and the night's props and coins:
 * Moonbeams, Storm Jar bolts, Paper Seals, paper lanterns, shrine urns and ember coins.
 */

const BEAM = rgb("#d8e4ff");
/** A Moon Pool's glow: cool blue where embers burn warm. */
export const POOL = rgb("#7fb8ff");
const LAMP = rgb("#ffcf7a");
const COIN = rgb("#ffd36b");

type InView = (x: number, y: number, pad: number) => boolean;

function glowAt(c: CanvasRenderingContext2D, color: string, x: number, y: number, r: number): void {
  c.drawImage(glow(color), x - r, y - r, r * 2, r * 2);
}

/** How far from the keeper's lantern a Moonbeam starts to show. */
const KEEPER_GAP = 10;
/** Over how many steps past that it fades in to full strength. */
const KEEPER_FADE = 26;

/** A Moon Pool's still surface: a thin bright rim over its glow, so it reads as water, not fire. */
export function poolRim(c: CanvasRenderingContext2D, w: World, x: number, y: number, r: number, life: number): void {
  const fade = Math.min(1, life * 1.5);
  // A thin sheet of water, so the slowing ground is plain to see even in the dark.
  c.globalAlpha = fade * 0.22;
  c.fillStyle = "#6fa8ff";
  c.beginPath();
  c.ellipse(x, y, r, r * 0.92, 0, 0, Math.PI * 2);
  c.fill();
  c.globalAlpha = fade * 0.6;
  c.strokeStyle = "#cfe6ff";
  c.lineWidth = 1.2;
  c.beginPath();
  c.ellipse(x, y, r, r * 0.92, 0, 0, Math.PI * 2);
  c.stroke();
  // A ripple that widens and fades on a loop.
  // Wrapped into [0, 1): west of the origin the raw phase is negative, and a negative radius throws.
  const f = (((w.t * 0.8 + x * 0.013) % 1) + 1) % 1;
  c.globalAlpha *= 1 - f;
  c.beginPath();
  c.ellipse(x, y, r * f, r * f * 0.92, 0, 0, Math.PI * 2);
  c.stroke();
  c.globalAlpha = 1;
}

/** Paper lanterns and shrine urns, standing where they were set down. */
export function drawProps(c: CanvasRenderingContext2D, w: World, k: number, inView: InView): void {
  if (!w.props?.length) return;
  for (const p of w.props) {
    if (!inView(p.x, p.y, 24)) continue;
    const H = p.k === "lantern" ? 22 : 18;
    if (p.k === "lantern") {
      c.globalCompositeOperation = "lighter";
      c.globalAlpha = 0.45 + Math.sin(w.t * 3 + p.x) * 0.12;
      glowAt(c, LAMP, p.x, p.y - H * 0.45, H * 1.2);
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
    }
    const im = art(url(`prop-${p.k}`), H * k);
    const sway = p.k === "lantern" ? Math.sin(w.t * 2 + p.y) * 0.05 : 0;
    c.save();
    c.translate(p.x, p.y + PROP_R * 0.35);
    c.rotate(sway);
    if (im) {
      const dw = (im.width / im.height) * H;
      c.drawImage(im, -dw / 2, -H, dw, H);
    } else {
      c.fillStyle = p.k === "lantern" ? "#ff8a5c" : "#8d6e52";
      c.fillRect(-6, -H, 12, H);
    }
    c.restore();
  }
}

/** Over the darkness: a lantern prop's flame stays visible at the edge of the light, so it can be found. */
export function propBeacons(c: CanvasRenderingContext2D, w: World, inView: InView): void {
  if (!w.props?.length) return;
  c.globalCompositeOperation = "lighter";
  for (const p of w.props) {
    if (!inView(p.x, p.y, 24)) continue;
    c.globalAlpha = (p.k === "lantern" ? 0.35 : 0.18) + Math.sin(w.t * 3 + p.x) * 0.08;
    glowAt(c, p.k === "lantern" ? LAMP : COIN, p.x, p.y - 8, p.k === "lantern" ? 16 : 11);
  }
  c.globalAlpha = 1;
  c.globalCompositeOperation = "source-over";
}

/**
 * A prop beyond the screen (a wide light spawns them past its edge) gets an edge
 * arrow like the shrines and treasure moths, placed clear of the HUD, so none is left unseen.
 */
export function propArrows(c: CanvasRenderingContext2D, w: World, S: Screen): void {
  for (const p of w.props ?? []) pointTo(c, w, S, p.x, p.y, p.k === "lantern" ? LAMP : COIN, 0.85);
}

/** An ember coin stack: one coin, or two overlapping for a bigger stack. */
export function drawCoin(c: CanvasRenderingContext2D, w: World, it: Item): void {
  const b = Math.sin(w.t * 5 + it.x) * 1.5;
  const spin = Math.abs(Math.cos(w.t * 3 + it.y));
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = 0.4;
  glowAt(c, COIN, it.x, it.y, 9);
  c.globalAlpha = 1;
  c.globalCompositeOperation = "source-over";
  const im = coinIcon();
  const n = (it.v ?? 1) >= 3 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const s = 8 - i;
    const sw = s * (0.35 + spin * 0.65);
    c.drawImage(im, it.x - sw / 2 + i * 4 - (n - 1) * 2, it.y - s / 2 + b - i * 2, sw, s);
  }
}

/**
 * How far a ray from (x, y) along (ux, uy) runs before it leaves the box grown by `pad` on every
 * side, or -1 when it never crosses that box. Works when the ray starts outside the box too.
 */
function toEdge(x: number, y: number, ux: number, uy: number, box: ViewBox, pad: number): number {
  let t0 = 0;
  let t1 = Infinity;
  for (const [p, u, lo, hi] of [
    [x, ux, box.x0 - pad, box.x1 + pad],
    [y, uy, box.y0 - pad, box.y1 + pad],
  ] as const) {
    if (Math.abs(u) < 1e-9) {
      if (p < lo || p > hi) return -1;
      continue;
    }
    const a = (lo - p) / u;
    const b = (hi - p) / u;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  }
  return t0 <= t1 ? t1 : -1;
}

/** The part of the field on screen, in world units. */
export interface ViewBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Moonbeams: a soft wide band with a bright core, fading in and out. From generation 13 a beam
 * is drawn only up to a little short of the screen edge, so on a narrow phone a big Moon Cross
 * still shows its tips instead of bright lines running off every side. It still burns its full
 * length.
 */
export function drawBeams(c: CanvasRenderingContext2D, w: World, box?: ViewBox): void {
  if (!w.beams?.length) return;
  c.globalCompositeOperation = "lighter";
  c.lineCap = "round";
  // Lighter blending adds the beams up: past six at once the soft bands dim, so a
  // full Moon Cross with Mirror Seals does not wash the whole field out.
  const crowd = Math.min(1, Math.sqrt(6 / w.beams.length));
  for (const b of w.beams) {
    const [bx, by] = beamFrom(w, b);
    const ux = Math.cos(b.a);
    const uy = Math.sin(b.a);
    // A beam from the lantern is drawn from a step out, so several of them do not
    // pile into a white blot over the keeper (lighter blending adds them up).
    const s0 = b.x === undefined ? KEEPER_GAP : 0;
    const x0 = bx + ux * s0;
    const y0 = by + uy * s0;
    // The box is grown by the beam's soft band, so a beam just off screen whose band still
    // shows is clipped too; one that misses even that box is not drawn.
    const pad = b.wd * 2;
    const edge = box && w.gen >= TOUGH_GEN ? toEdge(bx, by, ux, uy, box, pad) : Infinity;
    if (edge < 0) continue;
    const len = Math.min(b.len, Math.max(s0 + 24, edge - pad - b.wd * 1.6 - 6));
    const x1 = bx + ux * len;
    const y1 = by + uy * len;
    const f = Math.min(1, b.life * 4);
    const pulse = 0.85 + Math.sin(w.t * 30 + b.a * 7) * 0.15;
    // From the lantern the beam rises out of nothing over its first steps.
    const paint = (color: string): string | CanvasGradient => {
      if (!s0) return color;
      const g = c.createLinearGradient(x0, y0, x0 + ux * KEEPER_FADE, y0 + uy * KEEPER_FADE);
      g.addColorStop(0, `${color}00`);
      g.addColorStop(1, color);
      return g;
    };
    c.globalAlpha = 0.16 * f * crowd;
    c.strokeStyle = paint("#9fb8ff");
    c.lineWidth = b.wd * 2;
    line(c, x0, y0, x1, y1);
    c.globalAlpha = 0.38 * f * pulse * crowd;
    c.strokeStyle = paint("#d8e4ff");
    c.lineWidth = b.wd * 0.9;
    line(c, x0, y0, x1, y1);
    c.globalAlpha = 0.8 * f;
    c.strokeStyle = paint("#ffffff");
    c.lineWidth = Math.max(1.5, b.wd * 0.3);
    line(c, x0, y0, x1, y1);
    c.globalAlpha = 0.4 * f * crowd;
    glowAt(c, BEAM, x1, y1, b.wd * 1.6);
  }
  c.lineCap = "butt";
  c.globalAlpha = 1;
  c.globalCompositeOperation = "source-over";
}

function line(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): void {
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
}

/**
 * Storm Jar bolts: a jagged line through every target. The kinks are a stable
 * pattern per bolt (from its first point), so a bolt does not crawl while it shows.
 */
export function drawZaps(c: CanvasRenderingContext2D, w: World): void {
  if (!w.zaps?.length) return;
  c.globalCompositeOperation = "lighter";
  c.lineJoin = "round";
  for (const z of w.zaps) {
    const f = Math.min(1, z.life / 0.12);
    const pts = jag(z.p);
    c.globalAlpha = 0.35 * f;
    c.strokeStyle = "#7fc8ff";
    c.lineWidth = 5;
    poly(c, pts);
    c.globalAlpha = f;
    c.strokeStyle = "#f2fbff";
    c.lineWidth = 1.6;
    poly(c, pts);
  }
  c.lineJoin = "miter";
  c.globalAlpha = 1;
  c.globalCompositeOperation = "source-over";
}

function jag(p: number[]): number[] {
  const out = [p[0]!, p[1]!];
  let seed = Math.abs(Math.floor(p[0]! * 7 + p[1]! * 13)) + 1;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647 - 0.5;
  };
  for (let i = 2; i + 1 < p.length; i += 2) {
    const x0 = p[i - 2]!;
    const y0 = p[i - 1]!;
    const x1 = p[i]!;
    const y1 = p[i + 1]!;
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const nx = -(y1 - y0) / len;
    const ny = (x1 - x0) / len;
    const steps = Math.max(2, Math.min(6, Math.round(len / 18)));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const off = rnd() * Math.min(14, len * 0.25);
      out.push(x0 + (x1 - x0) * t + nx * off, y0 + (y1 - y0) * t + ny * off);
    }
    out.push(x1, y1);
  }
  return out;
}

function poly(c: CanvasRenderingContext2D, p: number[]): void {
  c.beginPath();
  c.moveTo(p[0]!, p[1]!);
  for (let i = 2; i + 1 < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
  c.stroke();
}

/**
 * Paper Seals: a ready seal is a bright paper strip with a red stamp; a burst
 * one is a faint outline that fills back in as it comes back.
 */
export function drawSeals(c: CanvasRenderingContext2D, w: World): void {
  if (!lv(w.weapons, "seal") || !w.seal) return;
  const s = weaponNow(w, "seal");
  const n = s.count;
  const awake = w.awake.includes("seal");
  for (let i = 0; i < n; i++) {
    const [x, y] = sealAt(w, i, n);
    const cd = w.seal.cd[i] ?? 0;
    const ready = cd <= 0;
    const back = ready ? 1 : Math.max(0, Math.min(1, 1 - cd / s.cd));
    const a = (w.seal.a + (i / n) * Math.PI * 2) * 0.5 + Math.sin(w.t * 4 + i) * 0.15;
    c.save();
    c.translate(x, y + Math.sin(w.t * 3 + i * 1.7) * 1.5);
    c.rotate(a);
    if (ready) {
      c.globalCompositeOperation = "lighter";
      c.globalAlpha = 0.35;
      glowAt(c, awake ? COIN : LAMP, 0, 0, 12);
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.fillStyle = "#fff3d6";
      c.strokeStyle = "#8a5a2a";
      c.lineWidth = 0.8;
      c.fillRect(-3.5, -6, 7, 12);
      c.strokeRect(-3.5, -6, 7, 12);
      c.fillStyle = "#d9442e";
      c.beginPath();
      c.arc(0, -1, 2, 0, Math.PI * 2);
      c.fill();
      c.fillRect(-0.5, 1.5, 1, 3.2);
    } else {
      c.globalAlpha = 0.15 + back * 0.35;
      c.strokeStyle = "#fff3d6";
      c.lineWidth = 0.8;
      c.setLineDash([2, 2]);
      c.strokeRect(-3.5, -6, 7, 12);
      c.setLineDash([]);
      // The seal fills back in from the bottom.
      c.fillStyle = "#fff3d6";
      c.fillRect(-3.5, 6 - 12 * back, 7, 12 * back);
      c.globalAlpha = 1;
    }
    c.restore();
  }
}
