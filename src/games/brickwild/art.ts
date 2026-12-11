import { roundRect, sprite } from "../core/canvas";
import { BW, BH, type Brick } from "./levels";

/**
 * Brick and ball sprites for Brickwild, drawn once per size and reused. The
 * cache is cleared when the field is resized, so bricks stay sharp.
 */
const cache = new Map<string, HTMLCanvasElement>();
const scale = { s: 1, dpr: 1 };

export function setArtScale(s: number, dpr: number): void {
  scale.s = s;
  scale.dpr = dpr;
  cache.clear();
}

export const COLORS = ["#f08a6b", "#f2c35c", "#8fd18b", "#6fc3dc", "#b39af0", "#f08fb8", "#f0a24b", "#5fb58a"];
function brickSprite(key: string, fill: string, edge: string, mark: "" | "bomb" | "gold" | "steel"): HTMLCanvasElement {
  let s = cache.get(key);
  if (s) return s;
  const px = BW * scale.s;
  const ph = BH * scale.s;
  s = document.createElement("canvas");
  s.width = Math.ceil(px * scale.dpr);
  s.height = Math.ceil(ph * scale.dpr);
  const c = s.getContext("2d")!;
  c.scale(scale.dpr * scale.s, scale.dpr * scale.s);
  roundRect(c, 1, 1, BW - 2, BH - 2, 3);
  c.fillStyle = fill;
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.28)";
  roundRect(c, 2.5, 2, BW - 5, 4, 2);
  c.fill();
  c.strokeStyle = edge;
  c.lineWidth = 1;
  roundRect(c, 1, 1, BW - 2, BH - 2, 3);
  c.stroke();
  if (mark === "bomb") {
    c.fillStyle = "#2a1d1d";
    c.beginPath();
    c.arc(BW / 2, BH / 2 + 0.5, 4, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#ffd36b";
    c.fillRect(BW / 2 + 2, BH / 2 - 5, 2, 3);
  } else if (mark === "gold") {
    c.fillStyle = "#fff6c8";
    c.beginPath();
    c.moveTo(BW / 2, 3.5);
    c.lineTo(BW / 2 + 3.5, BH / 2);
    c.lineTo(BW / 2, BH - 3.5);
    c.lineTo(BW / 2 - 3.5, BH / 2);
    c.fill();
  } else if (mark === "steel") {
    c.strokeStyle = "rgba(255,255,255,0.5)";
    c.beginPath();
    c.moveTo(6, BH - 4);
    c.lineTo(12, 4);
    c.moveTo(BW - 12, BH - 4);
    c.lineTo(BW - 6, 4);
    c.stroke();
  }
  cache.set(key, s);
  return s;
}

export function spriteFor(b: Brick): HTMLCanvasElement {
  if (b.kind === "steel") {
    const k = b.hp / b.max;
    const g = Math.round(150 + 60 * k);
    return brickSprite(`steel${Math.ceil(k * 4)}`, `rgb(${g - 30},${g - 20},${g})`, "#5b6573", "steel");
  }
  if (b.kind === "bomb") return brickSprite("bomb", "#e0505a", "#8f2530", "bomb");
  if (b.kind === "gold") return brickSprite("gold", "#e9b53c", "#9a6f12", "gold");
  const col = COLORS[(b.r + b.hp * 3) % COLORS.length]!;
  const k = `p${col}${b.hp}`;
  return brickSprite(k, col, b.hp > 1 ? "rgba(40,20,10,0.55)" : "rgba(40,20,10,0.25)", "");
}

export const ballSprite = sprite(16, (c, s) => {
  const g = c.createRadialGradient(s * 0.4, s * 0.38, 1, s / 2, s / 2, s / 2);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(1, "#cfe6ff");
  c.fillStyle = g;
  c.beginPath();
  c.arc(s / 2, s / 2, s / 2 - 1, 0, Math.PI * 2);
  c.fill();
});
