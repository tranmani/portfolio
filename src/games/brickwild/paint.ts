import { pic, picAt, preload, roundRect } from "../core/canvas";
import { glowSprite } from "../core/fx";
import type { Drop } from "./levels";

/**
 * Painted art for Brickwild: the stage backdrops, the three bosses and the
 * power-up capsules. Pictures are scaled once to the size they are drawn at,
 * and every function falls back to plain shapes until its picture has loaded.
 */
export const art = (name: string) => `/games/brickwild/${name}.webp`;
export const upgradeIcon = (id: string) => art(`u-${id}`);

export const BOSSES = [
  { name: "the Temple Golem", glow: "#7fe0d0", bar: "#8ff0dc" },
  { name: "the Crystal Crab", glow: "#ff9ac4", bar: "#ffb0d0" },
  { name: "the Clockwork Owl", glow: "#ffd27a", bar: "#ffe08a" },
] as const;

/** Which boss guards a boss stage: they take turns, every fifth stage. */
export function bossKind(stage: number): number {
  return Math.max(0, Math.floor(stage / 5) - 1) % BOSSES.length;
}

const DROP_KINDS: Drop[] = ["multi", "wide", "slow", "fire", "laser", "life"];
const DROP_COLOR: Record<Drop, string> = { multi: "#ffd36b", wide: "#9be27a", slow: "#7fd3ff", fire: "#ff9a3c", laser: "#ff5a5a", life: "#ff7a8a" };

export function loadArt(): Promise<void> {
  return preload([art("bg1"), ...DROP_KINDS.map((k) => art(`d-${k}`)), art("boss1"), art("bg2"), art("bg3"), art("boss2"), art("boss3")]);
}

/** The painted backdrop for this stage's band of five, darkened so bright bricks read on top. */
export function backdrop(c: CanvasRenderingContext2D, W: number, FH: number, stage: number, px: number): void {
  const band = Math.floor((stage - 1) / 5) % 3;
  const src = art(`bg${band + 1}`);
  const im = W > FH ? pic(src) : picAt(src, FH * px);
  if (im) {
    // Cover a landscape title screen without stretching the portrait painting across it.
    const scale = Math.max(W / im.width, FH / im.height);
    const w = W / scale;
    const h = FH / scale;
    c.drawImage(im, (im.width - w) / 2, (im.height - h) / 2, w, h, 0, 0, W, FH);
  } else {
    c.fillStyle = "#2a1c14";
    c.fillRect(0, 0, W, FH);
  }
  c.fillStyle = shade(FH);
  c.fillRect(0, 0, W, FH);
}

let shadeFor = 0;
let shadeGrad: CanvasGradient | string = "rgba(0,0,0,0.5)";
function shade(FH: number): CanvasGradient | string {
  if (shadeFor === FH) return shadeGrad;
  const c = document.createElement("canvas").getContext("2d")!;
  const g = c.createLinearGradient(0, 0, 0, FH);
  g.addColorStop(0, "rgba(16,10,8,0.62)");
  g.addColorStop(0.5, "rgba(16,10,8,0.45)");
  g.addColorStop(1, "rgba(16,10,8,0.7)");
  shadeFor = FH;
  shadeGrad = g;
  return g;
}

export interface BossLook {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  max: number;
  flash: number;
}

export function drawBoss(c: CanvasRenderingContext2D, b: BossLook, kind: number, t: number, px: number): void {
  const look = BOSSES[kind]!;
  const cx = b.x + b.w / 2;
  const bob = Math.sin(t * 2.4) * 2.5;
  const hgt = b.h * 2;
  const im = picAt(art(`boss${kind + 1}`), hgt * px, b.flash > 0 ? "rgba(255,255,255,0.8)" : undefined);
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = 0.35 + Math.sin(t * 3) * 0.1;
  const gs = b.w * 1.6;
  c.drawImage(glowSprite(look.glow), cx - gs / 2, b.y + b.h / 2 - gs / 2 + bob, gs, gs);
  c.globalCompositeOperation = "source-over";
  c.globalAlpha = 1;
  if (im) {
    // Never wider than the hitbox, so every visible claw takes hits. The art rises above the
    // box instead, into the space over the arena top that no ball reaches.
    const w = Math.min(b.w, (im.width / im.height) * hgt);
    const hh = (w / im.width) * im.height;
    // A slight squash on each hit sells the impact.
    const sq = b.flash > 0 ? 1.06 : 1;
    c.drawImage(im, cx - (w * sq) / 2, b.y + b.h - hh * 0.92 + bob, w * sq, hh / sq);
  } else {
    c.fillStyle = b.flash > 0 ? "#ffffff" : "#c2457a";
    roundRect(c, b.x, b.y, b.w, b.h, 10);
    c.fill();
  }
  c.fillStyle = "rgba(0,0,0,0.45)";
  roundRect(c, b.x, b.y - 12, b.w, 5, 2.5);
  c.fill();
  c.fillStyle = look.bar;
  roundRect(c, b.x, b.y - 12, Math.max(0, (b.w * b.hp) / b.max), 5, 2.5);
  c.fill();
}

/** A power-up capsule: its painted icon in a soft glow, bobbing as it falls. */
export function drawDrop(c: CanvasRenderingContext2D, x: number, y: number, kind: Drop, t: number, px: number): void {
  const s = 26 + Math.sin(t * 7 + x) * 1.5;
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = 0.55;
  c.drawImage(glowSprite(DROP_COLOR[kind]), x - s, y - s, s * 2, s * 2);
  c.globalCompositeOperation = "source-over";
  c.globalAlpha = 1;
  const im = picAt(art(`d-${kind}`), 28 * px);
  if (im) c.drawImage(im, x - s / 2, y - s / 2, s, s);
  else {
    c.fillStyle = DROP_COLOR[kind];
    roundRect(c, x - 13, y - 6, 26, 12, 6);
    c.fill();
  }
}

/** A boss orb: a hot core in a pulsing glow. */
export function drawOrb(c: CanvasRenderingContext2D, x: number, y: number, t: number, color: string): void {
  const s = 22 + Math.sin(t * 12 + y * 0.1) * 3;
  c.globalCompositeOperation = "lighter";
  c.drawImage(glowSprite(color), x - s / 2, y - s / 2, s, s);
  c.globalCompositeOperation = "source-over";
  c.fillStyle = "#fff4f8";
  c.beginPath();
  c.arc(x, y, 3.5, 0, Math.PI * 2);
  c.fill();
}

/** Ghost copies behind a moving ball and a glow under it; fire makes both hotter. */
export function drawBall(c: CanvasRenderingContext2D, sprite: CanvasImageSource, x: number, y: number, vx: number, vy: number, r: number, fire: boolean): void {
  const glowC = fire ? "#ff8a3c" : "#fff0c8";
  c.globalCompositeOperation = "lighter";
  for (let i = 3; i >= 1; i--) {
    c.globalAlpha = (fire ? 0.32 : 0.16) * (1 - i / 4);
    const tx = x - vx * 0.012 * i;
    const ty = y - vy * 0.012 * i;
    const s = r * (fire ? 3.4 : 2.4) * (1 - i * 0.12);
    c.drawImage(glowSprite(glowC), tx - s, ty - s, s * 2, s * 2);
  }
  c.globalAlpha = fire ? 0.7 : 0.4;
  c.drawImage(glowSprite(glowC), x - r * 3, y - r * 3, r * 6, r * 6);
  c.globalCompositeOperation = "source-over";
  c.globalAlpha = 1;
  c.drawImage(sprite, x - r, y - r, r * 2, r * 2);
}
