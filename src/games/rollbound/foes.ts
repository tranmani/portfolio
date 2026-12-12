/**
 * Code-drawn enemies. Each shape is a hand-built illustration in one of the
 * foe* files, drawn in units of its radius with one dark outline, gradient
 * shading and its own idle, attack and hurt motion. drawFoe draws at the
 * origin, feet at y = 0, roughly 2r wide and 2.4r tall, facing left.
 */
import type { Shape } from "./content";

export { INK, shade, softFill } from "./paint";
import { INK } from "./paint";
import { PEN, frame, type F } from "./foekit";
import { WILD } from "./foewild";
import { DEAD } from "./foedead";
import { FORGE } from "./foeforge";
import { DEEP } from "./foedeep";

type C = CanvasRenderingContext2D;

/** Every Shape must have art: the type makes a missing one a compile error. */
const ART: Record<Shape, (c: C, f: F) => void> = { ...WILD, ...DEAD, ...FORGE, ...DEEP };

/** Soft floor shadow under a foe. */
export function foeShadow(c: C, r: number): void {
  c.fillStyle = "rgba(20,10,30,0.28)";
  c.beginPath();
  c.ellipse(0, 0, r * 0.95, r * 0.2, 0, 0, Math.PI * 2);
  c.fill();
}

function paintFoe(c: C, shape: Shape, color: string, r: number, t: number, blink: number, atk: number, hurt: number): void {
  c.save();
  c.scale(r, r);
  PEN.w = Math.max(1.8, r * 0.05) / r;
  c.lineWidth = PEN.w;
  c.lineJoin = "round";
  c.lineCap = "round";
  c.strokeStyle = INK;
  ART[shape](c, frame(color, t, blink, atk, hurt));
  c.restore();
}

let scratch: HTMLCanvasElement | null = null;

/**
 * t is seconds for idle motion; blink 0..1. atk runs 0..1 through an attack
 * and hurt fades from 1 to 0 after a hit. flash 0..1 washes the whole
 * drawing white (a hit flash) without losing its shape or outline.
 */
export function drawFoe(c: C, shape: Shape, color: string, r: number, t: number, blink: number, atk = 0, hurt = 0, flash = 0): void {
  if (flash <= 0) {
    paintFoe(c, shape, color, r, t, blink, atk, hurt);
    return;
  }
  // Paint into a scratch canvas at screen resolution, wash it white on top
  // of its own pixels only, then stamp it back.
  const m = c.getTransform();
  const k = Math.max(0.5, Math.hypot(m.a, m.b));
  const x0 = -3.6 * r;
  // Tall enough for the Minotaur's axe at the top of its recoil (about 3.5R).
  const y0 = -3.7 * r;
  const w = 7.2 * r;
  const h = 4.4 * r;
  const pw = Math.ceil(w * k);
  const ph = Math.ceil(h * k);
  scratch ??= document.createElement("canvas");
  if (scratch.width < pw) scratch.width = pw;
  if (scratch.height < ph) scratch.height = ph;
  const s = scratch.getContext("2d");
  if (!s) {
    paintFoe(c, shape, color, r, t, blink, atk, hurt);
    return;
  }
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.globalCompositeOperation = "source-over";
  s.globalAlpha = 1;
  s.clearRect(0, 0, pw, ph);
  s.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
  paintFoe(s, shape, color, r, t, blink, atk, hurt);
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.globalCompositeOperation = "source-atop";
  s.globalAlpha = Math.min(1, flash) * 0.85;
  s.fillStyle = "#ffffff";
  s.fillRect(0, 0, pw, ph);
  s.globalCompositeOperation = "source-over";
  s.globalAlpha = 1;
  c.drawImage(scratch, 0, 0, pw, ph, x0, y0, w, h);
}

const tops = new Map<Shape, number>();

/**
 * How far above its feet a foe reaches, in units of its radius. Shapes
 * differ a lot (a slime is low, a knight has a plume), so the name and the
 * intent bubble sit just above the real drawing: it is drawn once off screen
 * and the top row with any ink is found.
 */
/** Height of the drawn sprite above its feet, in radii, in one pose. */
function measure(shape: Shape, atk: number): number {
  const R = 40;
  const size = R * 6;
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const c = cv.getContext("2d", { willReadFrequently: true });
  if (!c) return 2.6;
  c.translate(size / 2, size - R);
  drawFoe(c, shape, "#888888", R, 0, 0, atk);
  const data = c.getImageData(0, 0, size, size).data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (data[(y * size + x) * 4 + 3]! > 40) return (size - R - y) / R;
    }
  }
  return 2.6;
}

/** Idle height in radii: where auras and the boss glow centre. */
export function foeTop(shape: Shape): number {
  const known = tops.get(shape);
  if (known !== undefined) return known;
  const top = measure(shape, 0);
  tops.set(shape, top);
  return top;
}

const reaches = new Map<Shape, number>();

/** Tallest of the idle and attack poses (a Mimic's lid, a raised blade): what the name must clear. */
export function foeReach(shape: Shape): number {
  const known = reaches.get(shape);
  if (known !== undefined) return known;
  const top = Math.max(foeTop(shape), measure(shape, 0.5));
  reaches.set(shape, top);
  return top;
}
