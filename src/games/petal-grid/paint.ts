import { onArt, pic, preload } from "../core/canvas";

/**
 * Painted art for Petal Grid: one tile per petal colour and the garden
 * backdrop. Until the pictures load, main.ts draws plain tiles instead.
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
