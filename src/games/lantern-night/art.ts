import { pic, preload } from "../core/canvas";
import type { EnemyKind, KeeperId, WeaponId, CharmId } from "./content";

/**
 * Painted art for Lantern Night. Every picture is scaled once into a canvas of
 * the size it is drawn at (and a flipped and a white copy when asked), so the
 * frame loop only ever blits small canvases. Until a picture has loaded the
 * renderer falls back to simple shapes, so the game never waits on the network.
 */
const BASE = "/games/lantern-night/";
export const url = (name: string) => `${BASE}${name}.webp`;

export const keeperArt = (k: KeeperId) => url(k);
export const enemyArt = (k: EnemyKind) => url(k);
export const weaponIcon = (id: WeaponId) => url(`w-${id}`);
export const charmIcon = (id: CharmId) => url(`c-${id}`);

const ENEMY_KINDS: EnemyKind[] = ["wisp", "shade", "bat", "brute", "spitter", "splitter", "wraith", "moth", "warden", "eclipse"];
const KEEPER_IDS: KeeperId[] = ["wren", "oren", "bram", "ivy", "sable"];

/** Starts the downloads early: the keepers and common shadows first, bosses after. */
export function loadArt(): Promise<void> {
  return preload([...KEEPER_IDS.map(keeperArt), ...ENEMY_KINDS.map(enemyArt), url("ground"), url("chest"), url("heart"), url("magnet")]);
}

const cache = new Map<string, HTMLCanvasElement>();

/**
 * The picture at url scaled to px device pixels tall. flip mirrors it, white
 * fills its shape with white for the hit flash. Heights are rounded to steps of
 * four pixels so a growing shadow does not fill the cache with near copies.
 */
export function art(name: string, px: number, flip = false, white = false): HTMLCanvasElement | null {
  const h = Math.max(8, Math.round(px / 4) * 4);
  const key = `${name}|${h}|${flip ? 1 : 0}|${white ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const im = pic(name);
  if (!im) return null;
  const cv = document.createElement("canvas");
  cv.height = h;
  cv.width = Math.max(1, Math.round((im.naturalWidth / im.naturalHeight) * h));
  const c = cv.getContext("2d")!;
  c.imageSmoothingQuality = "high";
  if (flip) {
    c.translate(cv.width, 0);
    c.scale(-1, 1);
  }
  c.drawImage(im, 0, 0, cv.width, cv.height);
  if (white) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = "source-atop";
    c.fillStyle = "rgba(255,255,255,0.85)";
    c.fillRect(0, 0, cv.width, cv.height);
  }
  cache.set(key, cv);
  return cv;
}

/** A soft round glow in one colour, drawn with additive blending for light effects. */
const glows = new Map<string, HTMLCanvasElement>();
export function glow(color: string): HTMLCanvasElement {
  let g = glows.get(color);
  if (g) return g;
  g = document.createElement("canvas");
  g.width = g.height = 64;
  const c = g.getContext("2d")!;
  const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, color);
  gr.addColorStop(0.35, color.replace(/rgb\((.*)\)/, "rgba($1,0.45)"));
  gr.addColorStop(1, color.replace(/rgb\((.*)\)/, "rgba($1,0)"));
  c.fillStyle = gr;
  c.fillRect(0, 0, 64, 64);
  glows.set(color, g);
  return g;
}

/** Hex colour to the rgb() form glow() takes. */
export function rgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255})`;
}

let dark: HTMLCanvasElement | null = null;
/**
 * The night with a hole of lantern light, made once. It is drawn scaled to the
 * light radius each frame, and the screen outside it is filled flat, so the
 * frame never builds a full-screen gradient.
 */
export function darkness(): HTMLCanvasElement {
  if (dark) return dark;
  dark = document.createElement("canvas");
  dark.width = dark.height = 256;
  const c = dark.getContext("2d")!;
  const g = c.createRadialGradient(128, 128, 128 * 0.3, 128, 128, 128);
  g.addColorStop(0, "rgba(10,8,26,0)");
  g.addColorStop(0.6, "rgba(10,8,26,0.32)");
  g.addColorStop(1, DARK);
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  const warm = c.createRadialGradient(128, 128, 0, 128, 128, 128 * 0.6);
  warm.addColorStop(0, "rgba(255,200,110,0.18)");
  warm.addColorStop(1, "rgba(255,200,110,0)");
  c.fillStyle = warm;
  c.fillRect(0, 0, 256, 256);
  return dark;
}
export const DARK = "rgba(10,8,26,0.8)";

let groundPat: CanvasPattern | null = null;
let patFor: CanvasRenderingContext2D | null = null;
/** The painted meadow as a repeating pattern, 256 world units per tile. Null until loaded. */
export function groundPattern(c: CanvasRenderingContext2D): CanvasPattern | null {
  if (groundPat && patFor === c) return groundPat;
  const im = pic(url("ground"));
  if (!im) return null;
  // The meadow is painted in daylight colours; dim it to moonlight once, here.
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const g = cv.getContext("2d")!;
  g.drawImage(im, 0, 0, 256, 256);
  g.fillStyle = "rgba(22,18,52,0.5)";
  g.fillRect(0, 0, 256, 256);
  groundPat = c.createPattern(cv, "repeat");
  patFor = c;
  return groundPat;
}
