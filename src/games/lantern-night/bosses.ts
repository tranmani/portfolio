import { spawn } from "./spawn";
import { R, type Enemy, type World } from "./world";

/** What bosses and ranged shadows do beyond walking at the keeper. */

export function orb(w: World, e: Enemy, a: number, speed: number): void {
  w.shots.push({ k: "orb", x: e.x, y: e.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg: e.dmg * 0.8, life: 4, pierce: 0, r: 6, tgt: -1, back: false, hits: [] });
}

export function bossAct(w: World, e: Enemy, dt: number, d: number, dx: number, dy: number): void {
  e.t -= dt;
  e.t2 -= dt;
  if (e.t <= 0) {
    if (e.k === "moth") {
      e.t = 5;
      for (let i = 0; i < 7; i++) spawn(w, "wisp", e.x + Math.cos(i) * 40, e.y + Math.sin(i) * 40);
    } else {
      e.t = e.k === "warden" ? 3.4 : 2.8;
      const n = e.k === "warden" ? 12 : 16;
      const off = R.next();
      for (let i = 0; i < n; i++) orb(w, e, ((i + off) / n) * Math.PI * 2, 110);
      if (e.k === "eclipse" && R.chance(0.5)) for (let i = 0; i < 8; i++) spawn(w, "shade", e.x + Math.cos(i) * 60, e.y + Math.sin(i) * 60);
    }
  }
  if (e.t2 <= 0 && d < 380) {
    e.t2 = e.k === "moth" ? 6.5 : 8;
    e.kx = (dx / d) * 330;
    e.ky = (dy / d) * 330;
  }
}
