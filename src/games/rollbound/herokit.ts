/**
 * Shared pieces of the hero drawing: the look of each class, outline and
 * fill helpers, the weapons and the shield. Every coordinate here is in units
 * of the hero's radius r, because drawHero scales the canvas by r first.
 */
import { INK, shade } from "./paint";

export type C = CanvasRenderingContext2D;
export type Pt = [number, number];

export interface Look {
  cloak: string;
  body: string;
  trim: string;
  skin: string;
  hair: string;
  boots: string;
  pants: string;
  sleeve: string;
  /** Forearm colour: a sleeve, a bracer or bare skin. */
  fore: string;
  /** Hand colour: skin, a glove or a gauntlet. */
  glove: string;
  head: "hood" | "smith" | "wizard" | "helm" | "tricorn" | "mask" | "cowl" | "horns";
  weapon: "sword" | "hammer" | "staff" | "longsword" | "rapier" | "axe" | "flask" | "mace";
  /** What the far hand does: guard, hold a shield, grip a two-handed haft, cast or balance a fencing lunge. */
  off: "guard" | "shield" | "two" | "cast" | "fence";
  garb: "tunic" | "plate" | "robe" | "coat" | "apron" | "leather" | "vestment" | "fur";
  /** Cape length below the neck in r, 0 for none. */
  cape: number;
  /** Colour of the glow in a casting hand. */
  glow?: string;
  style: "swing" | "thrust";
}

export const LOOKS: Record<string, Look> = {
  wanderer: { cloak: "#2f5a46", body: "#7a5f44", trim: "#4a3324", skin: "#e0b48e", hair: "#4a3020", boots: "#3e2b20", pants: "#4b4338", sleeve: "#6a523c", fore: "#5a3a26", glove: "#5a3a26", head: "hood", weapon: "sword", off: "guard", garb: "tunic", cape: 1.2, style: "swing" },
  smith: { cloak: "#6a3a24", body: "#8a5a3a", trim: "#3a2a1e", skin: "#c98d66", hair: "#2e211a", boots: "#33261d", pants: "#4a3d33", sleeve: "#b9a68a", fore: "#c98d66", glove: "#5a3a26", head: "smith", weapon: "hammer", off: "two", garb: "apron", cape: 0, style: "swing" },
  mystic: { cloak: "#3e2c6e", body: "#4f3a8a", trim: "#d9b45a", skin: "#ecc9aa", hair: "#dcd6ea", boots: "#2a2040", pants: "#2e2448", sleeve: "#4f3a8a", fore: "#4f3a8a", glove: "#ecc9aa", head: "wizard", weapon: "staff", off: "cast", glow: "#7af0e0", garb: "robe", cape: 0, style: "swing" },
  knight: { cloak: "#2c4470", body: "#aab4c6", trim: "#6a7488", skin: "#e6bb94", hair: "#a8743a", boots: "#8f9aae", pants: "#3a3f4c", sleeve: "#8f9aae", fore: "#aab4c6", glove: "#8f9aae", head: "helm", weapon: "longsword", off: "shield", garb: "plate", cape: 1.15, style: "swing" },
  gambler: { cloak: "#7a2434", body: "#2a2638", trim: "#d9b45a", skin: "#e2b28c", hair: "#1e1824", boots: "#2a1a1e", pants: "#3a2e2a", sleeve: "#7a2434", fore: "#7a2434", glove: "#f0e8d8", head: "tricorn", weapon: "rapier", off: "fence", garb: "coat", cape: 0, style: "thrust" },
  alchemist: { cloak: "#2a5248", body: "#5c4632", trim: "#c8963a", skin: "#e4b892", hair: "#8a3e22", boots: "#2e2a22", pants: "#3e4434", sleeve: "#3c6a52", fore: "#5c4632", glove: "#3a2e24", head: "mask", weapon: "flask", off: "cast", glow: "#8af06a", garb: "leather", cape: 0.75, style: "swing" },
  cleric: { cloak: "#d9d0b8", body: "#ece5d2", trim: "#c89a34", skin: "#d9a47e", hair: "#4a3020", boots: "#5a4a38", pants: "#6a5e4c", sleeve: "#d9d0b8", fore: "#d9d0b8", glove: "#d9a47e", head: "cowl", weapon: "mace", off: "cast", glow: "#ffe28a", garb: "vestment", cape: 1.1, style: "swing" },
  reaver: { cloak: "#4a1a1e", body: "#4a3a32", trim: "#231c1e", skin: "#d9a07a", hair: "#a3302a", boots: "#261c1c", pants: "#3a2c28", sleeve: "#d9a07a", fore: "#3a2a24", glove: "#d9a07a", head: "horns", weapon: "axe", off: "two", garb: "fur", cape: 0.85, style: "swing" },
};

/** Tip distance of each weapon from the grip, for the swing smear. */
export const REACH: Record<Look["weapon"], number> = { sword: 1.04, longsword: 1.36, rapier: 1.2, hammer: 1.06, axe: 1.1, mace: 0.98, staff: 1.28, flask: 0.42 };

/** Outline width in r units, set once per drawHero call. */
export const PEN = { w: 0.05 };

export function pen(c: C, k = 1): void {
  c.lineWidth = PEN.w * k;
  c.strokeStyle = INK;
}

/** A top-lit vertical gradient: lighter at the top, darker at the bottom. */
export function grad(c: C, col: string, y0: number, y1: number): CanvasGradient | string {
  if (y1 - y0 < 1e-3 || col[0] !== "#") return col;
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, shade(col, 0.22));
  g.addColorStop(0.45, col);
  g.addColorStop(1, shade(col, -0.32));
  return g;
}

export function blob(c: C, x: number, y: number, rx: number, ry: number, fill: string, line = true): void {
  c.beginPath();
  c.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2);
  c.fillStyle = grad(c, fill, y - ry, y + ry);
  c.fill();
  if (line) c.stroke();
}

export function shape(c: C, pts: number[], fill: string, line = true): void {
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
  c.fillStyle = grad(c, fill, lo, hi);
  c.fill();
  if (line) c.stroke();
}

/** A tapered capsule from a to b, w0 and w1 the half widths at each end. */
export function seg(c: C, a: Pt, b: Pt, w0: number, w1: number, fill: string): void {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  c.beginPath();
  c.arc(a[0], a[1], w0, ang + Math.PI / 2, ang + Math.PI * 1.5);
  c.arc(b[0], b[1], w1, ang - Math.PI / 2, ang + Math.PI / 2);
  c.closePath();
  c.fillStyle = grad(c, fill, Math.min(a[1], b[1]) - w0, Math.max(a[1], b[1]) + w1);
  c.fill();
  c.stroke();
}

/** A thin detail line in a translucent colour. */
export function line(c: C, pts: number[], col: string, k = 0.6): void {
  c.save();
  c.strokeStyle = col;
  c.lineWidth = PEN.w * k;
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.stroke();
  c.restore();
}

/** Two-bone reach: the joint between a and b for bones l1 and l2, bent to side s (1 or -1). */
export function ik(a: Pt, b: Pt, l1: number, l2: number, s: number): Pt {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.max(Math.abs(l1 - l2) + 1e-3, Math.min(l1 + l2 - 1e-3, Math.hypot(dx, dy)));
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  return [a[0] + ux * along - uy * h * s, a[1] + uy * along + ux * h * s];
}

/** A soft additive glow, radius rad, for magic and hot metal. */
export function glow(c: C, x: number, y: number, rad: number, col: string, a: number): void {
  c.save();
  c.globalCompositeOperation = "lighter";
  // Multiplies the inherited alpha, so a fading sprite fades its glows too.
  c.globalAlpha *= Math.max(0, Math.min(1, a));
  const g = c.createRadialGradient(x, y, 0, x, y, rad);
  g.addColorStop(0, col);
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, rad, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

const STEEL = "#c3cad6";
const GOLD = "#c89a34";
const WOOD = "#6a4630";
const LEATHER = "#4a2e22";

function blade(c: C, w: number, len: number): void {
  shape(c, [-w, -0.12, w, -0.12, w * 0.85, -len + 0.14, 0, -len, -w * 0.85, -len + 0.14], "#dfe5ee");
  line(c, [0, -0.17, 0, -len + 0.2], "rgba(70,80,100,0.55)", 0.55);
  line(c, [w * 0.6, -0.16, w * 0.5, -len + 0.16], "rgba(255,255,255,0.85)", 0.45);
}

function grip(c: C, len: number): void {
  shape(c, [-0.036, len, 0.036, len, 0.036, -0.1, -0.036, -0.1], LEATHER);
  for (let y = -0.04; y < len - 0.02; y += 0.065) line(c, [-0.036, y + 0.03, 0.036, y], "rgba(0,0,0,0.45)", 0.45);
  blob(c, 0, len + 0.04, 0.055, 0.05, GOLD);
}

function haft(c: C, top: number, bottom: number, w = 0.042): void {
  shape(c, [-w, bottom, w, bottom, w * 0.9, top, -w * 0.9, top], WOOD);
  line(c, [-w * 0.3, bottom - 0.05, -w * 0.2, top + 0.1], "rgba(255,230,190,0.3)", 0.45);
  // Leather wrap where the hands go.
  shape(c, [-w * 1.12, 0.3, w * 1.12, 0.3, w * 1.12, -0.06, -w * 1.12, -0.06], LEATHER);
  for (let y = -0.02; y < 0.28; y += 0.07) line(c, [-w * 1.12, y + 0.04, w * 1.12, y], "rgba(0,0,0,0.45)", 0.45);
}

/** The weapon held in the near hand, grip at the origin, pointing up (-y). */
export function weapon(c: C, k: Look, t: number, power: number): void {
  const kind = k.weapon;
  if (kind === "sword" || kind === "longsword") {
    const long = kind === "longsword";
    blade(c, long ? 0.075 : 0.066, long ? 1.36 : 1.04);
    shape(c, [-0.24, -0.09, -0.06, -0.12, 0.06, -0.12, 0.24, -0.09, 0.27, -0.15, 0.22, -0.19, -0.22, -0.19, -0.27, -0.15], GOLD);
    blob(c, 0, -0.15, 0.04, 0.035, long ? "#4a7ad0" : "#b03a3a");
    grip(c, long ? 0.24 : 0.13);
    return;
  }
  if (kind === "rapier") {
    blade(c, 0.032, 1.2);
    c.beginPath();
    c.arc(0, -0.05, 0.14, Math.PI * 0.85, Math.PI * 2.15);
    c.stroke();
    c.save();
    c.strokeStyle = GOLD;
    c.lineWidth = PEN.w * 0.55;
    c.stroke();
    c.restore();
    c.beginPath();
    c.moveTo(0.12, -0.08);
    c.quadraticCurveTo(0.2, 0.08, 0.02, 0.17);
    c.stroke();
    shape(c, [-0.18, -0.1, 0.18, -0.1, 0.18, -0.14, -0.18, -0.14], GOLD);
    grip(c, 0.13);
    return;
  }
  if (kind === "hammer") {
    haft(c, -0.82, 0.38);
    shape(c, [-0.065, -0.7, 0.065, -0.7, 0.065, -0.78, -0.065, -0.78], GOLD);
    shape(c, [-0.14, -0.84, -0.36, -0.94, -0.14, -1.02], "#7d8596");
    shape(c, [-0.14, -0.77, 0.27, -0.77, 0.27, -1.09, -0.14, -1.09], "#8e96a6");
    shape(c, [0.27, -0.74, 0.36, -0.76, 0.36, -1.1, 0.27, -1.12], "#6a7282");
    line(c, [-0.1, -0.8, 0.24, -0.8], "rgba(255,255,255,0.55)", 0.5);
    for (const x of [-0.06, 0.18]) blob(c, x, -0.93, 0.022, 0.022, GOLD, false);
    shape(c, [-0.04, -1.09, 0.04, -1.09, 0, -1.2], "#7d8596");
    if (power > 0) glow(c, 0.32, -0.93, 0.3, "#ffb060", power * 0.5);
    return;
  }
  if (kind === "axe") {
    haft(c, -1.04, 0.38);
    c.beginPath();
    c.moveTo(0.04, -0.6);
    c.quadraticCurveTo(0.3, -0.58, 0.44, -0.46);
    c.quadraticCurveTo(0.6, -0.8, 0.46, -1.16);
    c.quadraticCurveTo(0.3, -1.0, 0.04, -0.98);
    c.closePath();
    c.fillStyle = grad(c, STEEL, -1.16, -0.46);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(0.42, -0.52);
    c.quadraticCurveTo(0.55, -0.8, 0.44, -1.08);
    c.save();
    c.strokeStyle = "rgba(255,255,255,0.8)";
    c.lineWidth = PEN.w * 0.6;
    c.stroke();
    c.restore();
    shape(c, [-0.04, -0.72, -0.3, -0.8, -0.04, -0.88], "#8e96a6");
    for (const y of [-0.68, -0.9]) blob(c, 0.1, y, 0.022, 0.022, "#5a5a66", false);
    shape(c, [-0.045, -1.04, 0.045, -1.04, 0, -1.16], "#8e96a6");
    return;
  }
  if (kind === "mace") {
    haft(c, -0.62, 0.22, 0.04);
    shape(c, [-0.06, -0.58, 0.06, -0.58, 0.06, -0.66, -0.06, -0.66], GOLD);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const x = Math.sin(a) * 0.17;
      const y = -0.82 - Math.cos(a) * 0.17;
      shape(c, [x * 0.4 - 0.04, -0.82 + (y + 0.82) * 0.4, x * 0.4 + 0.04, -0.82 + (y + 0.82) * 0.4, x * 1.45, -0.82 + (y + 0.82) * 1.45], "#8e96a6");
    }
    blob(c, 0, -0.82, 0.13, 0.13, "#a8b0bc");
    blob(c, 0, -0.82, 0.05, 0.05, GOLD);
    shape(c, [-0.04, -0.94, 0.04, -0.94, 0, -1.06], "#8e96a6");
    if (power > 0) glow(c, 0, -0.82, 0.36, k.glow ?? "#ffe28a", power * 0.6);
    return;
  }
  if (kind === "staff") {
    shape(c, [-0.04, 0.56, 0.04, 0.56, 0.046, -0.92, -0.046, -0.92], WOOD);
    for (const y of [0.2, -0.36]) blob(c, 0.04, y, 0.03, 0.022, shade(WOOD, -0.2), false);
    shape(c, [-0.05, 0.02, 0.05, 0.02, 0.05, -0.06, -0.05, -0.06], k.trim);
    // Two curled branches cradle a cut crystal.
    c.beginPath();
    c.moveTo(-0.03, -0.9);
    c.bezierCurveTo(-0.22, -1.0, -0.2, -1.24, -0.06, -1.32);
    c.moveTo(0.03, -0.9);
    c.bezierCurveTo(0.22, -1.0, 0.2, -1.24, 0.06, -1.32);
    c.lineWidth = PEN.w * 2.2;
    c.stroke();
    c.lineWidth = PEN.w * 1.1;
    c.strokeStyle = WOOD;
    c.stroke();
    pen(c);
    const g = k.glow ?? "#7af0e0";
    glow(c, 0, -1.12, 0.3 + power * 0.25, g, 0.55 + Math.sin(t * 3) * 0.12 + power * 0.4);
    shape(c, [0, -1.3, 0.09, -1.13, 0, -0.96, -0.09, -1.13], g);
    line(c, [0, -1.28, -0.05, -1.13, 0, -0.98], "rgba(255,255,255,0.8)", 0.5);
    return;
  }
  // The alchemist's flask, held round the body and thrown on the swing.
  c.save();
  c.shadowColor = k.glow ?? "#8af06a";
  c.shadowBlur = 12 + Math.sin(t * 4) * 3;
  blob(c, 0, -0.1, 0.19, 0.18, "#cfe6e8");
  c.restore();
  c.save();
  c.beginPath();
  c.ellipse(0, -0.1, 0.19, 0.18, 0, 0, Math.PI * 2);
  c.clip();
  const lv = -0.12 + Math.sin(t * 3) * 0.015;
  c.fillStyle = k.glow ?? "#8af06a";
  c.fillRect(-0.3, lv, 0.6, 0.3);
  c.restore();
  pen(c);
  c.beginPath();
  c.ellipse(0, -0.1, 0.19, 0.18, 0, 0, Math.PI * 2);
  c.stroke();
  shape(c, [-0.055, -0.26, 0.055, -0.26, 0.05, -0.4, -0.05, -0.4], "#cfe6e8");
  shape(c, [-0.065, -0.38, 0.065, -0.38, 0.055, -0.47, -0.055, -0.47], "#8a5a36");
  blob(c, -0.07, -0.16, 0.04, 0.03, "#ffffff", false);
  const b = (t * 0.8) % 1;
  blob(c, 0.04, -0.06 - b * 0.12, 0.025 * (1 - b), 0.025 * (1 - b), "#e8ffd8", false);
}

/** The knight's heater shield, centred on the far hand. */
export function shield(c: C, k: Look): void {
  shape(c, [-0.3, -0.36, 0.27, -0.36, 0.27, 0.04, -0.015, 0.4, -0.3, 0.04], "#9aa2b4");
  shape(c, [-0.25, -0.31, 0.22, -0.31, 0.22, 0.03, -0.015, 0.33, -0.25, 0.03], k.cloak, false);
  // A gold chevron and a boss, with the steel rim's highlight.
  shape(c, [-0.25, 0.02, -0.015, -0.16, 0.22, 0.02, 0.22, 0.11, -0.015, -0.07, -0.25, 0.11], "#d9b45a");
  blob(c, -0.015, -0.2, 0.05, 0.05, "#d9b45a");
  line(c, [-0.27, -0.33, 0.24, -0.33], "rgba(255,255,255,0.6)", 0.5);
}
