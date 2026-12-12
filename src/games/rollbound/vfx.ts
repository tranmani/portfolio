/**
 * Rollbound's battle effects on top of the shared particle pool: sword
 * slashes, claw marks, flying orbs from the dice to the enemy, big banners
 * ("CRITICAL!", hand names), speed lines and a small timer queue so an impact
 * can land a beat after the swing starts. Only a few of these exist at once,
 * so plain arrays are fine.
 */
import { glowSprite } from "../core/fx";

type C = CanvasRenderingContext2D;

interface Slash {
  x: number;
  y: number;
  r: number;
  a: number;
  life: number;
  dur: number;
  color: string;
  claw: boolean;
}

interface Orb {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  delay: number;
  life: number;
  dur: number;
  color: string;
  size: number;
}

interface Banner {
  text: string;
  sub: string;
  y: number;
  life: number;
  dur: number;
  color: string;
  size: number;
}

const slashes: Slash[] = [];
const orbs: Orb[] = [];
const banners: Banner[] = [];
type Timer = { t: number; fn: () => void };
const timers: Timer[] = [];
let lines = 0;
let linesX = 0;
let linesY = 0;
let linesColor = "#fff";

export function clearVfx(): void {
  slashes.length = orbs.length = banners.length = timers.length = 0;
  lines = 0;
}

export const vfxBusy = (): boolean => slashes.length > 0 || orbs.length > 0 || banners.length > 0 || timers.length > 0 || lines > 0;

/** True when the player asked the system for reduced motion. */
export const calm = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Runs fn after s seconds of animation time. */
export function later(s: number, fn: () => void): void {
  timers.push({ t: s, fn });
}

export function slash(x: number, y: number, r: number, color: string, a = -0.6): void {
  slashes.push({ x, y, r, a, life: 0.32, dur: 0.32, color, claw: false });
}

export function claw(x: number, y: number, r: number, color: string): void {
  slashes.push({ x, y, r, a: 0.9, life: 0.38, dur: 0.38, color, claw: true });
}

export function orb(x0: number, y0: number, x1: number, y1: number, color: string, delay: number, size = 7, dur = 0.22): void {
  orbs.push({ x0, y0, x1, y1, delay, life: dur, dur, color, size });
}

export function banner(text: string, y: number, color: string, size: number, sub = "", dur = 0.9): void {
  // A newer banner replaces one at the same height, so they never stack into mush.
  for (let i = banners.length - 1; i >= 0; i--) if (Math.abs(banners[i]!.y - y) < size) banners.splice(i, 1);
  banners.push({ text, sub, y, life: dur, dur, color, size });
}

export function speedLines(x: number, y: number, color: string): void {
  if (calm()) return;
  lines = 0.35;
  linesX = x;
  linesY = y;
  linesColor = color;
}

export function stepVfx(dt: number): void {
  // Callbacks due this frame run in due order, ties in the order they were queued,
  // so effects booked for the same beat apply in event order.
  const due: Timer[] = [];
  for (let i = 0; i < timers.length; ) {
    const tm = timers[i]!;
    tm.t -= dt;
    if (tm.t <= 0) {
      timers.splice(i, 1);
      due.push(tm);
    } else i++;
  }
  due.sort((a, b) => a.t - b.t);
  for (const tm of due) tm.fn();
  for (let i = slashes.length - 1; i >= 0; i--) if ((slashes[i]!.life -= dt) <= 0) slashes.splice(i, 1);
  for (let i = orbs.length - 1; i >= 0; i--) {
    const o = orbs[i]!;
    if (o.delay > 0) o.delay -= dt;
    else if ((o.life -= dt) <= 0) orbs.splice(i, 1);
  }
  for (let i = banners.length - 1; i >= 0; i--) if ((banners[i]!.life -= dt) <= 0) banners.splice(i, 1);
  lines = Math.max(0, lines - dt);
}

/** Slashes, orbs and speed lines: drawn over the scene, under the HUD. */
export function drawWorldVfx(c: C, w: number, h: number): void {
  if (lines > 0) {
    const k = lines / 0.35;
    c.save();
    c.globalAlpha = k * 0.55;
    c.strokeStyle = linesColor;
    c.lineCap = "round";
    const far = Math.hypot(w, h);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + i * 0.37;
      const r0 = 60 + ((i * 53) % 40) + (1 - k) * 60;
      c.lineWidth = 2 + (i % 3);
      c.beginPath();
      c.moveTo(linesX + Math.cos(a) * r0, linesY + Math.sin(a) * r0);
      c.lineTo(linesX + Math.cos(a) * far, linesY + Math.sin(a) * far);
      c.stroke();
    }
    c.restore();
  }
  for (const s of slashes) {
    const k = 1 - s.life / s.dur;
    c.save();
    c.translate(s.x, s.y);
    c.rotate(s.a);
    c.lineCap = "round";
    if (s.claw) {
      // Three parallel rakes that draw in, then fade.
      const grow = Math.min(1, k * 3);
      c.globalAlpha = 1 - Math.max(0, k - 0.4) / 0.6;
      for (let j = -1; j <= 1; j++) {
        c.strokeStyle = s.color;
        c.lineWidth = s.r * 0.09;
        c.beginPath();
        c.moveTo(j * s.r * 0.28 - s.r * 0.6, -s.r * 0.6);
        c.lineTo(j * s.r * 0.28 - s.r * 0.6 + s.r * 1.2 * grow, -s.r * 0.6 + s.r * 1.2 * grow);
        c.stroke();
      }
    } else {
      // A crescent that sweeps across, white core and coloured edge.
      const sweep = Math.min(1, k * 2.6);
      const a0 = -1.3;
      const a1 = a0 + 2.6 * sweep;
      c.globalAlpha = 1 - Math.max(0, k - 0.45) / 0.55;
      c.strokeStyle = s.color;
      c.lineWidth = s.r * 0.22;
      c.beginPath();
      c.arc(0, 0, s.r, a0, a1);
      c.stroke();
      c.strokeStyle = "#ffffff";
      c.lineWidth = s.r * 0.08;
      c.beginPath();
      c.arc(0, 0, s.r, a0, a1);
      c.stroke();
    }
    c.restore();
  }
  for (const o of orbs) {
    if (o.delay > 0) continue;
    const k = 1 - o.life / o.dur;
    const e = k * k;
    const x = o.x0 + (o.x1 - o.x0) * e;
    const y = o.y0 + (o.y1 - o.y0) * e - Math.sin(k * Math.PI) * 50;
    const g = glowSprite(o.color);
    const s = o.size * 5;
    c.save();
    c.globalCompositeOperation = "lighter";
    c.drawImage(g, x - s / 2, y - s / 2, s, s);
    c.restore();
    c.fillStyle = "#fffbe8";
    c.beginPath();
    c.arc(x, y, o.size * 0.55, 0, Math.PI * 2);
    c.fill();
  }
}

/** Big centred banners: drawn last, over everything. */
export function drawBanners(c: C, cx: number, font: string): void {
  for (const b of banners) {
    const k = 1 - b.life / b.dur;
    const pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.55 : k < 0.25 ? 1.15 - ((k - 0.15) / 0.1) * 0.15 : 1;
    const alpha = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
    c.save();
    c.globalAlpha = alpha;
    c.translate(cx, b.y - k * 14);
    c.scale(pop, pop);
    c.font = `900 ${b.size}px ${font}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineJoin = "round";
    c.lineWidth = b.size * 0.22;
    c.strokeStyle = "#1a1224";
    c.strokeText(b.text, 0, 0);
    c.fillStyle = b.color;
    c.fillText(b.text, 0, 0);
    if (b.sub) {
      c.font = `900 ${Math.round(b.size * 0.45)}px ${font}`;
      c.lineWidth = b.size * 0.14;
      c.strokeText(b.sub, 0, b.size * 0.75);
      c.fillStyle = "#fff6dc";
      c.fillText(b.sub, 0, b.size * 0.75);
    }
    c.restore();
  }
}
