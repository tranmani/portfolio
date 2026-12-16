import { roundRect } from "../core/canvas";
import { BOSS_EVERY, ENEMIES } from "./content";
import { bossAlive, type Enemy, type World } from "./sim";
import { art, glow, rgb, url } from "./art";
import { ARENA_POSTS, airborne, arenaPost, bossTitle } from "./bosses";
import { bossAt } from "./spawn";
import { COURT, shapeOf } from "./shape";
import { bannerY, pointTo } from "./omen-draw";
import type { Screen } from "./draw";

/**
 * Drawing for boss fights: the red warnings on the ground, the ring of lantern
 * posts, the countdown and name card, and arrows to an elite or boss off the
 * screen. Everything here reads the world and changes nothing.
 */

const POST_H = 46;
/** Where the pole and the lantern sit in post.webp, as shares of its width and height. */
const POLE_X = 0.24;
const LAMP_X = 0.65;
const LAMP_Y = 0.73;
/** The post's drawn width: post.webp is 78 by 256. */
const POST_W = (POST_H * 78) / 256;
const LAMP = rgb("#ffcf7a");
const RAGE = rgb("#ff5a4d");
const WARN = "255,77,77";
const CALL = "185,140,255";
/** Falling ash on Ember Waste (hazards.ts). */
const ASH = "255,140,60";
const MAX_ELITE_ARROWS = 3;

function glowAt(c: CanvasRenderingContext2D, color: string, x: number, y: number, r: number): void {
  c.drawImage(glow(color), x - r, y - r, r * 2, r * 2);
}

/** How high a leaping boss is off the ground, in world units. */
export function airLift(e: Enemy): number {
  if (!airborne(e)) return 0;
  const at = e.atk!;
  const f = at.m > 0 ? 1 - Math.max(0, at.t) / at.m : 1;
  return Math.sin(Math.PI * f) * 70;
}

/** Under an enraged boss, a red glow that beats with it. */
export function rageAura(c: CanvasRenderingContext2D, w: World, e: Enemy): void {
  if (e.ph !== 2) return;
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = 0.45 + 0.2 * Math.sin(w.t * 8);
  glowAt(c, RAGE, e.x, e.y, e.r * 2.3);
  c.globalAlpha = 1;
  c.globalCompositeOperation = "source-over";
}

/** The warnings, drawn above the dark so they read anywhere on the screen. */
export function drawWarns(c: CanvasRenderingContext2D, w: World): void {
  const list = w.warns;
  if (!list?.length) return;
  for (const wn of list) {
    const p = wn.max > 0 ? Math.min(1, 1 - wn.t / wn.max) : 1;
    const col = wn.sp ? CALL : wn.burn ? ASH : WARN;
    if (wn.k === "circle") {
      c.fillStyle = `rgba(${col},0.13)`;
      c.beginPath();
      c.arc(wn.x, wn.y, wn.r, 0, Math.PI * 2);
      c.fill();
      // The fill grows to the edge as the hit comes.
      c.fillStyle = `rgba(${col},${0.22 + p * 0.2})`;
      c.beginPath();
      c.arc(wn.x, wn.y, Math.max(0.5, wn.r * p), 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = `rgba(${col},${0.6 + 0.3 * Math.sin(w.t * 18)})`;
      c.lineWidth = 1.6;
      c.beginPath();
      c.arc(wn.x, wn.y, wn.r, 0, Math.PI * 2);
      c.stroke();
      continue;
    }
    c.save();
    c.translate(wn.x, wn.y);
    c.rotate(wn.a);
    if (wn.t > 0) {
      c.fillStyle = `rgba(${col},0.12)`;
      c.fillRect(0, -wn.r, wn.len, wn.r * 2);
      c.fillStyle = `rgba(${col},${0.2 + p * 0.22})`;
      c.fillRect(0, -wn.r, wn.len * p, wn.r * 2);
      c.strokeStyle = `rgba(${col},${0.55 + 0.3 * Math.sin(w.t * 18)})`;
      c.lineWidth = 1.4;
      c.strokeRect(0, -wn.r, wn.len, wn.r * 2);
    } else {
      // A live beam: a white core in a violet glow, fading as it ends.
      const f = wn.live > 0 ? Math.max(0, 1 + wn.t / wn.live) : 0;
      c.globalCompositeOperation = "lighter";
      c.globalAlpha = 0.5 * f;
      c.fillStyle = "#c44dff";
      c.fillRect(0, -wn.r * 1.9, wn.len, wn.r * 3.8);
      c.globalAlpha = 0.9 * f;
      c.fillStyle = "#ffe9ff";
      c.fillRect(0, -wn.r * 0.7, wn.len, wn.r * 1.4);
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
    }
    c.restore();
  }
}

/** The ring of lantern posts. They rise one after another when the arena is raised. */
export function drawArena(c: CanvasRenderingContext2D, w: World, k: number, inView: (x: number, y: number, pad: number) => boolean): void {
  const a = w.arena;
  if (!a) return;
  const rise = Math.min(1, a.t / 0.9);
  c.strokeStyle = `rgba(255,207,122,${0.22 * rise})`;
  c.lineWidth = 3;
  c.setLineDash([10, 12]);
  c.lineDashOffset = -w.t * 12;
  c.save();
  if (shapeOf(w) === "court") {
    // A ring raised in a corner runs on under the walls, not over them.
    c.beginPath();
    c.rect(-COURT, -COURT, COURT * 2, COURT * 2);
    c.clip();
  }
  c.beginPath();
  c.arc(a.x, a.y, a.r, 0, Math.PI * 2);
  c.stroke();
  c.restore();
  c.setLineDash([]);
  const im = art(url("post"), POST_H * k);
  for (let i = 0; i < ARENA_POSTS; i++) {
    const at = arenaPost(w, i);
    if (!at) continue;
    const [x, y] = at;
    if (!inView(x, y, POST_H)) continue;
    const f = Math.max(0, Math.min(1, (a.t - i * 0.025) / 0.45));
    if (f <= 0) continue;
    const up = 1 - (1 - f) ** 3;
    if (im) {
      // The post rises out of the ground: its top shows first.
      const H = POST_H * up;
      const dw = (im.width / im.height) * POST_H;
      c.drawImage(im, 0, 0, im.width, im.height * up, x - dw * POLE_X, y - H, dw, H);
    } else {
      c.fillStyle = "#2a2433";
      c.fillRect(x - 2, y - POST_H * up, 4, POST_H * up);
      c.fillStyle = "#ffcf7a";
      c.beginPath();
      c.arc(x + POST_W * (LAMP_X - POLE_X), y - POST_H * LAMP_Y * up, 5, 0, Math.PI * 2);
      c.fill();
    }
  }
}

/** The posts' lanterns, drawn above the dark so the ring shows past the keeper's light. */
export function arenaLamps(c: CanvasRenderingContext2D, w: World, inView: (x: number, y: number, pad: number) => boolean): void {
  const a = w.arena;
  if (!a) return;
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < ARENA_POSTS; i++) {
    const at = arenaPost(w, i);
    if (!at) continue;
    const [x, y] = at;
    if (!inView(x, y, POST_H)) continue;
    const f = Math.max(0, Math.min(1, (a.t - i * 0.025) / 0.45));
    if (f <= 0) continue;
    const up = 1 - (1 - f) ** 3;
    c.globalAlpha = (0.6 + 0.15 * Math.sin(w.t * 7 + i)) * up;
    glowAt(c, LAMP, x + POST_W * (LAMP_X - POLE_X), y - POST_H * LAMP_Y * up, 24);
  }
  c.globalAlpha = 1;
  c.globalCompositeOperation = "source-over";
}

/** True while a boss winds up an attack and none of its warnings shows on the screen. */
function unseenWindUp(w: World, S: Screen, e: Enemy): boolean {
  if (e.atk?.s !== 0) return false;
  const hw = S.w / 2 / S.s;
  const hh = S.h / 2 / S.s;
  const seen = (x: number, y: number, r: number): boolean => Math.abs(x - w.x) < hw + r && Math.abs(y - w.y) < hh + r;
  for (const x of w.warns ?? []) {
    if (x.src !== e.id) continue;
    if (x.k === "circle" ? seen(x.x, x.y, x.r) : [0, 0.5, 1].some((f) => seen(x.x + Math.cos(x.a) * x.len * f, x.y + Math.sin(x.a) * x.len * f, x.r))) return false;
  }
  return true;
}

/** Screen-space boss HUD: the countdown, the name card, the phase mark and the off-screen arrows. */
export function bossHud(c: CanvasRenderingContext2D, w: World, S: Screen): void {
  c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  // Bosses keep coming every five minutes after dawn too (Overtime), so the countdown does as well.
  const left = w.nextBoss - w.t;
  if (!bossAlive(w) && left > 0 && left <= 5) countdown(c, w, S, left);
  // The newest boss gets the name card: an older one may still be alive when the next arrives.
  let boss: Enemy | null = null;
  for (const e of w.enemies) {
    if (!e.boss || e.hp <= 0) continue;
    if (!boss || e.id > boss.id) boss = e;
    // A wind-up whose warning is all off the screen turns the arrow red and bigger,
    // so an attack from beyond the edge never starts unannounced.
    if (unseenWindUp(w, S, e)) pointTo(c, w, S, e.x, e.y, "#ff5a5a", 1.75);
    else pointTo(c, w, S, e.x, e.y, "#c44dff", 1.3);
  }
  if (boss) {
    const age = w.t - (w.nextBoss - BOSS_EVERY);
    if (age >= 0 && age < 2.6) nameCard(c, S, boss, age);
  }
  // Long Shadow's shed chests are its only evolutions; one across the ring gets an arrow.
  if (w.mode === "shadow") for (const it of w.items) if (it.k === "chest") pointTo(c, w, S, it.x, it.y, "#ffd36b", 1.1);
  // Elites off the screen, at most a few so a late night is not ringed with arrows.
  // A treasure moth already has its own arrow (omen-draw.ts).
  let n = 0;
  for (const e of w.enemies) {
    if (n >= MAX_ELITE_ARROWS) break;
    if (!e.elite || e.boss || e.hp <= 0 || e.rich !== undefined) continue;
    if (Math.abs(e.x - w.x) * S.s < S.w / 2 && Math.abs(e.y - w.y) * S.s < S.h / 2) continue;
    pointTo(c, w, S, e.x, e.y, "#ffd36b", 0.75);
    n++;
  }
}

function countdown(c: CanvasRenderingContext2D, w: World, S: Screen, left: number): void {
  const [k] = bossAt(w, w.nextBoss);
  const n = Math.ceil(left);
  const f = n - left;
  const y = bannerY(S);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.globalAlpha = Math.min(1, (5 - left) * 3);
  c.fillStyle = "rgba(10,8,26,0.7)";
  roundRect(c, S.w / 2 - 110, y - 34, 220, 72, 12);
  c.fill();
  c.font = "900 11px Nunito, system-ui, sans-serif";
  c.fillStyle = "#ff8b8b";
  c.fillText(w.gen >= 3 ? "BOSS INCOMING · STAY IN THE RING" : "BOSS INCOMING", S.w / 2, y - 20);
  // Each number lands big and settles.
  const pop = 1 + Math.max(0, 0.25 - f) * 1.6;
  c.font = `700 ${Math.round(28 * pop)}px Fraunces, Georgia, serif`;
  c.fillStyle = "#fff4e0";
  c.fillText(String(n), S.w / 2, y + 2);
  c.font = "800 11px Nunito, system-ui, sans-serif";
  c.fillStyle = "rgba(255,244,224,0.8)";
  c.fillText(ENEMIES[k].name, S.w / 2, y + 25);
  c.globalAlpha = 1;
}

function nameCard(c: CanvasRenderingContext2D, S: Screen, e: Enemy, age: number): void {
  const a = Math.min(1, age / 0.25, (2.6 - age) / 0.4);
  const slide = (1 - Math.min(1, age / 0.3)) ** 2 * 40;
  const y = bannerY(S);
  const bw = Math.min(S.w - 24, 340);
  c.globalAlpha = a;
  const g = c.createLinearGradient(S.w / 2 - bw / 2, 0, S.w / 2 + bw / 2, 0);
  g.addColorStop(0, "rgba(40,10,60,0)");
  g.addColorStop(0.2, "rgba(40,10,60,0.85)");
  g.addColorStop(0.8, "rgba(40,10,60,0.85)");
  g.addColorStop(1, "rgba(40,10,60,0)");
  c.fillStyle = g;
  c.fillRect(S.w / 2 - bw / 2, y - 28, bw, 56);
  c.fillStyle = "#c44dff";
  c.fillRect(S.w / 2 - bw * 0.3, y - 28, bw * 0.6, 1.5);
  c.fillRect(S.w / 2 - bw * 0.3, y + 26.5, bw * 0.6, 1.5);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "700 24px Fraunces, Georgia, serif";
  c.fillStyle = "#fff4e0";
  c.fillText(ENEMIES[e.k].name, S.w / 2 - slide, y - 6);
  c.font = "italic 600 12px Fraunces, Georgia, serif";
  c.fillStyle = "#e3c4ff";
  c.fillText(bossTitle(e.k), S.w / 2 + slide, y + 15);
  c.globalAlpha = 1;
}

/** The boss bar's extras: a mark at half health where the boss enrages, red once it has. */
export function bossBarMark(c: CanvasRenderingContext2D, w: World, e: Enemy, bx: number, by: number, bw: number, fill = e.hp / e.max): void {
  if (w.gen < 3) return;
  if (e.ph === 2) {
    c.fillStyle = "#ff5a4d";
    c.fillRect(bx, by, bw * Math.max(0, fill), 6);
  }
  c.fillStyle = "rgba(255,244,224,0.85)";
  c.fillRect(bx + bw / 2 - 1, by - 2, 2, 10);
}
