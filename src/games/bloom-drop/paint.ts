import { pic, picAt, preload } from "../core/canvas";

/**
 * Painted art for Bloom Drop: one flower per tier, the bramble, and the garden
 * backdrop. Every helper returns null (or draws nothing) until its picture has
 * loaded, so the drawn tiles in main.ts stand in on a slow network.
 */
export const FLOWERS = 14;
const url = (name: string) => `/games/bloom-drop/${name}.webp`;

export function loadArt(): Promise<void> {
  const list = [url("bg"), url("weed")];
  for (let i = 1; i <= FLOWERS; i++) list.push(url(`f${i}`));
  return preload(list);
}

/** The flower for tier e, scaled to h device pixels. Tiers past the last painting reuse it. */
export function flower(e: number, h: number): HTMLCanvasElement | null {
  return picAt(url(`f${Math.max(1, Math.min(FLOWERS, e))}`), h);
}

export function weed(h: number): HTMLCanvasElement | null {
  return picAt(url("weed"), h);
}

let bgCache: { w: number; h: number; cv: HTMLCanvasElement } | null = null;

/** The garden backdrop, cropped to cover w by h and washed pale so the tiles read. */
export function backdrop(c: CanvasRenderingContext2D, w: number, h: number, dpr: number): boolean {
  if (!bgCache || bgCache.w !== w || bgCache.h !== h) {
    const im = pic(url("bg"));
    if (!im) return false;
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(w * dpr));
    cv.height = Math.max(1, Math.round(h * dpr));
    const g = cv.getContext("2d")!;
    const k = Math.max(cv.width / im.naturalWidth, cv.height / im.naturalHeight);
    const iw = im.naturalWidth * k;
    const ih = im.naturalHeight * k;
    g.drawImage(im, (cv.width - iw) / 2, (cv.height - ih) / 2, iw, ih);
    const fade = g.createLinearGradient(0, 0, 0, cv.height);
    fade.addColorStop(0, "rgba(238,243,223,0.55)");
    fade.addColorStop(0.5, "rgba(238,243,223,0.35)");
    fade.addColorStop(1, "rgba(238,243,223,0.6)");
    g.fillStyle = fade;
    g.fillRect(0, 0, cv.width, cv.height);
    bgCache = { w, h, cv };
  }
  c.drawImage(bgCache.cv, 0, 0, w, h);
  return true;
}
