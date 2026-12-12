/**
 * Shared pieces of the enemy drawings. Every foe is drawn in units of its
 * radius r (drawFoe scales the canvas first), feet at y = 0, facing left
 * towards the hero. The helpers here add the details that make a foe read
 * as a threat instead of a toy: lit slit eyes, fangs, claws and texture.
 */
import { INK, shade } from "./paint";
import { PEN, blob, glow, line, seg, shape, type C, type Pt } from "./herokit";

export { INK, shade };
export { PEN, blob, glow, grad, line, seg, shape, type C, type Pt } from "./herokit";

/** One frame of a foe: time, blink, attack strike 0..1 and hurt recoil 0..1. */
export interface F {
  t: number;
  /** 1 while the eyes are shut. */
  b: number;
  /** Strike strength, 0 at rest, 1 at the peak of an attack. */
  k: number;
  /** Recoil from a hit, 1 just after the hit, fading to 0. */
  h: number;
  col: string;
  dark: string;
  lite: string;
  /** Slow idle bob, about -0.04..0.04. */
  bob: number;
}

/** #rrggbb as is, rgb(r, g, b) converted, anything else a neutral grey. */
function toHex(col: string): string {
  if (/^#[0-9a-f]{6}$/i.test(col)) return col;
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(col);
  if (!m) return "#888888";
  return "#" + [m[1], m[2], m[3]].map((v) => Math.min(255, Number(v)).toString(16).padStart(2, "0")).join("");
}

export function frame(col: string, t: number, blink: number, atk: number, hurt: number): F {
  const hex = toHex(col);
  return {
    t,
    b: blink,
    k: atk > 0 && atk < 1 ? Math.sin(atk * Math.PI) : 0,
    h: Math.max(0, Math.min(1, hurt)),
    col: hex,
    dark: shade(hex, -0.38),
    lite: shade(hex, 0.32),
    bob: Math.sin(t * 2.2) * 0.035,
  };
}

/**
 * A narrow, glowing eye. w is its half width; tilt slants it down towards
 * the snout for a scowl. A hit squeezes it, a blink shuts it.
 */
export function eye(c: C, x: number, y: number, w: number, col: string, f: F, tilt = 0.3): void {
  const open = Math.max(0.08, (1 - f.b) * (1 - f.h * 0.7));
  glow(c, x, y, w * 3.2, col, 0.5 * open);
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.beginPath();
  c.moveTo(-w, 0);
  c.quadraticCurveTo(0, -w * 0.9 * open, w, 0);
  c.quadraticCurveTo(0, w * 0.55 * open, -w, 0);
  c.closePath();
  c.fillStyle = INK;
  c.lineWidth = PEN.w * 0.9;
  c.strokeStyle = INK;
  c.stroke();
  c.fillStyle = col;
  c.fill();
  // Hot core and a pinprick glint.
  c.beginPath();
  c.ellipse(-w * 0.15, -w * 0.05 * open, w * 0.32, w * 0.3 * open, 0, 0, Math.PI * 2);
  c.fillStyle = "#fffbe8";
  c.fill();
  c.restore();
}

/** A heavy brow ridge over an eye, angled down towards the front. */
export function brow(c: C, x: number, y: number, w: number, fill: string, f: F): void {
  const d = 0.06 * f.k - 0.05 * f.h;
  shape(c, [x - w * 1.2, y - w * 0.15 + d, x + w * 1.1, y - w * 0.75, x + w * 1.2, y - w * 0.3, x - w * 0.9, y + w * 0.25 + d], fill);
}

/** Fangs along the line from (x0,y0) to (x1,y1), pointing dir (1 down, -1 up). */
export function fangs(c: C, x0: number, y0: number, x1: number, y1: number, n: number, len: number, dir = 1, col = "#efe6cf"): void {
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const b = (i + 1) / n;
    const m = (a + b) / 2;
    const l = len * (i % 2 ? 0.65 : 1);
    shape(c, [x0 + (x1 - x0) * a, y0 + (y1 - y0) * a, x0 + (x1 - x0) * m, y0 + (y1 - y0) * m + l * dir, x0 + (x1 - x0) * b, y0 + (y1 - y0) * b], col);
  }
}

/** A curved claw from (x,y), pointing ang (radians, 0 = right), length l. */
export function claw(c: C, x: number, y: number, ang: number, l: number, col = "#e8dcc0"): void {
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const w = l * 0.28;
  shape(c, [x - sa * w, y + ca * w, x + ca * l * 0.6 - sa * w * 0.3, y + sa * l * 0.6 + ca * w * 0.3 + l * 0.12, x + ca * l, y + sa * l + l * 0.2, x + ca * l * 0.5, y + sa * l * 0.5 - l * 0.02, x + sa * w, y - ca * w], col);
}

/** Short texture strokes (fur, scales, cracks), spread deterministically over a box. */
export function hatch(c: C, x: number, y: number, w: number, h: number, n: number, len: number, ang: number, col: string, seed = 1): void {
  c.save();
  c.strokeStyle = col;
  c.lineWidth = PEN.w * 0.55;
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const u = frac(Math.sin((i + 1) * 12.9898 * seed) * 43758.5453);
    const v = frac(Math.sin((i + 1) * 78.233 * seed) * 12543.123);
    const px = x + u * w;
    const py = y + v * h;
    const a = ang + (u - 0.5) * 0.5;
    c.moveTo(px, py);
    c.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
  }
  c.stroke();
  c.restore();
}

function frac(v: number): number {
  return v - Math.floor(v);
}

/** Small round spots, for warts, rivets and spores. */
export function dots(c: C, pts: number[], rad: number, col: string, line = false): void {
  for (let i = 0; i < pts.length; i += 2) blob(c, pts[i]!, pts[i + 1]!, rad, rad, col, line);
}

/** A row of spikes along the polyline pts, each height h, pointing away (side 1 = left of travel). */
export function spikes(c: C, pts: number[], h: number, col: string, side = 1): void {
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const x0 = pts[i]!;
    const y0 = pts[i + 1]!;
    const x1 = pts[i + 2]!;
    const y1 = pts[i + 3]!;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const l = Math.hypot(dx, dy) || 1;
    const nx = (dy / l) * side;
    const ny = (-dx / l) * side;
    shape(c, [x0, y0, (x0 + x1) / 2 + nx * h, (y0 + y1) / 2 + ny * h, x1, y1], col);
  }
}

/** A dark open mouth between two jaw lines, with a hint of red inside. */
export function maw(c: C, pts: number[]): void {
  shape(c, pts, "#3a0f1a");
}

/** Rim light: a thin bright stroke along the top-left of the last path. */
export function rim(c: C, pts: number[], col = "rgba(255,240,220,0.4)"): void {
  line(c, pts, col, 0.8);
}

/** A ground shadow under the feet, rx wide. */
export function contact(c: C, rx: number): void {
  c.fillStyle = "rgba(10,5,20,0.35)";
  c.beginPath();
  c.ellipse(0, 0, rx, rx * 0.16, 0, 0, Math.PI * 2);
  c.fill();
}

export const BONE = "#e6dcc2";
export const IRON = "#6f7684";
export const STEEL = "#b8c0cc";
export const GOLD = "#d4a640";
export const CLOTH = "#2e2433";
export const EMBER = "#ff9a4a";
export const HEX = "#c58cf0";
export const TOXIC = "#a6f06a";

/** A chain of tapered segments through pts, w0 at the start and w1 at the end. */
export function limb(c: C, pts: Pt[], w0: number, w1: number, fill: string): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = i / (pts.length - 1);
    const b = (i + 1) / (pts.length - 1);
    seg(c, pts[i]!, pts[i + 1]!, w0 + (w1 - w0) * a, w0 + (w1 - w0) * b, fill);
  }
}

/** A thick outlined curve through pts: an ink pass, then the colour on top. */
export function rope(c: C, pts: number[], w: number, col: string): void {
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i + 3 < pts.length; i += 4) c.quadraticCurveTo(pts[i]!, pts[i + 1]!, pts[i + 2]!, pts[i + 3]!);
  c.strokeStyle = INK;
  c.lineWidth = w + PEN.w * 2;
  c.stroke();
  c.strokeStyle = col;
  c.lineWidth = w;
  c.stroke();
  c.restore();
}

/** Run fn in a frame moved to (x,y) and turned by a radians. */
export function at(c: C, x: number, y: number, a: number, fn: () => void): void {
  c.save();
  c.translate(x, y);
  if (a) c.rotate(a);
  fn();
  c.restore();
}
