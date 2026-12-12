/**
 * Shared colours and fills for every Rollbound drawing: the ink outline,
 * a shade helper and a top-lit gradient fill.
 */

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
