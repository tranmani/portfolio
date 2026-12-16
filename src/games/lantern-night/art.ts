import { pic, preload } from "../core/canvas";
import type { EnemyKind, KeeperId, WeaponId, CharmId } from "./content";

/**
 * Painted art for Lantern Night. Every picture is scaled once into a canvas of
 * the size it is drawn at (and a flipped and a white copy when asked), so the
 * frame loop only ever blits small canvases. Until a picture has loaded the
 * renderer falls back to simple shapes, so the game never waits on the network.
 */
const BASE = "/games/lantern-night/";
/**
 * Art only Nights 2 and up use sits in night/, so the boot download (which
 * GameShell.astro builds from the top-level files) skips it; loadNightArt
 * fetches it when a Night is chosen.
 */
const NIGHT_ONLY = new Set(["bridge", "water", "court", "pillar", "ferryman", "wyrm", "gargoyle", "king", "ash", "planks", "throne", "cinder", "bellman", "umbra"]);
export const url = (name: string) => `${BASE}${NIGHT_ONLY.has(name) ? "night/" : ""}${name}.webp`;

export const keeperArt = (k: KeeperId) => url(k);
export const enemyArt = (k: EnemyKind) => url(k);
export const weaponIcon = (id: WeaponId) => url(`w-${id}`);
/**
 * An evolved weapon's own painting. These sit in a subfolder so the page's
 * loading screen does not wait for them; they load when an evolution is near.
 */
export const awakeIcon = (id: WeaponId) => url(`evo/a-${id}`);
export const charmIcon = (id: CharmId) => url(`c-${id}`);
/**
 * A trinket's or workshop path's picture. Only menus show these, so they sit in
 * gear/, out of the boot download, and load when their panel opens.
 */
export const gearIcon = (name: string) => url(`gear/${name}`);

// The Night bosses (ferryman, wyrm, gargoyle, king, cinder, bellman, umbra) load with their Night, through loadNightArt.
const ENEMY_KINDS: EnemyKind[] = ["wisp", "shade", "bat", "brute", "spitter", "splitter", "wraith", "moth", "warden", "eclipse"];
const KEEPER_IDS: KeeperId[] = ["wren", "oren", "bram", "ivy", "sable"];

/** Starts the downloads early: the keepers and common shadows first, bosses after. */
export function loadArt(): Promise<void> {
  return preload([...KEEPER_IDS.map(keeperArt), ...ENEMY_KINDS.map(enemyArt), url("ground"), url("chest"), url("heart"), url("magnet"), url("bomb"), url("post"), url("prop-lantern"), url("prop-urn")]);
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

const darks = new Map<string, HTMLCanvasElement>();
/**
 * The night with a hole of lantern light, made once per Night (each has its
 * own darkness and lamp tint). It is drawn scaled to the light radius each
 * frame, and the screen outside it is filled flat, so the frame never builds
 * a full-screen gradient.
 */
export function darkness(night = DARK, tint = "rgba(255,200,110,0.18)"): HTMLCanvasElement {
  const key = `${night}|${tint}`;
  const had = darks.get(key);
  if (had) return had;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const c = cv.getContext("2d")!;
  const rgbOf = (s: string) => s.slice(s.indexOf("(") + 1, s.lastIndexOf(",")) || "10,8,26";
  const g = c.createRadialGradient(128, 128, 128 * 0.3, 128, 128, 128);
  g.addColorStop(0, `rgba(${rgbOf(night)},0)`);
  g.addColorStop(0.6, `rgba(${rgbOf(night)},0.32)`);
  g.addColorStop(1, night);
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  const warm = c.createRadialGradient(128, 128, 0, 128, 128, 128 * 0.6);
  warm.addColorStop(0, tint);
  warm.addColorStop(1, `rgba(${rgbOf(tint)},0)`);
  c.fillStyle = warm;
  c.fillRect(0, 0, 256, 256);
  darks.set(key, cv);
  return cv;
}
export const DARK = "rgba(10,8,26,0.8)";

/** World units one tile of each floor covers: the flagstones, cobbles and planks read larger than grass or ash. */
const FLOOR_SIZE: Record<string, number> = { ground: 256, bridge: 320, water: 384, court: 512, ash: 320, planks: 384, throne: 448 };
const floors = new Map<string, CanvasPattern>();
let floorsFor: CanvasRenderingContext2D | null = null;
/** A painted floor as a repeating pattern in world units. Null until its picture has loaded. */
export function floorPattern(c: CanvasRenderingContext2D, name: string): CanvasPattern | null {
  if (floorsFor !== c) {
    floors.clear();
    floorsFor = c;
  }
  const had = floors.get(name);
  if (had) return had;
  const im = pic(url(name));
  if (!im) return null;
  // The floors are painted in daylight colours; dim them to moonlight once, here.
  const n = FLOOR_SIZE[name] ?? 256;
  const cv = document.createElement("canvas");
  cv.width = cv.height = n;
  const g = cv.getContext("2d")!;
  g.drawImage(im, 0, 0, n, n);
  g.fillStyle = "rgba(22,18,52,0.5)";
  g.fillRect(0, 0, n, n);
  const pat = c.createPattern(cv, "repeat");
  if (pat) floors.set(name, pat);
  return pat;
}
/** The meadow's floor, as before. */
export const groundPattern = (c: CanvasRenderingContext2D) => floorPattern(c, "ground");

/** Night 2 and up: their floors, bosses and pillars, fetched when the Night is chosen. */
export function loadNightArt(names: string[]): Promise<void> {
  return preload(names.map(url));
}

// ---- Relic icons: flat medallions drawn in code, cached as image URLs ----

const RELIC_LOOK: Record<string, [string, string]> = {
  eye: ["#2f6f8f", "#bfe9ff"],
  fang: ["#6b2f3a", "#fff1dc"],
  sickle: ["#33305e", "#e8e3ff"],
  bloom: ["#2f5e3c", "#ffb3cf"],
  star: ["#1f2b5c", "#ffe27a"],
  glass: ["#5e4a2a", "#ffd9a0"],
  mirror: ["#3c4a6b", "#d9f0ff"],
  coin: ["#5c4a12", "#ffd84d"],
  shell: ["#2b5a55", "#a6f0d8"],
  lamp: ["#5a2f12", "#ffb347"],
};
const relicCache = new Map<string, string>();

export function relicIcon(id: string): string {
  const hit = relicCache.get(id);
  if (hit) return hit;
  const S = 96;
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const c = cv.getContext("2d");
  if (!c) return "";
  const [bg, fg] = RELIC_LOOK[id] ?? ["#333", "#fff"];
  c.fillStyle = "#14101f";
  c.beginPath();
  c.arc(48, 48, 46, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = bg;
  c.beginPath();
  c.arc(48, 48, 40, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = fg;
  c.fillStyle = fg;
  c.lineWidth = 5;
  c.lineJoin = c.lineCap = "round";
  c.beginPath();
  if (id === "eye") {
    c.ellipse(48, 48, 26, 15, 0, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(48, 48, 8, 0, Math.PI * 2);
    c.fill();
  } else if (id === "fang") {
    c.moveTo(30, 26);
    c.quadraticCurveTo(48, 34, 66, 26);
    c.lineTo(50, 74);
    c.closePath();
    c.fill();
  } else if (id === "sickle") {
    c.arc(48, 48, 26, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = bg;
    c.beginPath();
    c.arc(60, 40, 23, 0, Math.PI * 2);
    c.fill();
  } else if (id === "bloom") {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      c.beginPath();
      c.ellipse(48 + Math.cos(a) * 14, 48 + Math.sin(a) * 14, 11, 7, a, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = "#ffe27a";
    c.beginPath();
    c.arc(48, 48, 7, 0, Math.PI * 2);
    c.fill();
  } else if (id === "star" || id === "coin") {
    if (id === "coin") {
      c.arc(48, 48, 26, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
    }
    const R = id === "coin" ? 15 : 27;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 ? R * 0.45 : R;
      c.lineTo(48 + Math.cos(a) * r, 48 + Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
  } else if (id === "glass") {
    c.moveTo(30, 24);
    c.lineTo(66, 24);
    c.lineTo(30, 72);
    c.lineTo(66, 72);
    c.closePath();
    c.stroke();
    c.beginPath();
    c.moveTo(38, 66);
    c.lineTo(58, 66);
    c.lineTo(48, 54);
    c.fill();
  } else if (id === "mirror") {
    c.arc(48, 44, 20, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(48, 64);
    c.lineTo(48, 78);
    c.stroke();
    c.beginPath();
    c.moveTo(40, 36);
    c.lineTo(50, 30);
    c.stroke();
  } else if (id === "shell") {
    c.moveTo(48, 22);
    c.lineTo(70, 32);
    c.quadraticCurveTo(68, 62, 48, 76);
    c.quadraticCurveTo(28, 62, 26, 32);
    c.closePath();
    c.fill();
  } else {
    c.moveTo(48, 20);
    c.quadraticCurveTo(70, 46, 60, 64);
    c.quadraticCurveTo(48, 78, 36, 64);
    c.quadraticCurveTo(26, 46, 48, 20);
    c.fill();
    c.fillStyle = "#fff6d0";
    c.beginPath();
    c.ellipse(48, 58, 6, 10, 0, 0, Math.PI * 2);
    c.fill();
  }
  const out = cv.toDataURL("image/png");
  relicCache.set(id, out);
  return out;
}
