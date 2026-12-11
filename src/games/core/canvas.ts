/**
 * Keeps a canvas sharp and the right size. The backing store follows the CSS
 * size times the device pixel ratio, capped, because a 3x phone drawing at 3x
 * spends more than twice the fill rate for detail nobody can see while playing.
 * Drawing code works in CSS pixels.
 */
export interface View {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  dpr: number;
}

export function fitCanvas(canvas: HTMLCanvasElement, onResize: (v: View) => void, maxDpr = 2): View {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("2D canvas is not available");
  const view: View = { ctx, w: 1, h: 1, dpr: 1 };
  const apply = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    if (w === view.w && h === view.h && dpr === view.dpr) return;
    view.w = w;
    view.h = h;
    view.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    onResize(view);
  };
  new ResizeObserver(apply).observe(canvas);
  apply();
  return view;
}

/** Pre-renders a sprite once, so the hot loop only calls drawImage. */
export function sprite(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, dpr = 2): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = cv.height = Math.ceil(size * dpr);
  const c = cv.getContext("2d")!;
  c.scale(dpr, dpr);
  draw(c, size);
  return cv;
}

export function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

/** Short number for HUDs: 12 345 becomes 12.3k. */
export function shortNum(n: number): string {
  if (n < 10000) return String(Math.floor(n));
  if (n < 1e6) return `${(n / 1000).toFixed(n < 1e5 ? 1 : 0)}k`;
  return `${(n / 1e6).toFixed(n < 1e7 ? 2 : 1)}M`;
}
