import { art, gearIcon, glow, rgb } from "./art";
import { crestReady } from "./companions";
import { palById, palOf } from "./pals";
import type { World } from "./world";

/** How tall the companion moth is drawn, in world units. */
const PAL_H = 20;

/**
 * The companion moth: a soft glow under it, its painting with the wings
 * beating (the picture narrows and widens), and for the Crest a ring while its
 * shield is ready. Until the painting loads it is a small light.
 */
export function drawPal(c: CanvasRenderingContext2D, w: World, k: number): void {
  const s = w.pal;
  const id = palOf(w.shop);
  if (!s || !id) return;
  const p = palById(id)!;
  const bob = Math.sin(w.t * 5) * 1.5;
  const x = s.x;
  const y = s.y + bob;
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = 0.55;
  c.drawImage(glow(rgb(p.color)), x - 18, y - 18, 36, 36);
  c.globalAlpha = 1;
  c.globalCompositeOperation = "source-over";
  const im = art(gearIcon(`p-${id}`), PAL_H * k, s.f < 0);
  if (im) {
    // Wings beat by squeezing the picture across, never below 55% so the moth stays readable.
    const beat = 0.55 + 0.45 * Math.abs(Math.sin(w.t * 13));
    const dh = PAL_H;
    const dw = (im.width / im.height) * PAL_H * beat;
    c.drawImage(im, x - dw / 2, y - dh / 2, dw, dh);
  } else {
    c.fillStyle = p.color;
    c.beginPath();
    c.arc(x, y, 3.5, 0, Math.PI * 2);
    c.fill();
  }
  if (crestReady(w)) {
    c.globalAlpha = 0.5 + 0.25 * Math.sin(w.t * 4);
    c.strokeStyle = p.color;
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(x, y, PAL_H * 0.75, 0, Math.PI * 2);
    c.stroke();
    c.globalAlpha = 1;
  }
}
