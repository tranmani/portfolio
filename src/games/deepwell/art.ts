import { pic, preload, roundRect } from "../core/canvas";
import { ACTS, type HeroId, type ItemId, type MonKind } from "./content";

/**
 * Deepwell's sprites, drawn with canvas paths once per tile size and cached.
 * Every monster has its own silhouette and colour, so a crowded floor still
 * reads at a glance on a small phone.
 */
const cache = new Map<string, HTMLCanvasElement>();
let DPR = 2;

export function resetArt(dpr: number): void {
  DPR = dpr;
  cache.clear();
}

function make(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  let cv = cache.get(key);
  if (cv) return cv;
  cv = document.createElement("canvas");
  cv.width = Math.ceil(w * DPR);
  cv.height = Math.ceil(h * DPR);
  const c = cv.getContext("2d")!;
  c.scale(DPR, DPR);
  draw(c);
  cache.set(key, cv);
  return cv;
}

/** Painted pictures for heroes, monsters and items; the drawn shapes below stand in until they load. */
export const paintUrl = (name: string) => `/games/deepwell/${name}.webp`;

export function loadArt(hero: HeroId): Promise<void> {
  const mons: MonKind[] = ["rat", "bat", "slime", "archer", "skeleton", "bomber", "brute", "ghost", "spore", "mage", "wraith"];
  const items: ItemId[] = ["potion", "bomb", "blink", "freeze", "ward", "elixir", "storm"];
  const rest = ["ratking", "boneknight", "sporemother", "serpent", "heart", "mimic", "barrel", "fountain", "shrine", "i-chest", "i-coin"];
  return preload([paintUrl(hero), ...mons.map(paintUrl), ...items.map((i) => paintUrl(`i-${i}`)), ...rest.map(paintUrl)]);
}

/**
 * The painted picture fitted into an s by s square, standing on its bottom edge.
 * tint washes it in one colour for the hit flash. Null until the picture loads,
 * and nothing is cached until then, so the painted copy replaces the drawn one.
 */
function painted(name: string, s: number, opts: { glow?: string; tint?: string; flip?: boolean; pad?: number } = {}): HTMLCanvasElement | null {
  const key = `p${name}:${s}:${opts.pad ?? ""}:${opts.glow ?? ""}:${opts.tint ?? ""}:${opts.flip ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const im = pic(paintUrl(name));
  if (!im) return null;
  return make(key, s, s, (c) => {
    const pad = s * (opts.pad ?? 0.04);
    const box = s - pad * 2;
    const k = Math.min(box / im.naturalWidth, box / im.naturalHeight);
    const w = im.naturalWidth * k;
    const h = im.naturalHeight * k;
    c.imageSmoothingQuality = "high";
    if (opts.glow) {
      c.shadowColor = opts.glow;
      c.shadowBlur = s * 0.16;
    }
    if (opts.flip) {
      c.translate(s, 0);
      c.scale(-1, 1);
    }
    c.drawImage(im, (s - w) / 2, s - pad - h, w, h);
    c.shadowBlur = 0;
    if (opts.tint) {
      c.setTransform(DPR, 0, 0, DPR, 0, 0);
      c.globalCompositeOperation = "source-atop";
      c.fillStyle = opts.tint;
      c.fillRect(0, 0, s, s);
    }
  });
}

function circle(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

function eyes(c: CanvasRenderingContext2D, x: number, y: number, gap: number, r: number, color = "#1b1414"): void {
  circle(c, x - gap, y, r, color);
  circle(c, x + gap, y, r, color);
}

function shade(c: CanvasRenderingContext2D, s: number): void {
  c.beginPath();
  c.ellipse(s * 0.5, s * 0.86, s * 0.3, s * 0.07, 0, 0, Math.PI * 2);
  c.fillStyle = "rgba(0,0,0,0.35)";
  c.fill();
}

// ---- Tiles ----

/** Floor, wall, stairs and spikes for one act. `v` picks one of a few floor variants. */
export function tileSprite(act: number, kind: number, v: number, s: number): HTMLCanvasElement {
  return make(`t${act}:${kind}:${v}:${s}`, s, s, (c) => {
    const a = ACTS[act] ?? ACTS[0]!;
    if (kind === 1) {
      c.fillStyle = a.wall;
      c.fillRect(0, 0, s, s);
      c.fillStyle = a.wallTop;
      roundRect(c, 1, 1, s - 2, s * 0.72, 4);
      c.fill();
      c.strokeStyle = "rgba(0,0,0,0.22)";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(2, s * 0.36);
      c.lineTo(s - 2, s * 0.36);
      c.moveTo(s * (v % 2 ? 0.35 : 0.6), 2);
      c.lineTo(s * (v % 2 ? 0.35 : 0.6), s * 0.36);
      c.moveTo(s * (v % 2 ? 0.7 : 0.25), s * 0.36);
      c.lineTo(s * (v % 2 ? 0.7 : 0.25), s * 0.72);
      c.stroke();
      return;
    }
    c.fillStyle = a.floor;
    c.fillRect(0, 0, s, s);
    c.strokeStyle = "rgba(255,255,255,0.05)";
    c.lineWidth = 1;
    c.strokeRect(0.5, 0.5, s - 1, s - 1);
    c.fillStyle = "rgba(255,255,255,0.045)";
    if (v === 1) {
      circle(c, s * 0.3, s * 0.7, s * 0.05, "rgba(255,255,255,0.06)");
      circle(c, s * 0.65, s * 0.35, s * 0.035, "rgba(255,255,255,0.05)");
    } else if (v === 2) {
      c.fillRect(s * 0.2, s * 0.25, s * 0.25, 1.5);
      c.fillRect(s * 0.55, s * 0.68, s * 0.2, 1.5);
    }
    if (kind === 2) {
      // Stairs: steps going down into a dark mouth, lit by the act's accent.
      c.fillStyle = "#0c0b10";
      roundRect(c, s * 0.14, s * 0.14, s * 0.72, s * 0.72, 6);
      c.fill();
      for (let i = 0; i < 4; i++) {
        c.fillStyle = `rgba(255,255,255,${0.32 - i * 0.07})`;
        c.fillRect(s * (0.2 + i * 0.04), s * (0.24 + i * 0.14), s * (0.6 - i * 0.08), s * 0.07);
      }
      c.strokeStyle = a.accent;
      c.lineWidth = 2;
      roundRect(c, s * 0.14, s * 0.14, s * 0.72, s * 0.72, 6);
      c.stroke();
    } else if (kind === 3) {
      c.fillStyle = "#8a8a94";
      for (const [px, py] of [
        [0.28, 0.3],
        [0.68, 0.3],
        [0.48, 0.55],
        [0.28, 0.78],
        [0.68, 0.78],
      ] as const) {
        c.beginPath();
        c.moveTo(s * (px - 0.09), s * (py + 0.08));
        c.lineTo(s * px, s * (py - 0.12));
        c.lineTo(s * (px + 0.09), s * (py + 0.08));
        c.closePath();
        c.fill();
      }
    }
  });
}

/** The fountain or shrine standing on a floor tile, drawn over the tile itself. */
export function featureSprite(kind: number, s: number): HTMLCanvasElement {
  const name = kind === 4 ? "fountain" : "shrine";
  const p = painted(name, s, { pad: 0.08 });
  if (p) return p;
  return make(`f${kind}:${s}`, s, s, (c) => {
    const m = s / 2;
    shade(c, s);
    if (kind === 4) {
      // A stone basin of glowing water.
      c.fillStyle = "#6d6a78";
      c.beginPath();
      c.ellipse(m, s * 0.64, s * 0.34, s * 0.18, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#58c7e6";
      c.beginPath();
      c.ellipse(m, s * 0.6, s * 0.26, s * 0.11, 0, 0, Math.PI * 2);
      c.fill();
      circle(c, m, s * 0.36, s * 0.07, "#9fe8ff");
      c.fillStyle = "#9fe8ff";
      c.fillRect(m - s * 0.02, s * 0.38, s * 0.04, s * 0.2);
    } else {
      // A standing stone with a burning rune.
      c.fillStyle = "#5d5868";
      c.beginPath();
      c.moveTo(s * 0.3, s * 0.84);
      c.lineTo(s * 0.34, s * 0.2);
      c.quadraticCurveTo(m, s * 0.06, s * 0.66, s * 0.2);
      c.lineTo(s * 0.7, s * 0.84);
      c.closePath();
      c.fill();
      c.strokeStyle = "#e2384b";
      c.lineWidth = s * 0.05;
      c.beginPath();
      c.moveTo(m, s * 0.3);
      c.lineTo(m, s * 0.62);
      c.moveTo(s * 0.4, s * 0.42);
      c.lineTo(s * 0.6, s * 0.5);
      c.stroke();
    }
  });
}

// ---- Monsters ----

export const MON_COLOR: Record<MonKind, string> = {
  rat: "#a8917b",
  bat: "#8b6fb8",
  slime: "#7ccf6a",
  slimelet: "#a2e58f",
  archer: "#c9a46b",
  skeleton: "#ece4d2",
  bomber: "#f08a4b",
  brute: "#c0644f",
  ghost: "#bfe3f0",
  spore: "#c08ae0",
  mage: "#7f8cf0",
  wraith: "#6f5a9a",
  ratking: "#b99a7a",
  boneknight: "#f2ead8",
  sporemother: "#d28ff0",
  serpent: "#4fb7b0",
  heart: "#ff6b6b",
  mimic: "#a8703f",
  barrel: "#b5793f",
};

function drawMon(c: CanvasRenderingContext2D, kind: MonKind, s: number): void {
  const col = MON_COLOR[kind];
  const m = s / 2;
  switch (kind) {
    case "rat":
    case "ratking": {
      shade(c, s);
      c.strokeStyle = "#d9a3a3";
      c.lineWidth = s * 0.04;
      c.beginPath();
      c.moveTo(s * 0.72, s * 0.7);
      c.quadraticCurveTo(s * 0.95, s * 0.7, s * 0.9, s * 0.48);
      c.stroke();
      c.beginPath();
      c.ellipse(m, s * 0.6, s * 0.26, s * 0.19, 0, 0, Math.PI * 2);
      c.fillStyle = col;
      c.fill();
      circle(c, s * 0.34, s * 0.42, s * 0.08, col);
      circle(c, s * 0.62, s * 0.42, s * 0.08, col);
      circle(c, s * 0.34, s * 0.42, s * 0.04, "#e8b4b4");
      circle(c, s * 0.62, s * 0.42, s * 0.04, "#e8b4b4");
      eyes(c, m, s * 0.56, s * 0.08, s * 0.035, "#e2384b");
      circle(c, m, s * 0.65, s * 0.03, "#5a3a3a");
      if (kind === "ratking") {
        c.fillStyle = "#f2c35c";
        c.beginPath();
        c.moveTo(s * 0.32, s * 0.36);
        c.lineTo(s * 0.34, s * 0.16);
        c.lineTo(s * 0.42, s * 0.27);
        c.lineTo(m, s * 0.12);
        c.lineTo(s * 0.58, s * 0.27);
        c.lineTo(s * 0.66, s * 0.16);
        c.lineTo(s * 0.68, s * 0.36);
        c.closePath();
        c.fill();
      }
      break;
    }
    case "bat": {
      c.fillStyle = col;
      for (const d of [-1, 1]) {
        c.beginPath();
        c.moveTo(m, s * 0.48);
        c.lineTo(m + d * s * 0.42, s * 0.3);
        c.lineTo(m + d * s * 0.34, s * 0.5);
        c.lineTo(m + d * s * 0.42, s * 0.62);
        c.closePath();
        c.fill();
      }
      circle(c, m, s * 0.5, s * 0.15, "#5b4580");
      eyes(c, m, s * 0.47, s * 0.06, s * 0.03, "#ffd75a");
      break;
    }
    case "slime":
    case "slimelet": {
      const r = kind === "slime" ? 0.32 : 0.22;
      shade(c, s);
      c.beginPath();
      c.moveTo(m - s * r, s * 0.82);
      c.quadraticCurveTo(m - s * r, s * (0.8 - r * 1.8), m, s * (0.8 - r * 1.8));
      c.quadraticCurveTo(m + s * r, s * (0.8 - r * 1.8), m + s * r, s * 0.82);
      c.closePath();
      c.fillStyle = col;
      c.fill();
      circle(c, m - s * r * 0.4, s * (0.8 - r * 1.2), s * r * 0.18, "rgba(255,255,255,0.55)");
      eyes(c, m, s * (0.82 - r * 0.8), s * r * 0.35, s * 0.035);
      break;
    }
    case "archer": {
      shade(c, s);
      c.fillStyle = "#5f7d4b";
      c.beginPath();
      c.moveTo(m, s * 0.16);
      c.lineTo(s * 0.74, s * 0.84);
      c.lineTo(s * 0.26, s * 0.84);
      c.closePath();
      c.fill();
      circle(c, m, s * 0.42, s * 0.12, "#2a2a22");
      eyes(c, m, s * 0.42, s * 0.05, s * 0.025, "#f2e0a0");
      c.strokeStyle = col;
      c.lineWidth = s * 0.045;
      c.beginPath();
      c.arc(s * 0.62, m, s * 0.26, -1.1, 1.1);
      c.stroke();
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(s * 0.74, s * 0.27);
      c.lineTo(s * 0.74, s * 0.73);
      c.stroke();
      break;
    }
    case "skeleton":
    case "boneknight": {
      shade(c, s);
      c.fillStyle = col;
      c.beginPath();
      c.arc(m, s * 0.44, s * 0.24, Math.PI * 0.9, Math.PI * 2.1);
      c.lineTo(s * 0.66, s * 0.72);
      c.lineTo(s * 0.34, s * 0.72);
      c.closePath();
      c.fill();
      eyes(c, m, s * 0.46, s * 0.1, s * 0.065);
      c.fillStyle = "#1b1414";
      for (let i = 0; i < 3; i++) c.fillRect(s * (0.41 + i * 0.07), s * 0.62, s * 0.035, s * 0.08);
      if (kind === "boneknight") {
        c.fillStyle = "#8f9bb0";
        c.beginPath();
        c.arc(m, s * 0.4, s * 0.27, Math.PI, Math.PI * 2);
        c.fill();
        c.fillStyle = "#e2384b";
        c.beginPath();
        c.moveTo(m, s * 0.13);
        c.quadraticCurveTo(s * 0.82, s * 0.02, s * 0.84, s * 0.3);
        c.quadraticCurveTo(s * 0.7, s * 0.18, m, s * 0.18);
        c.fill();
        c.strokeStyle = "#cfd6e2";
        c.lineWidth = s * 0.05;
        c.beginPath();
        c.moveTo(s * 0.16, s * 0.86);
        c.lineTo(s * 0.16, s * 0.36);
        c.stroke();
      }
      break;
    }
    case "bomber": {
      shade(c, s);
      circle(c, m, s * 0.56, s * 0.26, "#2b2525");
      circle(c, s * 0.42, s * 0.48, s * 0.06, "rgba(255,255,255,0.25)");
      c.strokeStyle = "#b08a5a";
      c.lineWidth = s * 0.04;
      c.beginPath();
      c.moveTo(m, s * 0.3);
      c.quadraticCurveTo(s * 0.62, s * 0.16, s * 0.7, s * 0.2);
      c.stroke();
      circle(c, s * 0.71, s * 0.19, s * 0.06, col);
      eyes(c, m, s * 0.58, s * 0.09, s * 0.04, "#ffb36b");
      break;
    }
    case "brute": {
      shade(c, s);
      c.fillStyle = col;
      roundRect(c, s * 0.18, s * 0.24, s * 0.64, s * 0.58, s * 0.14);
      c.fill();
      c.fillStyle = "#efe2c8";
      for (const d of [-1, 1]) {
        c.beginPath();
        c.moveTo(m + d * s * 0.22, s * 0.28);
        c.lineTo(m + d * s * 0.36, s * 0.08);
        c.lineTo(m + d * s * 0.3, s * 0.3);
        c.fill();
      }
      eyes(c, m, s * 0.46, s * 0.12, s * 0.045);
      c.fillStyle = "#1b1414";
      c.fillRect(s * 0.36, s * 0.62, s * 0.28, s * 0.05);
      break;
    }
    case "ghost": {
      c.globalAlpha = 0.85;
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(s * 0.24, s * 0.82);
      c.lineTo(s * 0.24, s * 0.46);
      c.arc(m, s * 0.46, s * 0.26, Math.PI, 0);
      c.lineTo(s * 0.76, s * 0.82);
      for (let i = 0; i < 3; i++) c.quadraticCurveTo(s * (0.72 - i * 0.17), s * 0.7, s * (0.67 - i * 0.17), s * 0.82);
      c.closePath();
      c.fill();
      c.globalAlpha = 1;
      eyes(c, m, s * 0.46, s * 0.09, s * 0.05, "#2a3a5a");
      break;
    }
    case "spore":
    case "sporemother": {
      const big = kind === "sporemother";
      shade(c, s);
      c.fillStyle = "#e8dcc4";
      roundRect(c, s * 0.4, s * 0.5, s * 0.2, s * 0.32, s * 0.06);
      c.fill();
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(m, s * 0.5, s * (big ? 0.42 : 0.32), s * (big ? 0.3 : 0.22), 0, Math.PI, Math.PI * 2);
      c.fill();
      for (const [px, py] of [
        [0.36, 0.38],
        [0.56, 0.32],
        [0.66, 0.44],
        [0.44, 0.46],
      ] as const)
        circle(c, s * px, s * py, s * 0.035, "rgba(255,255,255,0.7)");
      eyes(c, m, s * 0.62, s * 0.05, s * 0.025);
      break;
    }
    case "mage": {
      shade(c, s);
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(m, s * 0.36);
      c.lineTo(s * 0.72, s * 0.84);
      c.lineTo(s * 0.28, s * 0.84);
      c.closePath();
      c.fill();
      c.fillStyle = "#4b4fa8";
      c.beginPath();
      c.moveTo(m, s * 0.08);
      c.lineTo(s * 0.66, s * 0.38);
      c.lineTo(s * 0.34, s * 0.38);
      c.closePath();
      c.fill();
      circle(c, m, s * 0.44, s * 0.09, "#f1d9c0");
      eyes(c, m, s * 0.44, s * 0.04, s * 0.022);
      circle(c, s * 0.8, s * 0.36, s * 0.06, "#ffe57a");
      c.strokeStyle = "#8a6a4a";
      c.lineWidth = s * 0.03;
      c.beginPath();
      c.moveTo(s * 0.8, s * 0.42);
      c.lineTo(s * 0.8, s * 0.84);
      c.stroke();
      break;
    }
    case "wraith": {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(m, s * 0.12);
      c.quadraticCurveTo(s * 0.82, s * 0.3, s * 0.74, s * 0.88);
      c.lineTo(m, s * 0.74);
      c.lineTo(s * 0.26, s * 0.88);
      c.quadraticCurveTo(s * 0.18, s * 0.3, m, s * 0.12);
      c.fill();
      c.fillStyle = "#130f1c";
      c.beginPath();
      c.ellipse(m, s * 0.42, s * 0.14, s * 0.16, 0, 0, Math.PI * 2);
      c.fill();
      eyes(c, m, s * 0.42, s * 0.06, s * 0.03, "#9ff0ff");
      break;
    }
    case "serpent": {
      c.strokeStyle = col;
      c.lineCap = "round";
      c.lineWidth = s * 0.16;
      c.beginPath();
      c.moveTo(s * 0.18, s * 0.78);
      c.quadraticCurveTo(s * 0.3, s * 0.5, m, s * 0.66);
      c.quadraticCurveTo(s * 0.72, s * 0.8, s * 0.7, s * 0.42);
      c.stroke();
      circle(c, s * 0.66, s * 0.3, s * 0.16, col);
      c.fillStyle = "#2f7e79";
      c.beginPath();
      c.moveTo(s * 0.6, s * 0.16);
      c.lineTo(s * 0.66, s * 0.04);
      c.lineTo(s * 0.72, s * 0.16);
      c.fill();
      eyes(c, s * 0.66, s * 0.28, s * 0.06, s * 0.03, "#ffe57a");
      break;
    }
    case "mimic": {
      // A chest with its lid thrown open on a row of teeth and a tongue.
      shade(c, s);
      c.fillStyle = "#8a5a32";
      roundRect(c, s * 0.18, s * 0.48, s * 0.64, s * 0.34, s * 0.06);
      c.fill();
      c.fillStyle = "#5e1a24";
      c.fillRect(s * 0.22, s * 0.42, s * 0.56, s * 0.1);
      c.fillStyle = col;
      roundRect(c, s * 0.18, s * 0.14, s * 0.64, s * 0.24, s * 0.08);
      c.fill();
      c.fillStyle = "#f6efe0";
      for (let i = 0; i < 5; i++) {
        const x = s * (0.24 + i * 0.11);
        c.beginPath();
        c.moveTo(x, s * 0.38);
        c.lineTo(x + s * 0.05, s * 0.48);
        c.lineTo(x + s * 0.1, s * 0.38);
        c.fill();
      }
      c.fillStyle = "#e86a7a";
      c.beginPath();
      c.ellipse(m, s * 0.52, s * 0.1, s * 0.05, 0, 0, Math.PI * 2);
      c.fill();
      eyes(c, m, s * 0.26, s * 0.1, s * 0.035, "#f2c35c");
      break;
    }
    case "barrel": {
      // A banded powder keg with a short fuse.
      shade(c, s);
      c.fillStyle = col;
      roundRect(c, s * 0.26, s * 0.26, s * 0.48, s * 0.58, s * 0.14);
      c.fill();
      c.fillStyle = "#5a4030";
      c.fillRect(s * 0.26, s * 0.36, s * 0.48, s * 0.05);
      c.fillRect(s * 0.26, s * 0.7, s * 0.48, s * 0.05);
      c.fillStyle = "#2b2023";
      c.font = `900 ${Math.round(s * 0.2)}px system-ui, sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("!", m, s * 0.555);
      c.strokeStyle = "#d9d0bd";
      c.lineWidth = s * 0.03;
      c.beginPath();
      c.moveTo(m, s * 0.26);
      c.quadraticCurveTo(m + s * 0.08, s * 0.16, m + s * 0.04, s * 0.1);
      c.stroke();
      break;
    }
    case "heart": {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(m, s * 0.86);
      c.bezierCurveTo(s * 0.02, s * 0.5, s * 0.16, s * 0.1, m, s * 0.3);
      c.bezierCurveTo(s * 0.84, s * 0.1, s * 0.98, s * 0.5, m, s * 0.86);
      c.fill();
      c.strokeStyle = "#9e2b3a";
      c.lineWidth = s * 0.03;
      c.beginPath();
      c.moveTo(s * 0.36, s * 0.36);
      c.quadraticCurveTo(s * 0.44, s * 0.52, s * 0.4, s * 0.66);
      c.moveTo(s * 0.62, s * 0.34);
      c.quadraticCurveTo(s * 0.56, s * 0.5, s * 0.64, s * 0.62);
      c.stroke();
      eyes(c, m, s * 0.5, s * 0.08, s * 0.04, "#2a0c10");
      break;
    }
  }
}

export function monSprite(kind: MonKind, elite: boolean, s: number, white = false, flip = false): HTMLCanvasElement {
  const p = painted(kind === "slimelet" ? "slime" : kind, s, { pad: kind === "slimelet" ? 0.18 : undefined, glow: elite ? "#f2c35c" : undefined, tint: white ? "rgba(255,255,255,0.85)" : undefined, flip });
  if (p) return p;
  return make(`m${kind}:${elite ? 1 : 0}:${s}`, s, s, (c) => {
    if (elite) {
      c.shadowColor = "#f2c35c";
      c.shadowBlur = s * 0.18;
    }
    drawMon(c, kind, s);
    c.shadowBlur = 0;
    if (elite) {
      c.fillStyle = "#f2c35c";
      c.beginPath();
      c.moveTo(s * 0.08, s * 0.1);
      c.lineTo(s * 0.14, s * 0.22);
      c.lineTo(s * 0.02, s * 0.22);
      c.closePath();
      c.fill();
    }
  });
}

// ---- Heroes ----

export function heroSprite(id: HeroId, s: number, flip = false): HTMLCanvasElement {
  const p = painted(id, s, { flip });
  if (p) return p;
  return make(`h${id}:${s}`, s, s, (c) => {
    const m = s / 2;
    shade(c, s);
    const body = id === "knight" ? "#7fb2e5" : id === "rogue" ? "#6fbf6a" : id === "berserker" ? "#e58f6b" : "#b58ee8";
    c.fillStyle = body;
    roundRect(c, s * 0.28, s * 0.46, s * 0.44, s * 0.38, s * 0.12);
    c.fill();
    circle(c, m, s * 0.38, s * 0.17, "#f3d7bd");
    if (id === "knight") {
      c.fillStyle = "#cfd8e6";
      c.beginPath();
      c.arc(m, s * 0.36, s * 0.19, Math.PI, Math.PI * 2);
      c.fill();
      c.fillRect(s * 0.31, s * 0.34, s * 0.38, s * 0.06);
      c.fillStyle = "#e2384b";
      c.fillRect(m - s * 0.025, s * 0.1, s * 0.05, s * 0.1);
      c.fillStyle = "#9aa8bd";
      roundRect(c, s * 0.62, s * 0.5, s * 0.2, s * 0.26, s * 0.05);
      c.fill();
    } else if (id === "rogue") {
      c.fillStyle = "#3f7d3a";
      c.beginPath();
      c.arc(m, s * 0.37, s * 0.2, Math.PI * 1.05, Math.PI * 1.95);
      c.lineTo(s * 0.68, s * 0.5);
      c.lineTo(s * 0.32, s * 0.5);
      c.closePath();
      c.fill();
      c.fillStyle = "#1f2a1e";
      c.fillRect(s * 0.34, s * 0.35, s * 0.32, s * 0.07);
      c.strokeStyle = "#e6eef2";
      c.lineWidth = s * 0.04;
      c.beginPath();
      c.moveTo(s * 0.76, s * 0.5);
      c.lineTo(s * 0.86, s * 0.74);
      c.stroke();
    } else if (id === "berserker") {
      // Horned cap and a broad axe.
      c.fillStyle = "#8c6248";
      c.beginPath();
      c.arc(m, s * 0.34, s * 0.18, Math.PI, Math.PI * 2);
      c.fill();
      c.fillStyle = "#efe6d2";
      for (const d of [-1, 1]) {
        c.beginPath();
        c.moveTo(m + d * s * 0.14, s * 0.3);
        c.quadraticCurveTo(m + d * s * 0.3, s * 0.24, m + d * s * 0.26, s * 0.1);
        c.lineTo(m + d * s * 0.2, s * 0.28);
        c.fill();
      }
      c.strokeStyle = "#6b4a32";
      c.lineWidth = s * 0.04;
      c.beginPath();
      c.moveTo(s * 0.78, s * 0.8);
      c.lineTo(s * 0.78, s * 0.42);
      c.stroke();
      c.fillStyle = "#cfd8e6";
      c.beginPath();
      c.moveTo(s * 0.78, s * 0.42);
      c.quadraticCurveTo(s * 0.98, s * 0.46, s * 0.92, s * 0.62);
      c.lineTo(s * 0.78, s * 0.56);
      c.fill();
    } else {
      c.fillStyle = "#7a4fc0";
      c.beginPath();
      c.moveTo(s * 0.24, s * 0.32);
      c.lineTo(s * 0.62, s * 0.04);
      c.lineTo(s * 0.76, s * 0.32);
      c.closePath();
      c.fill();
      circle(c, s * 0.8, s * 0.52, s * 0.07, "#9ff0ff");
    }
    eyes(c, m, s * 0.41, s * 0.06, s * 0.025);
  });
}

// ---- Items, loot and bones ----

export function itemIcon(id: ItemId, s: number): HTMLCanvasElement {
  const p = painted(`i-${id}`, s, { pad: 0.02 });
  if (p) return p;
  return make(`i${id}:${s}`, s, s, (c) => {
    const m = s / 2;
    if (id === "potion" || id === "elixir") {
      c.fillStyle = id === "potion" ? "#e2505f" : "#f2c35c";
      c.beginPath();
      c.arc(m, s * 0.62, s * 0.24, 0, Math.PI * 2);
      c.fill();
      c.fillRect(m - s * 0.08, s * 0.2, s * 0.16, s * 0.24);
      c.fillStyle = "#c9a27a";
      c.fillRect(m - s * 0.1, s * 0.14, s * 0.2, s * 0.08);
      circle(c, m - s * 0.08, s * 0.56, s * 0.06, "rgba(255,255,255,0.6)");
    } else if (id === "bomb") {
      circle(c, m, s * 0.58, s * 0.26, "#2b2525");
      c.strokeStyle = "#b08a5a";
      c.lineWidth = s * 0.06;
      c.beginPath();
      c.moveTo(m, s * 0.32);
      c.lineTo(s * 0.66, s * 0.16);
      c.stroke();
      circle(c, s * 0.68, s * 0.15, s * 0.07, "#f08a4b");
    } else if (id === "blink") {
      c.strokeStyle = "#b58ee8";
      c.lineWidth = s * 0.08;
      c.beginPath();
      c.arc(m, m, s * 0.28, 0.4, Math.PI * 1.7);
      c.stroke();
      circle(c, m, m, s * 0.1, "#e7d7ff");
    } else if (id === "freeze") {
      c.strokeStyle = "#9fe0ff";
      c.lineWidth = s * 0.07;
      c.lineCap = "round";
      c.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        c.moveTo(m - Math.cos(a) * s * 0.32, m - Math.sin(a) * s * 0.32);
        c.lineTo(m + Math.cos(a) * s * 0.32, m + Math.sin(a) * s * 0.32);
      }
      c.stroke();
    } else if (id === "ward") {
      c.fillStyle = "#7fb2e5";
      c.beginPath();
      c.moveTo(m, s * 0.14);
      c.lineTo(s * 0.8, s * 0.26);
      c.quadraticCurveTo(s * 0.78, s * 0.7, m, s * 0.88);
      c.quadraticCurveTo(s * 0.22, s * 0.7, s * 0.2, s * 0.26);
      c.closePath();
      c.fill();
      c.fillStyle = "rgba(255,255,255,0.45)";
      c.fillRect(m - s * 0.03, s * 0.24, s * 0.06, s * 0.5);
    } else {
      c.fillStyle = "#ffe57a";
      c.beginPath();
      c.moveTo(s * 0.58, s * 0.08);
      c.lineTo(s * 0.26, s * 0.54);
      c.lineTo(s * 0.48, s * 0.54);
      c.lineTo(s * 0.4, s * 0.92);
      c.lineTo(s * 0.76, s * 0.42);
      c.lineTo(s * 0.54, s * 0.42);
      c.closePath();
      c.fill();
    }
  });
}

export function lootSprite(kind: "coin" | "chest", s: number): HTMLCanvasElement {
  const p = painted(`i-${kind}`, s, { pad: kind === "coin" ? 0.26 : 0.1 });
  if (p) return p;
  return make(`l${kind}:${s}`, s, s, (c) => {
    const m = s / 2;
    if (kind === "coin") {
      circle(c, m, m + s * 0.04, s * 0.17, "#b8862e");
      circle(c, m, m, s * 0.17, "#f2c35c");
      c.fillStyle = "#b8862e";
      c.fillRect(m - s * 0.025, m - s * 0.09, s * 0.05, s * 0.18);
    } else {
      shade(c, s);
      c.fillStyle = "#8a5a32";
      roundRect(c, s * 0.2, s * 0.36, s * 0.6, s * 0.44, s * 0.06);
      c.fill();
      c.fillStyle = "#a8703f";
      roundRect(c, s * 0.2, s * 0.3, s * 0.6, s * 0.18, s * 0.08);
      c.fill();
      c.fillStyle = "#f2c35c";
      c.fillRect(s * 0.2, s * 0.46, s * 0.6, s * 0.04);
      c.fillRect(m - s * 0.05, s * 0.44, s * 0.1, s * 0.12);
    }
  });
}

export function bonesSprite(s: number): HTMLCanvasElement {
  return make(`b:${s}`, s, s, (c) => {
    c.strokeStyle = "#d9d0bd";
    c.lineWidth = s * 0.07;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(s * 0.28, s * 0.74);
    c.lineTo(s * 0.72, s * 0.58);
    c.moveTo(s * 0.3, s * 0.56);
    c.lineTo(s * 0.7, s * 0.76);
    c.stroke();
    circle(c, s * 0.5, s * 0.42, s * 0.12, "#d9d0bd");
    eyes(c, s * 0.5, s * 0.42, s * 0.045, s * 0.025);
  });
}
