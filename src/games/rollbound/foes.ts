/**
 * Code-drawn enemies. Every enemy is built from a few filled shapes with one
 * dark outline and soft top-down shading, so the cast reads like painted
 * cardboard standees. drawFoe draws at the origin, feet at y = 0,
 * roughly 2r wide and 2.4r tall.
 */
import { roundRect } from "../core/canvas";
import type { Shape } from "./content";

export const INK = "#231b2e";

export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

type C = CanvasRenderingContext2D;

const rgbs = new Map<string, [number, number, number] | null>();

function rgbOf(col: string): [number, number, number] | null {
  let v = rgbs.get(col);
  if (v !== undefined) return v;
  v = null;
  if (/^#[0-9a-f]{6}$/i.test(col)) {
    const n = parseInt(col.slice(1), 16);
    v = [n >> 16, (n >> 8) & 255, n & 255];
  } else {
    const m = /^rgb\((\d+),(\d+),(\d+)\)$/.exec(col);
    if (m) v = [+m[1]!, +m[2]!, +m[3]!];
  }
  rgbs.set(col, v);
  return v;
}

const stops = new Map<string, [string, string, string]>();

/**
 * A fill lit from above: lighter at the top edge, the base colour in the
 * middle and darker at the bottom. Dark ink and odd colour strings stay flat.
 */
export function softFill(c: C, col: string, y0: number, y1: number): string | CanvasGradient {
  if (col === INK || y1 - y0 < 3) return col;
  let st = stops.get(col);
  if (!st) {
    const v = rgbOf(col);
    if (!v) return col;
    const f = (k: number) => {
      const g = (x: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? x * (1 + k) : x + (255 - x) * k)));
      return `rgb(${g(v[0])},${g(v[1])},${g(v[2])})`;
    };
    st = [f(0.28), col, f(-0.3)];
    stops.set(col, st);
  }
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, st[0]);
  g.addColorStop(0.45, st[1]);
  g.addColorStop(1, st[2]);
  return g;
}

function ell(c: C, x: number, y: number, rx: number, ry: number, fill: string, line = true): void {
  c.beginPath();
  c.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2);
  c.fillStyle = line ? softFill(c, fill, y - ry, y + ry) : fill;
  c.fill();
  if (line) c.stroke();
}

function poly(c: C, pts: number[], fill: string, line = true): void {
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  let lo = pts[1]!;
  let hi = pts[1]!;
  for (let i = 2; i < pts.length; i += 2) {
    c.lineTo(pts[i]!, pts[i + 1]!);
    lo = Math.min(lo, pts[i + 1]!);
    hi = Math.max(hi, pts[i + 1]!);
  }
  c.closePath();
  c.fillStyle = line ? softFill(c, fill, lo, hi) : fill;
  c.fill();
  if (line) c.stroke();
}

function rrect(c: C, x: number, y: number, w: number, h: number, rad: number, fill: string, line = true): void {
  roundRect(c, x, y, w, h, rad);
  c.fillStyle = line ? softFill(c, fill, y, y + h) : fill;
  c.fill();
  if (line) c.stroke();
}

/** Two eyes. blink 0..1 closes them; angry tilts brows in. */
function eyes(c: C, x: number, y: number, sep: number, s: number, blink: number, angry = false, glow?: string): void {
  for (const side of [-1, 1]) {
    const ex = x + side * sep;
    if (glow) {
      ell(c, ex, y, s * 0.9, Math.max(0.6, s * 0.5 * (1 - blink)), glow, false);
      continue;
    }
    ell(c, ex, y, s, Math.max(0.8, s * 1.15 * (1 - blink)), "#fffaf0");
    if (blink < 0.6) ell(c, ex + side * -s * 0.15, y + s * 0.2, s * 0.5, s * 0.55, INK, false);
    if (angry) {
      c.beginPath();
      c.moveTo(ex - side * s * 1.2, y - s * 1.6);
      c.lineTo(ex + side * s * 1.1, y - s * 1.0);
      c.stroke();
    }
  }
}

/** Soft floor shadow under a foe. */
export function foeShadow(c: C, r: number): void {
  c.fillStyle = "rgba(20,10,30,0.28)";
  c.beginPath();
  c.ellipse(0, 0, r * 0.95, r * 0.2, 0, 0, Math.PI * 2);
  c.fill();
}

/** t is seconds for idle motion; blink 0..1. */
export function drawFoe(c: C, shape: Shape, color: string, r: number, t: number, blink: number): void {
  const dark = shade(color, -0.35);
  const lite = shade(color, 0.35);
  c.lineWidth = Math.max(2, r * 0.055);
  c.lineJoin = "round";
  c.lineCap = "round";
  c.strokeStyle = INK;
  const bob = Math.sin(t * 2.2) * r * 0.03;
  switch (shape) {
    case "blob": {
      const sq = Math.sin(t * 3) * 0.04;
      c.beginPath();
      c.moveTo(-r * (0.95 + sq), 0);
      c.bezierCurveTo(-r * 1.05, -r * (1.3 - sq), r * 1.05, -r * (1.3 - sq), r * (0.95 + sq), 0);
      c.closePath();
      c.fillStyle = softFill(c, color, -r * 1.3, 0);
      c.fill();
      c.stroke();
      ell(c, -r * 0.35, -r * 0.62, r * 0.18, r * 0.1, lite, false);
      poly(c, [0, -r * 0.95, r * 0.25, -r * 1.25, r * 0.05, -r * 0.92], shade("#5cae4a", 0.1));
      eyes(c, 0, -r * 0.45, r * 0.25, r * 0.13, blink);
      break;
    }
    case "rat": {
      c.beginPath();
      c.moveTo(r * 0.7, -r * 0.2);
      c.quadraticCurveTo(r * 1.4, -r * 0.1, r * 1.2, -r * 0.7);
      c.stroke();
      ell(c, 0, -r * 0.55 + bob, r * 0.7, r * 0.55, color);
      ell(c, -r * 0.45, -r * 1.3 + bob, r * 0.28, r * 0.3, lite);
      ell(c, r * 0.45, -r * 1.3 + bob, r * 0.28, r * 0.3, lite);
      ell(c, 0, -r * 1.05 + bob, r * 0.5, r * 0.42, color);
      poly(c, [-r * 0.15, -r * 0.88 + bob, r * 0.15, -r * 0.88 + bob, 0, -r * 0.62 + bob], dark);
      eyes(c, 0, -r * 1.1 + bob, r * 0.2, r * 0.1, blink, true);
      // Toothpick sword.
      c.lineWidth = r * 0.07;
      c.beginPath();
      c.moveTo(-r * 0.7, -r * 0.4);
      c.lineTo(-r * 1.2, -r * 1.2);
      c.stroke();
      c.lineWidth = Math.max(2, r * 0.055);
      break;
    }
    case "bat": {
      for (const [ox, oy, s] of [[-0.6, -1.2, 0.55], [0.6, -1.4, 0.5], [0, -0.75, 0.7]] as const) {
        const k = r * s;
        const flap = Math.sin(t * 9 + ox * 3) * 0.35;
        const x = ox * r;
        const y = oy * r + Math.sin(t * 3 + ox) * r * 0.08;
        for (const side of [-1, 1]) poly(c, [x, y, x + side * k * 1.3, y - k * (0.5 + flap), x + side * k * 1.1, y + k * 0.1, x + side * k * 0.7, y - k * 0.05, x + side * k * 0.45, y + k * 0.3], color);
        ell(c, x, y, k * 0.45, k * 0.5, dark);
        eyes(c, x, y - k * 0.05, k * 0.18, k * 0.1, 0, false, "#ffd75a");
      }
      break;
    }
    case "shroom": {
      rrect(c, -r * 0.4, -r * 0.95, r * 0.8, r * 0.95, r * 0.25, "#f2e4c8");
      c.beginPath();
      c.ellipse(0, -r * 0.95 + bob, r * 1.05, r * 0.75, 0, Math.PI, 0);
      c.closePath();
      c.fillStyle = softFill(c, color, -r * 1.7, -r * 0.95);
      c.fill();
      c.stroke();
      for (const [x, y, s] of [[-0.5, -1.2, 0.15], [0.2, -1.45, 0.13], [0.6, -1.1, 0.11]] as const) ell(c, x * r, y * r + bob, s * r, s * r * 0.8, "#fff4e8", false);
      eyes(c, 0, -r * 0.55, r * 0.17, r * 0.1, blink);
      break;
    }
    case "ogre": {
      ell(c, 0, -r * 0.75, r * 0.95, r * 0.75, color);
      ell(c, 0, -r * 0.6, r * 0.6, r * 0.45, lite, false);
      ell(c, 0, -r * 1.6 + bob, r * 0.42, r * 0.38, color);
      poly(c, [-r * 0.2, -r * 1.35 + bob, -r * 0.12, -r * 1.55 + bob, -r * 0.04, -r * 1.35 + bob], "#fff4dc");
      poly(c, [r * 0.2, -r * 1.35 + bob, r * 0.12, -r * 1.55 + bob, r * 0.04, -r * 1.35 + bob], "#fff4dc");
      eyes(c, 0, -r * 1.65 + bob, r * 0.15, r * 0.08, blink, true);
      rrect(c, r * 0.75, -r * 1.6, r * 0.28, r * 1.2, r * 0.12, "#8a5a3a");
      break;
    }
    case "bones": {
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.ellipse(0, -r * (0.35 + i * 0.18), r * (0.55 - i * 0.05), r * 0.08, 0, 0, Math.PI);
        c.stroke();
      }
      c.beginPath();
      c.moveTo(0, -r * 1.0);
      c.lineTo(0, -r * 0.2);
      c.stroke();
      ell(c, 0, -r * 1.35 + bob, r * 0.48, r * 0.42, color);
      rrect(c, -r * 0.25, -r * 1.05 + bob, r * 0.5, r * 0.22, r * 0.05, color);
      ell(c, -r * 0.18, -r * 1.38 + bob, r * 0.13, r * 0.15, INK, false);
      ell(c, r * 0.18, -r * 1.38 + bob, r * 0.13, r * 0.15, INK, false);
      ell(c, -r * 0.18, -r * 1.36 + bob, r * 0.04, r * 0.04, "#ff7a5a", false);
      ell(c, r * 0.18, -r * 1.36 + bob, r * 0.04, r * 0.04, "#ff7a5a", false);
      break;
    }
    case "golem":
    case "gargoyle": {
      if (shape === "gargoyle")
        for (const side of [-1, 1]) poly(c, [side * r * 0.5, -r * 1.2, side * r * 1.35, -r * 1.75, side * r * 1.2, -r * 0.9, side * r * 0.6, -r * 0.6], dark);
      rrect(c, -r * 0.8, -r * 1.2, r * 1.6, r * 1.2, r * 0.2, color);
      rrect(c, -r * 0.45, -r * 1.8 + bob, r * 0.9, r * 0.65, r * 0.15, lite);
      if (shape === "gargoyle")
        for (const side of [-1, 1]) poly(c, [side * r * 0.3, -r * 1.75 + bob, side * r * 0.5, -r * 2.1 + bob, side * r * 0.45, -r * 1.7 + bob], dark);
      eyes(c, 0, -r * 1.5 + bob, r * 0.18, r * 0.12, 0, false, shape === "golem" ? "#ffd75a" : "#ff6a5a");
      c.strokeStyle = shade(color, -0.5);
      c.beginPath();
      c.moveTo(-r * 0.2, -r * 0.8);
      c.lineTo(0, -r * 0.5);
      c.lineTo(r * 0.2, -r * 0.8);
      c.stroke();
      c.strokeStyle = INK;
      break;
    }
    case "wisp":
    case "wraith": {
      const wave = Math.sin(t * 4) * r * 0.06;
      c.beginPath();
      c.moveTo(-r * 0.75, -r * 0.3);
      if (shape === "wisp") c.quadraticCurveTo(-r * 0.9, -r * 1.4, 0, -r * 2.1 + wave);
      else c.quadraticCurveTo(-r * 0.95, -r * 1.9, 0, -r * 1.9);
      if (shape === "wisp") c.quadraticCurveTo(r * 0.9, -r * 1.4, r * 0.75, -r * 0.3);
      else c.quadraticCurveTo(r * 0.95, -r * 1.9, r * 0.75, -r * 0.3);
      for (let i = 0; i < 4; i++) c.quadraticCurveTo(r * (0.55 - i * 0.375), -r * 0.05 + (i % 2 ? -wave : wave), r * (0.375 - i * 0.375), -r * 0.3);
      c.closePath();
      c.fillStyle = softFill(c, color, -r * 2.1, 0);
      c.fill();
      c.stroke();
      ell(c, 0, -r * 0.9, r * 0.35, r * 0.45, lite, false);
      if (shape === "wisp") eyes(c, 0, -r * 0.95, r * 0.18, r * 0.1, blink);
      else {
        ell(c, -r * 0.22, -r * 1.25, r * 0.13, r * 0.2, INK, false);
        ell(c, r * 0.22, -r * 1.25, r * 0.13, r * 0.2, INK, false);
        ell(c, 0, -r * 0.85, r * 0.12, r * 0.18 + wave * 0.5, INK, false);
      }
      break;
    }
    case "cultist":
    case "acolyte": {
      poly(c, [-r * 0.85, 0, -r * 0.35, -r * 1.7 + bob, r * 0.35, -r * 1.7 + bob, r * 0.85, 0], color);
      c.beginPath();
      c.ellipse(0, -r * 1.55 + bob, r * 0.45, r * 0.5, 0, 0, Math.PI * 2);
      c.fillStyle = dark;
      c.fill();
      c.stroke();
      ell(c, 0, -r * 1.45 + bob, r * 0.3, r * 0.3, shape === "acolyte" ? "#efe6cf" : "#1a1222", shape === "acolyte");
      if (shape === "acolyte") {
        ell(c, -r * 0.11, -r * 1.5 + bob, r * 0.07, r * 0.09, INK, false);
        ell(c, r * 0.11, -r * 1.5 + bob, r * 0.07, r * 0.09, INK, false);
        c.lineWidth = r * 0.08;
        c.beginPath();
        c.moveTo(r * 0.9, 0);
        c.lineTo(r * 0.9, -r * 2);
        c.stroke();
        ell(c, r * 0.9, -r * 2.05, r * 0.14, r * 0.14, "#9fe39a");
        c.lineWidth = Math.max(2, r * 0.055);
      } else {
        eyes(c, 0, -r * 1.45 + bob, r * 0.12, r * 0.08, 0, false, "#ffcf5a");
        rrect(c, -r * 0.2, -r * 0.95, r * 0.4, r * 0.4, r * 0.08, "#fffaf0");
        ell(c, 0, -r * 0.75, r * 0.05, r * 0.05, INK, false);
      }
      break;
    }
    case "blades": {
      for (const side of [-1, 1]) {
        c.save();
        c.translate(side * r * 0.35, -r * 1.05 + Math.sin(t * 3 + side) * r * 0.08);
        c.rotate(side * 0.5 + Math.sin(t * 2) * 0.08 * side);
        poly(c, [-r * 0.1, r * 0.5, -r * 0.12, -r * 0.8, 0, -r * 1.05, r * 0.12, -r * 0.8, r * 0.1, r * 0.5], color);
        rrect(c, -r * 0.3, r * 0.45, r * 0.6, r * 0.12, r * 0.05, "#c9963a");
        rrect(c, -r * 0.07, r * 0.55, r * 0.14, r * 0.35, r * 0.05, "#5a3a2a");
        c.restore();
      }
      ell(c, 0, -r * 1.05, r * 0.22, r * 0.22, "#ef5b6b");
      break;
    }
    case "drake": {
      for (const side of [-1, 1]) poly(c, [side * r * 0.4, -r * 1.0, side * r * 1.4, -r * 1.6 + Math.sin(t * 3) * r * 0.1, side * r * 1.1, -r * 0.6], dark);
      ell(c, 0, -r * 0.65, r * 0.8, r * 0.62, color);
      ell(c, 0, -r * 0.5, r * 0.45, r * 0.4, "#f6c47a", false);
      ell(c, r * 0.1, -r * 1.45 + bob, r * 0.5, r * 0.4, color);
      for (const side of [-1, 1]) poly(c, [side * r * 0.2, -r * 1.75 + bob, side * r * 0.45, -r * 2.05 + bob, side * r * 0.42, -r * 1.65 + bob], "#f2e4c8");
      eyes(c, r * 0.1, -r * 1.5 + bob, r * 0.18, r * 0.1, blink, true);
      break;
    }
    case "knight":
    case "warden": {
      rrect(c, -r * 0.8, -r * 1.25, r * 1.6, r * 1.25, r * 0.25, color);
      rrect(c, -r * 0.55, -r * 2.0 + bob, r * 1.1, r * 0.85, r * 0.4, shade(color, -0.15));
      rrect(c, -r * 0.4, -r * 1.65 + bob, r * 0.8, r * 0.14, r * 0.05, INK, false);
      eyes(c, 0, -r * 1.58 + bob, r * 0.16, r * 0.1, 0, false, shape === "warden" ? "#ffd75a" : "#a6ff7a");
      if (shape === "knight")
        for (let i = -2; i <= 2; i++) poly(c, [i * r * 0.3 - r * 0.08, -r * 1.25, i * r * 0.3, -r * 1.45, i * r * 0.3 + r * 0.08, -r * 1.25], "#8fd18b");
      else {
        poly(c, [0, -r * 2.0 + bob, -r * 0.15, -r * 2.4 + bob, r * 0.5, -r * 2.25 + bob], "#e0505a");
        c.beginPath();
        c.arc(-r * 0.95, -r * 0.6, r * 0.25, 0, Math.PI * 2);
        c.stroke();
        c.lineWidth = r * 0.09;
        c.beginPath();
        c.moveTo(-r * 0.95, -r * 0.35);
        c.lineTo(-r * 0.95, r * 0);
        c.stroke();
        c.lineWidth = Math.max(2, r * 0.055);
      }
      break;
    }
    case "mirror": {
      for (const side of [-1, 1]) ell(c, side * r * 1.05, -r * 0.9 + Math.sin(t * 2.5 + side) * r * 0.12, r * 0.18, r * 0.22, lite);
      ell(c, 0, -r * 1.15 + bob, r * 0.78, r * 1.05, "#c9963a");
      ell(c, 0, -r * 1.15 + bob, r * 0.62, r * 0.88, color);
      c.save();
      c.beginPath();
      c.ellipse(0, -r * 1.15 + bob, r * 0.62, r * 0.88, 0, 0, Math.PI * 2);
      c.clip();
      c.fillStyle = "rgba(255,255,255,0.35)";
      c.fillRect(-r * 0.7 + ((t * 0.4) % 1) * r * 1.4, -r * 2.2, r * 0.18, r * 2.2);
      c.restore();
      eyes(c, 0, -r * 1.2 + bob, r * 0.22, r * 0.12, blink, true);
      break;
    }
    case "king": {
      poly(c, [-r * 1.0, 0, -r * 0.55, -r * 1.5, r * 0.55, -r * 1.5, r * 1.0, 0], color);
      poly(c, [-r * 0.25, 0, 0, -r * 1.3, r * 0.25, 0], shade(color, 0.3), false);
      ell(c, 0, -r * 1.75 + bob, r * 0.5, r * 0.5, "#1a1222");
      eyes(c, 0, -r * 1.75 + bob, r * 0.18, r * 0.1, 0, false, "#c58cf0");
      poly(c, [-r * 0.45, -r * 2.1 + bob, -r * 0.45, -r * 2.55 + bob, -r * 0.22, -r * 2.3 + bob, 0, -r * 2.65 + bob, r * 0.22, -r * 2.3 + bob, r * 0.45, -r * 2.55 + bob, r * 0.45, -r * 2.1 + bob], "#f4c542");
      ell(c, 0, -r * 2.3 + bob, r * 0.07, r * 0.07, "#ef5b6b", false);
      break;
    }
  }
}

const tops = new Map<Shape, number>();

/**
 * How far above its feet a foe reaches, in units of its radius. Shapes
 * differ a lot (a slime is low, a knight has a plume), so the name and the
 * intent bubble sit just above the real drawing: it is drawn once off screen
 * and the top row with any ink is found.
 */
export function foeTop(shape: Shape): number {
  const known = tops.get(shape);
  if (known !== undefined) return known;
  const R = 40;
  const size = R * 6;
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const c = cv.getContext("2d", { willReadFrequently: true });
  let top = 2.6;
  if (c) {
    c.translate(size / 2, size - R);
    drawFoe(c, shape, "#888888", R, 0, 0);
    const data = c.getImageData(0, 0, size, size).data;
    let row = -1;
    for (let y = 0; y < size && row < 0; y++) {
      for (let x = 0; x < size; x++) {
        if (data[(y * size + x) * 4 + 3]! > 40) {
          row = y;
          break;
        }
      }
    }
    if (row >= 0) top = (size - R - row) / R;
  }
  tops.set(shape, top);
  return top;
}
