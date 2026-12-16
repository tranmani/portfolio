import { art, floorPattern, url } from "./art";
import { nightDef } from "./nights";
import { BRIDGE_HW, COURT, PILLARS, PILLAR_R, shapeOf } from "./shape";
import type { World } from "./world";

/**
 * The ground of each Night: the meadow, the bridge over its river, and the
 * walled court with its pillars. Drawn in world units under the shadows; the
 * pillars stand up out of the floor, so they are drawn with the bodies and
 * drawn again over anything that walks behind them.
 */

type InView = (x: number, y: number, pad: number) => boolean;

/** A view rectangle in world units. */
interface View {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const PARAPET = 16;
const POST_GAP = 140;
const WALL = 46;

/** Fills the view with the Night's floor. t drifts the river. */
export function drawFloor(c: CanvasRenderingContext2D, w: World, v: View): void {
  const shape = shapeOf(w);
  const floor = nightDef(w.night).floor;
  const W = v.x1 - v.x0;
  const H = v.y1 - v.y0;
  if (shape === "open") {
    c.fillStyle = floorPattern(c, floor) ?? (floor === "ash" ? "#2c2624" : "#25301f");
    c.fillRect(v.x0, v.y0, W, H);
    return;
  }
  if (shape === "bridge") {
    // The river runs slowly under the deck.
    const water = floorPattern(c, "water");
    if (water) water.setTransform(new DOMMatrix([1, 0, 0, 1, 0, (w.t * 9) % 384]));
    c.fillStyle = water ?? "#0d2a33";
    c.fillRect(v.x0, v.y0, W, H);
    // The bridge's shadow on the water, then its deck.
    c.fillStyle = "rgba(0,0,0,0.35)";
    c.fillRect(-BRIDGE_HW - PARAPET - 10, v.y0, (BRIDGE_HW + PARAPET) * 2 + 34, H);
    c.fillStyle = floorPattern(c, floor) ?? (floor === "planks" ? "#3b3026" : "#3c4650");
    c.fillRect(-BRIDGE_HW, v.y0, BRIDGE_HW * 2, H);
    for (const side of [-1, 1]) parapet(c, side, v);
    return;
  }
  // The court: dark outside, flagstones inside, a wall round the edge.
  c.fillStyle = "#0b0a14";
  c.fillRect(v.x0, v.y0, W, H);
  c.fillStyle = floorPattern(c, floor) ?? (floor === "throne" ? "#2e2836" : "#3d3848");
  const x0 = Math.max(v.x0, -COURT);
  const y0 = Math.max(v.y0, -COURT);
  const x1 = Math.min(v.x1, COURT);
  const y1 = Math.min(v.y1, COURT);
  if (x1 > x0 && y1 > y0) c.fillRect(x0, y0, x1 - x0, y1 - y0);
  courtWall(c, v);
}

function parapet(c: CanvasRenderingContext2D, side: number, v: View): void {
  const x = side < 0 ? -BRIDGE_HW - PARAPET : BRIDGE_HW;
  c.fillStyle = "#2a2f3c";
  c.fillRect(x, v.y0, PARAPET, v.y1 - v.y0);
  // A lit top edge facing the deck.
  c.fillStyle = "rgba(190,205,230,0.18)";
  c.fillRect(side < 0 ? x + PARAPET - 3 : x, v.y0, 3, v.y1 - v.y0);
  // Square posts at even steps along the rail.
  c.fillStyle = "#3a4050";
  const start = Math.floor(v.y0 / POST_GAP) * POST_GAP;
  for (let y = start; y < v.y1 + POST_GAP; y += POST_GAP) {
    c.fillRect(x - 4, y - 11, PARAPET + 8, 22);
    c.fillStyle = "rgba(190,205,230,0.2)";
    c.fillRect(x - 4, y - 11, PARAPET + 8, 3);
    c.fillStyle = "#3a4050";
  }
}

function courtWall(c: CanvasRenderingContext2D, v: View): void {
  // Four bands just outside the floor, with a pale lip on the inner edge.
  const bands: [number, number, number, number][] = [
    [-COURT - WALL, -COURT - WALL, COURT * 2 + WALL * 2, WALL],
    [-COURT - WALL, COURT, COURT * 2 + WALL * 2, WALL],
    [-COURT - WALL, -COURT, WALL, COURT * 2],
    [COURT, -COURT, WALL, COURT * 2],
  ];
  for (const [x, y, bw, bh] of bands) {
    if (x > v.x1 || y > v.y1 || x + bw < v.x0 || y + bh < v.y0) continue;
    c.fillStyle = "#2b2636";
    c.fillRect(x, y, bw, bh);
  }
  c.strokeStyle = "rgba(215,200,240,0.22)";
  c.lineWidth = 3;
  c.strokeRect(-COURT, -COURT, COURT * 2, COURT * 2);
  // Crenels along the outer edge.
  c.fillStyle = "#211d2b";
  const step = 70;
  for (let s = -COURT - WALL; s < COURT + WALL; s += step) {
    if (s > v.x0 - step && s < v.x1) {
      c.fillRect(s, -COURT - WALL, step / 2, 12);
      c.fillRect(s, COURT + WALL - 12, step / 2, 12);
    }
    if (s > v.y0 - step && s < v.y1) {
      c.fillRect(-COURT - WALL, s, 12, step / 2);
      c.fillRect(COURT + WALL - 12, s, 12, step / 2);
    }
  }
}

/** The drawn size of a pillar, and where its base sits below its centre. */
const PW = PILLAR_R * 2.5;
const PH = PW * (128 / 97);
const BASE = PILLAR_R * 0.55;

/** The pillars in view, for this frame. */
export function pillarsInView(w: World, inView: InView): (readonly [number, number])[] {
  if (shapeOf(w) !== "court") return [];
  return PILLARS.filter(([x, y]) => inView(x, y - PH / 2, PH));
}

/** The ground shadow under the pillar at (x, y). */
export function pillarShadow(c: CanvasRenderingContext2D, shadow: HTMLCanvasElement, x: number, y: number): void {
  c.drawImage(shadow, x - PILLAR_R * 1.3, y + BASE - PILLAR_R * 0.55, PILLAR_R * 2.6, PILLAR_R * 0.9);
}

/** Where the pillar standing at y meets the ground: a body with its feet below this is in front of it. */
export const pillarBase = (y: number) => y + BASE;

/** A pillar standing at (x, y). k is world units to device pixels. */
export function drawPillar(c: CanvasRenderingContext2D, k: number, x: number, y: number): void {
  const im = art(url("pillar"), PH * k, false);
  if (!im) {
    c.fillStyle = "#4a4458";
    c.beginPath();
    c.arc(x, y, PILLAR_R, 0, Math.PI * 2);
    c.fill();
    return;
  }
  const dw = (im.width / im.height) * PH;
  c.drawImage(im, x - dw / 2, y + BASE - PH, dw, PH);
}

/** True when a body with feet at fy, half width hw, drawn h tall, is hidden behind the pillar at (x, y). */
export function behindPillar(x: number, y: number, bx: number, fy: number, hw: number, h: number): boolean {
  const base = y + BASE;
  return fy < base && fy > base - PH - h * 0.2 && Math.abs(bx - x) < PW / 2 + hw;
}

/** The Night's darkness colours, for the light hole and the flat strips round it. */
export const nightDark = (w: World) => nightDef(w.night);
