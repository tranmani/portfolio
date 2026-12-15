import { glow, rgb } from "./art";
import { SKILLS } from "./skill-data";
import type { Enemy, World } from "./world";

/** The Lantern skills on the canvas: roots under shadows, the leap trail, buff halos and the Bell Ward dome. */

const ROOT = rgb("#7ee08a");
const SUN = rgb("#ffc857");
const CALL = rgb("#ffe680");
const VAULT = rgb(SKILLS.vault.color);

function glowAt(c: CanvasRenderingContext2D, color: string, x: number, y: number, r: number): void {
  c.drawImage(glow(color), x - r, y - r, r * 2, r * 2);
}

/** A rooted shadow: a green glow and loops of vine round its feet. Drawn under its body. */
export function rootMark(c: CanvasRenderingContext2D, w: World, e: Enemy): void {
  if (!e.root) return;
  const fade = Math.min(1, e.root / 0.4);
  const r = e.r * 1.35;
  const fy = e.y + e.r * 0.7;
  c.globalAlpha = 0.55 * fade;
  glowAt(c, ROOT, e.x, fy, r * 1.4);
  c.globalAlpha = 0.95 * fade;
  c.strokeStyle = "#3d8a37";
  c.lineWidth = 2.5;
  for (let i = 0; i < 3; i++) {
    const a0 = i * 2.1 + e.id;
    c.beginPath();
    c.ellipse(e.x, fy, r * (0.8 + i * 0.12), r * 0.38, 0, a0, a0 + 2.4);
    c.stroke();
  }
  c.globalAlpha = 1;
}

/** Under the keeper: the Vault's afterimages, and the warm halo of Sunburst or Firefly Call. */
export function skillUnder(c: CanvasRenderingContext2D, w: World): void {
  const s = w.sk;
  if (!s) return;
  if (s.dash > 0) {
    for (let i = 1; i <= 4; i++) {
      c.globalAlpha = 0.5 - i * 0.1;
      glowAt(c, VAULT, w.x - s.dx * i * 16, w.y - 6 - s.dy * i * 16, 16 - i * 2);
    }
    c.globalAlpha = 1;
  }
  if (s.buff > 0) {
    const fade = Math.min(1, s.buff / 0.6);
    const pulse = 0.8 + 0.2 * Math.sin(w.t * 8);
    if (w.keeper === "wren") {
      c.globalAlpha = 0.5 * fade * pulse;
      glowAt(c, SUN, w.x, w.y - 6, 46);
    } else if (w.keeper === "sable") {
      c.globalAlpha = 0.35 * fade * pulse;
      glowAt(c, CALL, w.x, w.y - 6, 30);
      // Motes circling the keeper while the speed lasts.
      c.globalAlpha = 0.9 * fade;
      for (let i = 0; i < 5; i++) {
        const a = w.t * 4 + (i / 5) * Math.PI * 2;
        glowAt(c, CALL, w.x + Math.cos(a) * 20, w.y - 6 + Math.sin(a) * 12, 5);
      }
    }
    c.globalAlpha = 1;
  }
}

/** Over the keeper: the Bell Ward's dome, which flickers in its last half second. */
export function skillOver(c: CanvasRenderingContext2D, w: World): void {
  const s = w.sk;
  if (!s || w.keeper !== "bram" || s.safe <= 0) return;
  const ending = s.safe < 0.6 && Math.floor(w.t * 14) % 2 === 0;
  const r = 27 + Math.sin(w.t * 6) * 1.2;
  c.globalAlpha = ending ? 0.35 : 0.8;
  c.fillStyle = "rgba(255,214,140,0.16)";
  c.strokeStyle = "#ffe6a8";
  c.lineWidth = 2.5;
  c.beginPath();
  c.arc(w.x, w.y - 6, r, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  // A highlight on the dome's top left.
  c.globalAlpha *= 0.7;
  c.lineWidth = 3;
  c.strokeStyle = "#fff6dc";
  c.beginPath();
  c.arc(w.x, w.y - 6, r - 5, Math.PI * 1.1, Math.PI * 1.45);
  c.stroke();
  c.globalAlpha = 1;
}
