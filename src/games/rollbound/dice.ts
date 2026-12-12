/**
 * The dice roll. Each die is thrown in from below the tray, bounces in
 * shrinking arcs and rolls over its edges as a cube would: the face on top
 * shrinks away while the next face turns up into view, so the tumble stays
 * smooth at any frame rate instead of flicking between flat faces.
 */
import { glowSprite } from "../core/fx";
import { roundRect } from "../core/canvas";

type C = CanvasRenderingContext2D;
type Face = { n: number; mod?: string };
export type DrawFace = (c: C, x: number, y: number, s: number, n: number, mod: string | undefined, glow?: boolean, shadow?: boolean) => void;

/** Arcs of the bounce: share of the roll time and peak height, both shrinking. */
const ARCS: [number, number][] = [
  [0.4, 1],
  [0.27, 0.42],
  [0.19, 0.17],
  [0.14, 0.06],
];

/** Height above the felt at roll progress p (0 thrown, 1 landed), 0 to 1. */
export function bounce(p: number): number {
  let t = Math.min(1, Math.max(0, p));
  for (const [len, peak] of ARCS) {
    if (t <= len) {
      const k = t / len;
      return 4 * k * (1 - k) * peak;
    }
    t -= len;
  }
  return 0;
}

/** True while the die is in its last arc's touch-down, for dust and clicks. */
export function touchdowns(p0: number, p1: number): number {
  let edge = 0;
  let hits = 0;
  for (const [len] of ARCS) {
    edge += len;
    if (p0 < edge && p1 >= edge && edge < 0.999) hits++;
  }
  return hits;
}

const ease = (p: number) => 1 - Math.pow(1 - p, 2.4);

/** The four face indices passed when rolling about one axis (index k is the k+1 pip face; opposites sum to 5). */
export function faceRing(count: number, last: number, pick: number): number[] {
  if (count !== 6) return [last, (last + 1) % count, (last + 2) % count, (last + 3) % count];
  const side = [0, 1, 2, 3, 4, 5].filter((k) => k !== last && k !== 5 - last);
  const a = side[pick % side.length]!;
  return [last, a, 5 - last, 5 - a];
}

/** Sideways offset of a thrown die from its slot at progress p. */
export const driftX = (drift: number, s: number, p: number): number => drift * s * (1 - ease(p));

/** Quarter turns a die makes before it lands, fixed per die and roll. */
export const turnsFor = (i: number, seed: number) => 5 + ((i * 7 + seed) % 4);

export interface Tumble {
  /** Progress 0 to 1. */
  p: number;
  /** Quarter turns over the whole roll. */
  turns: number;
  /** Which way the die rolls: +1 away from the player, -1 sideways. */
  axis: number;
  /** Sideways drift at the throw, in die sizes. */
  drift: number;
  /** A locked die sits next door: no tilt or swell that could cover it. */
  tight?: boolean;
  /** Highest the die may climb, in pixels, so it stays below the enemy readout. */
  maxLift?: number;
}

/**
 * Draws one rolling die. The face it lands on is faces[last]; the faces it
 * passes on the way are taken from the same die so the pips are honest.
 */
export function drawTumble(c: C, drawFace: DrawFace, x: number, y: number, s: number, faces: Face[], last: number, tb: Tumble, still: boolean): void {
  const p = still ? 1 : tb.p;
  const h = bounce(p);
  // Peak climb is 0.9 die sizes; a short tray scales the whole flight down.
  const k = tb.maxLift === undefined ? 1 : Math.max(0, Math.min(1, tb.maxLift / (s * 0.9)));
  const lift = (h * s * 0.55 + (1 - ease(Math.min(1, p * 2.2))) * s * 0.35) * k;
  const dx = driftX(tb.drift, s, p);
  const cx = x + s / 2 + dx;
  const ground = y + s;
  // Shadow on the felt shrinks and fades as the die climbs.
  const sh = 1 - Math.min(0.7, lift / s);
  c.fillStyle = `rgba(10,20,10,${0.32 * sh})`;
  c.beginPath();
  c.ellipse(cx, ground + 3, s * 0.46 * sh, s * 0.12 * sh, 0, 0, Math.PI * 2);
  c.fill();
  const turn = ease(p) * tb.turns;
  const q = Math.floor(turn);
  const phi = (turn - q) * (Math.PI / 2);
  // Rolling about one axis shows a ring of four faces: the landing face, a side,
  // the opposite face and the other side. Walk that ring back from the landing face.
  const ring = faceRing(faces.length, last, tb.turns);
  const faceAt = (k: number): Face => faces[ring[(((tb.turns - k) % 4) + 4) % 4]!] ?? faces[last]!;
  const top = faceAt(q);
  const next = faceAt(q + 1);
  // Squash at each touch-down, stretch on the way up.
  const near = h < 0.04 && !still ? 1 - h / 0.04 : 0;
  const sy = 1 - near * 0.1 + (h > 0.1 ? 0.04 : 0);
  const sx = tb.tight ? 1 : 1 / sy;
  const tilt = still || tb.tight ? 0 : Math.sin(p * 9 + tb.drift * 3) * 0.22 * (1 - p);
  const grow = tb.tight ? 1 : 1 + h * 0.12;
  c.save();
  c.translate(cx, ground - lift);
  c.rotate(tilt);
  c.scale(sx * grow, sy * grow);
  if (still || phi < 0.001) drawFace(c, -s / 2, -s, s, top.n, top.mod, false, false);
  else {
    // A cube rolling over its edge: the old face folds away, the next one unfolds.
    const a = Math.cos(phi);
    const b = Math.sin(phi);
    const total = a + b;
    const ha = (s * a) / total;
    const hb = (s * b) / total;
    if (tb.axis > 0) {
      faceBand(c, drawFace, -s / 2, -s, s, hb, next, 1 - b);
      faceBand(c, drawFace, -s / 2, -s + hb, s, ha, top, 1 - a);
    } else {
      faceBandX(c, drawFace, -s / 2, -s, s, hb, next, 1 - b);
      faceBandX(c, drawFace, -s / 2 + hb, -s, s, ha, top, 1 - a);
    }
  }
  c.restore();
}

/** One face squeezed to height h, shaded darker the further it has turned away. */
function faceBand(c: C, drawFace: DrawFace, x: number, y: number, s: number, h: number, f: Face, dark: number): void {
  if (h < 0.5) return;
  c.save();
  c.translate(x, y);
  c.scale(1, h / s);
  drawFace(c, 0, 0, s, f.n, f.mod, false, false);
  if (dark > 0.02) {
    c.fillStyle = `rgba(20,10,30,${Math.min(0.55, dark * 0.6)})`;
    roundRect(c, 0, 0, s, s, s * 0.2);
    c.fill();
  }
  c.restore();
}

function faceBandX(c: C, drawFace: DrawFace, x: number, y: number, s: number, w: number, f: Face, dark: number): void {
  if (w < 0.5) return;
  c.save();
  c.translate(x, y);
  c.scale(w / s, 1);
  drawFace(c, 0, 0, s, f.n, f.mod, false, false);
  if (dark > 0.02) {
    c.fillStyle = `rgba(20,10,30,${Math.min(0.55, dark * 0.6)})`;
    roundRect(c, 0, 0, s, s, s * 0.2);
    c.fill();
  }
  c.restore();
}

/** A ring of light where a die settles, brighter for scoring dice. */
export function landFlash(c: C, x: number, y: number, s: number, k: number, gold: boolean): void {
  if (k <= 0) return;
  c.save();
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = k * (gold ? 0.9 : 0.45);
  const r = s * (1.3 + (1 - k) * 0.9);
  c.drawImage(glowSprite(gold ? "#ffd75a" : "#cfe6c8"), x + s / 2 - r, y + s / 2 - r, r * 2, r * 2);
  c.restore();
  c.strokeStyle = gold ? `rgba(255,215,90,${k})` : `rgba(230,245,225,${k * 0.6})`;
  c.lineWidth = 2;
  c.beginPath();
  c.ellipse(x + s / 2, y + s + 2, s * (0.5 + (1 - k) * 0.6), s * (0.14 + (1 - k) * 0.16), 0, 0, Math.PI * 2);
  c.stroke();
}
