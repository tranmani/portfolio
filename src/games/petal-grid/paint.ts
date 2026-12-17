import { onArt, pic, preload, roundRect } from "../core/canvas";

/**
 * Painted art for Petal Grid: one tile per petal colour and the garden
 * backdrop. Until the pictures load, the game draws plain tiles instead.
 */
const url = (name: string) => `/games/petal-grid/${name}.webp`;
export const TILE_ART = 8;

export function loadArt(): Promise<void> {
  const list = [url("bg")];
  for (let i = 1; i <= TILE_ART; i++) list.push(url(`t${i}`));
  return preload(list);
}

/** Calls fn once on the next frame after any picture finishes loading, however many arrive together. */
export function onArtFrame(fn: () => void): void {
  let frame = 0;
  onArt(() => {
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      fn();
    });
  });
}

/** The painted tile for colour index i (1 to 8), or null while it loads. */
export function tileArt(i: number): HTMLImageElement | null {
  return i >= 1 && i <= TILE_ART ? pic(url(`t${i}`)) : null;
}

let bgCache: { w: number; h: number; cv: HTMLCanvasElement } | null = null;

/** The garden backdrop, cropped to cover w by h and washed pale so the board reads. */
export function backdrop(c: CanvasRenderingContext2D, w: number, h: number, dpr: number): boolean {
  if (!bgCache || bgCache.w !== w || bgCache.h !== h) {
    const im = pic(url("bg"));
    if (!im) return false;
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(w * dpr));
    cv.height = Math.max(1, Math.round(h * dpr));
    const g = cv.getContext("2d")!;
    const k = Math.max(cv.width / im.naturalWidth, cv.height / im.naturalHeight);
    g.drawImage(im, (cv.width - im.naturalWidth * k) / 2, (cv.height - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k);
    g.fillStyle = "rgba(251,238,240,0.45)";
    g.fillRect(0, 0, cv.width, cv.height);
    bgCache = { w, h, cv };
  }
  c.drawImage(bgCache.cv, 0, 0, w, h);
  return true;
}

export function tile(g: CanvasRenderingContext2D, s: number, c: string, i: number): void {
  const p = Math.max(1, s * 0.05);
  const art = tileArt(i);
  if (art) {
    g.fillStyle = "rgba(90,40,50,0.22)";
    roundRect(g, p, p + s * 0.04, s - p * 2, s - p * 2, s * 0.22);
    g.fill();
    g.save();
    roundRect(g, p, p, s - p * 2, s - p * 2 - s * 0.03, s * 0.22);
    g.clip();
    g.imageSmoothingQuality = "high";
    g.drawImage(art, p, p, s - p * 2, s - p * 2 - s * 0.03);
    g.restore();
    return;
  }
  g.fillStyle = "rgba(90,40,50,0.22)";
  roundRect(g, p, p + s * 0.04, s - p * 2, s - p * 2, s * 0.22);
  g.fill();
  g.fillStyle = c;
  roundRect(g, p, p, s - p * 2, s - p * 2 - s * 0.03, s * 0.22);
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.35)";
  g.beginPath();
  g.ellipse(s * 0.38, s * 0.34, s * 0.16, s * 0.1, -0.6, 0, Math.PI * 2);
  g.fill();
}
