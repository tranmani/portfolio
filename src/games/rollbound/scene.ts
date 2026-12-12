/**
 * Rollbound's battle backdrops, one per act: a dusk forest, a moonlit crypt
 * and a burning keep. The still layers are painted once into a cached canvas;
 * a few cheap moving things (fireflies, mist, embers, torch glow) are drawn
 * every frame on top.
 */
import { glowSprite } from "../core/fx";
import { roundRect } from "../core/canvas";

type C = CanvasRenderingContext2D;

export interface Area {
  w: number;
  h: number;
  dpr: number;
  /** Top of the scene band (below the HUD) and the ground line. */
  top: number;
  ground: number;
  /** Bottom of the scene in stacked layout; in side layout the felt starts at split. */
  bottom: number;
  split: number;
  hud: number;
}

interface Biome {
  sky: [string, string, string];
  sun: string;
  far: string;
  mid: string;
  ground: [string, string];
  moon: boolean;
}

const BIOMES: Biome[] = [
  { sky: ["#3e4f86", "#e38b6c", "#f6c98a"], sun: "#ffe6a8", far: "#7a5f86", mid: "#2f4b3c", ground: ["#5d8a4a", "#3a5a32"], moon: false },
  { sky: ["#141632", "#3a3466", "#6c5a92"], sun: "#e8ecff", far: "#2c2a4c", mid: "#1d1b33", ground: ["#4a4560", "#2c2840"], moon: true },
  { sky: ["#2a0f1a", "#7a2a22", "#e2683a"], sun: "#ffb35a", far: "#4a1c1e", mid: "#26111a", ground: ["#5a3530", "#2e1a1c"], moon: false },
];

let cache: HTMLCanvasElement | null = null;
let cacheKey = "";

function seeded(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
}

function ridge(c: C, w: number, base: number, amp: number, steps: number, rnd: () => number, bottom: number, fill: string | CanvasGradient, jag = false): void {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(0, bottom);
  let px = 0;
  let py = base - rnd() * amp;
  c.lineTo(0, py);
  for (let i = 1; i <= steps; i++) {
    const x = (w * i) / steps;
    const y = base - rnd() * amp;
    if (jag) c.lineTo(x, y);
    else c.quadraticCurveTo(px + (x - px) / 2, Math.min(py, y) - amp * 0.3, x, y);
    px = x;
    py = y;
  }
  c.lineTo(w, bottom);
  c.closePath();
  c.fill();
}

function pine(c: C, x: number, y: number, s: number): void {
  c.beginPath();
  c.moveTo(x, y - s * 2.2);
  for (let i = 0; i < 3; i++) {
    const ty = y - s * 2.2 + s * 0.7 * (i + 1);
    c.lineTo(x + s * (0.45 + i * 0.18), ty);
    c.lineTo(x + s * (0.2 + i * 0.1), ty);
  }
  c.lineTo(x + s * 0.1, y);
  c.lineTo(x - s * 0.1, y);
  for (let i = 2; i >= 0; i--) {
    const ty = y - s * 2.2 + s * 0.7 * (i + 1);
    c.lineTo(x - s * (0.2 + i * 0.1), ty);
    c.lineTo(x - s * (0.45 + i * 0.18), ty);
  }
  c.closePath();
  c.fill();
}

function tomb(c: C, x: number, y: number, s: number): void {
  c.beginPath();
  c.moveTo(x - s * 0.4, y);
  c.lineTo(x - s * 0.4, y - s * 0.7);
  c.arc(x, y - s * 0.7, s * 0.4, Math.PI, 0);
  c.lineTo(x + s * 0.4, y);
  c.closePath();
  c.fill();
}

function tower(c: C, x: number, y: number, tw: number, th: number, lit: string): void {
  c.fillRect(x - tw / 2, y - th, tw, th);
  // Battlements and one lit window.
  const n = 3;
  for (let i = 0; i < n; i++) c.fillRect(x - tw / 2 + (i * tw) / n, y - th - tw * 0.18, tw / n / 1.6, tw * 0.18);
  const save = c.fillStyle;
  c.fillStyle = lit;
  c.fillRect(x - tw * 0.1, y - th * 0.7, tw * 0.2, tw * 0.3);
  c.fillStyle = save;
}

function felt(c: C, x: number, y: number, w: number, h: number): void {
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, "#22433a");
  g.addColorStop(1, "#14271f");
  c.fillStyle = g;
  c.fillRect(x, y, w, h);
  // Wood rail along the top edge of the tray.
  const rail = c.createLinearGradient(0, y, 0, y + 10);
  rail.addColorStop(0, "#9a6a3e");
  rail.addColorStop(1, "#4e3018");
  c.fillStyle = rail;
  c.fillRect(x, y, w, 10);
  c.fillStyle = "rgba(255,230,180,0.25)";
  c.fillRect(x, y + 1, w, 2);
  // Soft vignette so the dice pop out of the middle.
  const v = c.createRadialGradient(x + w / 2, y + h * 0.55, Math.min(w, h) * 0.2, x + w / 2, y + h * 0.55, Math.max(w, h) * 0.8);
  v.addColorStop(0, "rgba(80,160,120,0.12)");
  v.addColorStop(1, "rgba(0,0,0,0.35)");
  c.fillStyle = v;
  c.fillRect(x, y + 10, w, h - 10);
}

export function backdrop(a: Area, act: number): HTMLCanvasElement {
  const key = `${a.w}x${a.h}@${a.dpr}:${act}:${a.split}:${Math.round(a.ground)}:${Math.round(a.bottom)}`;
  if (cache && cacheKey === key) return cache;
  cacheKey = key;
  cache = document.createElement("canvas");
  cache.width = Math.round(a.w * a.dpr);
  cache.height = Math.round(a.h * a.dpr);
  const c = cache.getContext("2d")!;
  c.scale(a.dpr, a.dpr);
  const b = BIOMES[act]!;
  const W = a.split || a.w;
  const top = a.top;
  const gy = a.ground;
  const bottom = a.bottom;
  const H = gy - top;
  c.fillStyle = "#1c1626";
  c.fillRect(0, 0, a.w, a.h);
  c.save();
  c.beginPath();
  c.rect(0, top, W, bottom - top);
  c.clip();
  const sky = c.createLinearGradient(0, top, 0, gy);
  sky.addColorStop(0, b.sky[0]);
  sky.addColorStop(0.6, b.sky[1]);
  sky.addColorStop(1, b.sky[2]);
  c.fillStyle = sky;
  c.fillRect(0, top, W, gy - top);
  const rnd = seeded(act * 31 + 7);
  if (b.moon || act === 2) {
    // Stars (crypt) or drifting ash specks (keep), baked in.
    c.fillStyle = b.moon ? "rgba(255,255,255,0.8)" : "rgba(255,190,140,0.45)";
    for (let i = 0; i < 40; i++) {
      const s = rnd() < 0.15 ? 2 : 1;
      c.fillRect(rnd() * W, top + rnd() * H * 0.6, s, s);
    }
  }
  // Sun or moon with a halo.
  const sr = Math.max(8, Math.min(W, H) * 0.11);
  const sx = W * 0.76;
  const sy = top + H * 0.3;
  const halo = glowSprite(b.sun);
  c.globalAlpha = 0.55;
  c.drawImage(halo, sx - sr * 4, sy - sr * 4, sr * 8, sr * 8);
  c.globalAlpha = 1;
  c.fillStyle = b.sun;
  c.beginPath();
  c.arc(sx, sy, sr, 0, Math.PI * 2);
  c.fill();
  if (b.moon) {
    c.fillStyle = "rgba(120,120,170,0.35)";
    c.beginPath();
    c.arc(sx - sr * 0.3, sy - sr * 0.2, sr * 0.22, 0, Math.PI * 2);
    c.arc(sx + sr * 0.35, sy + sr * 0.3, sr * 0.15, 0, Math.PI * 2);
    c.fill();
  }
  // Far ridge with haze, then a mid layer that sets the act.
  const far = c.createLinearGradient(0, top + H * 0.35, 0, gy);
  far.addColorStop(0, b.far);
  far.addColorStop(1, b.sky[2]);
  ridge(c, W, top + H * 0.62, H * 0.22, 7, rnd, gy, far, act === 1);
  c.fillStyle = b.mid;
  if (act === 0) {
    ridge(c, W, top + H * 0.86, H * 0.08, 5, rnd, gy, b.mid);
    for (let i = 0; i < 9; i++) pine(c, (W * (i + rnd() * 0.6)) / 8.5, gy - H * 0.06, Math.max(6, H * (0.08 + rnd() * 0.07)));
  } else if (act === 1) {
    // Broken crypt arches and leaning tombstones.
    ridge(c, W, top + H * 0.88, H * 0.05, 6, rnd, gy, b.mid, true);
    for (let i = 0; i < 3; i++) {
      const x = W * (0.12 + i * 0.36);
      const pw = Math.max(5, W * 0.035);
      const ph = H * (0.38 + rnd() * 0.12);
      c.fillRect(x - pw / 2, gy - ph, pw, ph);
      c.fillRect(x + W * 0.12 - pw / 2, gy - ph * 0.8, pw, ph * 0.8);
      c.beginPath();
      c.arc(x + W * 0.06, gy - ph * 0.8, W * 0.06, Math.PI, 0);
      c.lineWidth = pw * 0.8;
      c.strokeStyle = b.mid;
      c.stroke();
    }
    for (let i = 0; i < 7; i++) tomb(c, W * (0.05 + rnd() * 0.9), gy - H * 0.04, Math.max(5, H * (0.07 + rnd() * 0.05)));
  } else {
    // A keep on the skyline with lit windows, and a lava glow at its foot.
    for (let i = 0; i < 4; i++) tower(c, W * (0.1 + i * 0.27 + rnd() * 0.05), gy - H * 0.05, Math.max(8, W * 0.07), H * (0.3 + rnd() * 0.25), "#ffb35a");
    c.fillStyle = b.mid;
    ridge(c, W, top + H * 0.9, H * 0.05, 6, rnd, gy, b.mid, true);
    const lava = c.createLinearGradient(0, gy - H * 0.2, 0, gy);
    lava.addColorStop(0, "rgba(255,120,40,0)");
    lava.addColorStop(1, "rgba(255,120,40,0.35)");
    c.fillStyle = lava;
    c.fillRect(0, gy - H * 0.2, W, H * 0.2);
  }
  // The ground the fighters stand on: a lit strip with stones and tufts.
  const gr = c.createLinearGradient(0, gy - 8, 0, bottom);
  gr.addColorStop(0, b.ground[0]);
  gr.addColorStop(1, b.ground[1]);
  c.fillStyle = gr;
  c.fillRect(0, gy - 8, W, bottom - gy + 8);
  c.fillStyle = "rgba(255,255,255,0.12)";
  c.fillRect(0, gy - 8, W, 2);
  for (let i = 0; i < 14; i++) {
    const x = rnd() * W;
    const y = gy - 2 + rnd() * Math.max(2, bottom - gy - 2);
    c.fillStyle = act === 0 ? "rgba(140,200,110,0.5)" : "rgba(0,0,0,0.22)";
    if (act === 0) {
      c.beginPath();
      c.moveTo(x - 4, y);
      c.lineTo(x - 1, y - 6);
      c.lineTo(x + 1, y);
      c.lineTo(x + 3, y - 5);
      c.lineTo(x + 5, y);
      c.fill();
    } else {
      c.beginPath();
      c.ellipse(x, y, 4 + rnd() * 5, 2 + rnd() * 2, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();
  // The dice tray: below the scene in stacked layout, on the right in side layout.
  if (a.split) felt(c, a.split, a.hud, a.w - a.split, a.h - a.hud);
  else felt(c, 0, bottom, a.w, a.h - bottom);
  return cache;
}

/** Moving bits over the backdrop. t is seconds. */
export function ambient(c: C, a: Area, act: number, t: number): void {
  const W = a.split || a.w;
  const H = a.ground - a.top;
  if (H < 30) return;
  c.save();
  c.beginPath();
  c.rect(0, a.top, W, a.bottom - a.top);
  c.clip();
  if (act === 0) {
    // Two slow clouds and a handful of fireflies.
    c.fillStyle = "rgba(255,240,230,0.35)";
    for (let i = 0; i < 2; i++) {
      const x = ((t * (6 + i * 4) + i * W * 0.55) % (W + 160)) - 80;
      const y = a.top + H * (0.14 + i * 0.12);
      roundRect(c, x, y, 70 + i * 30, 14 + i * 4, 9);
      c.fill();
    }
    const g = glowSprite("#ffe98a");
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 8; i++) {
      const x = (W * (i + 0.5)) / 8 + Math.sin(t * 0.7 + i * 2.1) * 18;
      const y = a.ground - H * (0.1 + ((i * 37) % 30) / 100) + Math.cos(t * 0.9 + i) * 10;
      const on = 0.5 + 0.5 * Math.sin(t * 2.3 + i * 1.7);
      c.globalAlpha = on * 0.9;
      c.drawImage(g, x - 6, y - 6, 12, 12);
    }
  } else if (act === 1) {
    // Ground mist rolling sideways.
    for (let i = 0; i < 3; i++) {
      const x = ((t * (8 + i * 5) + i * 120) % (W + 200)) - 100;
      const mg = c.createRadialGradient(x, a.ground - 6, 2, x, a.ground - 6, 90);
      mg.addColorStop(0, "rgba(190,190,240,0.22)");
      mg.addColorStop(1, "rgba(190,190,240,0)");
      c.fillStyle = mg;
      c.fillRect(x - 90, a.ground - 40, 180, 60);
    }
  } else {
    // Embers rising from the lava.
    const g = glowSprite("#ff9a4a");
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 12; i++) {
      const life = (t * (0.18 + (i % 4) * 0.05) + i * 0.137) % 1;
      const x = (W * ((i * 0.618) % 1)) + Math.sin(t * 1.3 + i) * 12;
      const y = a.ground - life * H * 0.9;
      c.globalAlpha = (1 - life) * 0.9;
      const s = 6 + (i % 3) * 3;
      c.drawImage(g, x - s / 2, y - s / 2, s, s);
    }
  }
  c.restore();
}
