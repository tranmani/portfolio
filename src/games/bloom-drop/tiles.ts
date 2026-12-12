import { roundRect } from "../core/canvas";
import { label, WEED } from "./logic";
import { flower, weed } from "./paint";

/** Tile colours by tier; the painted flowers sit on a soft bed of this colour. */
export const PAL = ["#f4b6a0", "#f6d77d", "#9fd49a", "#8cc7d6", "#c6a4e3", "#f29bb4", "#f0a24b", "#5fb58a", "#5a9bd8", "#9b7ad6", "#e0607e", "#d49a22", "#2f8f6f", "#3a6fc0", "#7b4cc0", "#c43b5c"];

/** Cell size, pixel ratio and animation clock; main.ts refreshes it before each frame. */
export const T = { cell: 40, dpr: 1, clock: 0 };

function ink(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const l = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return l > 150 ? "#3a2f2a" : "#ffffff";
}

/** A painted flower on a soft round bed in its tier colour, with its value on a small tag. */
function paintedTile(c: CanvasRenderingContext2D, art: HTMLCanvasElement, e: number, fill: string, cx: number, cy: number, sz: number, sway: number): void {
  c.fillStyle = "rgba(60,40,30,0.16)";
  roundRect(c, cx - sz / 2, cy - sz / 2 + 3, sz, sz, sz * 0.3);
  c.fill();
  c.fillStyle = fill;
  c.globalAlpha *= 0.55;
  roundRect(c, cx - sz / 2, cy - sz / 2, sz, sz, sz * 0.3);
  c.fill();
  c.globalAlpha /= 0.55;
  if (e >= 10) {
    // The rarest blooms shine.
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha *= 0.25 + 0.1 * Math.sin(T.clock * 3 + e);
    c.fillStyle = "#fff1b8";
    roundRect(c, cx - sz / 2, cy - sz / 2, sz, sz, sz * 0.3);
    c.fill();
    c.restore();
  }
  const h = sz * 1.05;
  const w = (art.width / art.height) * h;
  c.save();
  c.translate(cx, cy + sz * 0.45);
  c.rotate(sway * 0.06);
  c.drawImage(art, -w / 2, -h, w, h);
  c.restore();
  const t = label(e);
  const fs = Math.round(sz * (t.length > 3 ? 0.2 : 0.24));
  c.font = `900 ${fs}px Nunito, system-ui, sans-serif`;
  const tw = c.measureText(t).width + fs * 0.7;
  c.fillStyle = "rgba(255,250,242,0.92)";
  roundRect(c, cx + sz / 2 - tw - 2, cy + sz / 2 - fs * 1.25 - 2, tw, fs * 1.25, fs * 0.6);
  c.fill();
  c.fillStyle = "#3a2f2a";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(t, cx + sz / 2 - tw / 2 - 2, cy + sz / 2 - fs * 0.62 - 2);
}

export function drawTile(c: CanvasRenderingContext2D, e: number, x: number, y: number, s: number, alpha = 1, sway = 0): void {
  const size = T.cell - 6;
  const sz = size * s;
  const cx = x + T.cell / 2;
  const cy = y + T.cell / 2;
  c.globalAlpha = alpha;
  if (e === WEED) {
    const art = weed(sz * T.dpr);
    if (art) {
      c.fillStyle = "rgba(40,50,30,0.3)";
      roundRect(c, cx - sz / 2, cy - sz / 2, sz, sz, sz * 0.2);
      c.fill();
      c.drawImage(art, cx - sz / 2, cy - sz / 2, sz, sz);
    } else drawWeed(c, cx, cy, sz);
    c.globalAlpha = 1;
    return;
  }
  const fill = PAL[(e - 1) % PAL.length]!;
  const art = flower(e, sz * 1.05 * T.dpr);
  if (art) {
    paintedTile(c, art, e, fill, cx, cy, sz, sway);
    c.globalAlpha = 1;
    return;
  }
  c.fillStyle = "rgba(60,40,30,0.18)";
  roundRect(c, cx - sz / 2, cy - sz / 2 + 3, sz, sz, sz * 0.24);
  c.fill();
  c.fillStyle = fill;
  roundRect(c, cx - sz / 2, cy - sz / 2, sz, sz, sz * 0.24);
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.28)";
  roundRect(c, cx - sz / 2 + 3, cy - sz / 2 + 3, sz - 6, sz * 0.36, sz * 0.18);
  c.fill();
  if (e >= 7) {
    // Big blooms grow petals in the corner, one more for each doubling.
    const petals = Math.min(8, e - 5);
    c.fillStyle = "rgba(255,255,255,0.75)";
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2;
      c.beginPath();
      c.arc(cx - sz * 0.3 + Math.cos(a) * sz * 0.07, cy - sz * 0.3 + Math.sin(a) * sz * 0.07, sz * 0.045, 0, Math.PI * 2);
      c.fill();
    }
  }
  const t = label(e);
  c.fillStyle = ink(fill);
  c.font = `800 ${Math.round(sz * (t.length > 3 ? 0.3 : t.length > 2 ? 0.36 : 0.44))}px Nunito, system-ui, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(t, cx, cy + 1);
  c.globalAlpha = 1;
}

/** A bramble: dark, thorny and clearly not a seed. */
function drawWeed(c: CanvasRenderingContext2D, cx: number, cy: number, sz: number): void {
  c.fillStyle = "rgba(40,50,30,0.25)";
  roundRect(c, cx - sz / 2, cy - sz / 2 + 3, sz, sz, sz * 0.18);
  c.fill();
  c.fillStyle = "#3f5f32";
  roundRect(c, cx - sz / 2, cy - sz / 2, sz, sz, sz * 0.18);
  c.fill();
  c.strokeStyle = "#a7c98a";
  c.lineWidth = Math.max(1.5, sz * 0.06);
  c.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * sz * 0.24;
    c.beginPath();
    c.moveTo(x, cy + sz * 0.32);
    c.quadraticCurveTo(x + sz * 0.12 * (i % 2 ? 1 : -1), cy, x, cy - sz * 0.3);
    c.stroke();
    c.beginPath();
    c.moveTo(x, cy - sz * 0.02);
    c.lineTo(x + sz * 0.1, cy - sz * 0.1);
    c.stroke();
  }
}
