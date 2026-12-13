/**
 * A flat canvas over the island for numbers that rise off roofs: coins from a
 * tap, a merge's payout, and the big banner when a new building is found.
 */
import type { View } from "./view3d";

interface Pop {
  plot: number;
  text: string;
  color: string;
  t: number;
  delay: number;
  size: number;
  lift: number;
}

const calm = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : ({ matches: false } as MediaQueryList);
const LIFE = 1.0;

export class Pops {
  readonly canvas: HTMLCanvasElement;
  private c: CanvasRenderingContext2D | null;
  private w = 1;
  private h = 1;
  private pops: Pop[] = [];

  constructor(stage: HTMLElement, before: Element) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "gx-canvas mi-ov";
    this.canvas.setAttribute("aria-hidden", "true");
    stage.insertBefore(this.canvas, before);
    this.c = this.canvas.getContext("2d");
  }

  resize(w: number, h: number, dpr: number): void {
    if (w === this.w && h === this.h && Math.round(w * dpr) === this.canvas.width && Math.round(h * dpr) === this.canvas.height) return;
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.c?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** A number that rises off plot `plot`; -1 puts it in the middle of the island. */
  /** `lift` raises the number by that many pixels, to sit one line above a merge's building name. */
  pop(plot: number, text: string, color = "#ffe27a", size = 16, delay = 0, lift = 0): void {
    // Many taps on one roof would pile up: keep only the last few per plot.
    const same = this.pops.filter((p) => p.plot === plot);
    if (same.length > 4) this.pops.splice(this.pops.indexOf(same[0]!), 1);
    this.pops.push({ plot, text, color, t: 0, delay, size, lift });
  }

  clear(): void {
    this.pops = [];
    this.c?.clearRect(0, 0, this.w, this.h);
  }

  private drawn = false;

  get busy(): boolean {
    return this.pops.length > 0;
  }

  /** Draws one frame; returns true while numbers are still rising. */
  draw(dt: number, view: View): boolean {
    const c = this.c;
    if (!c) return false;
    // Clear only when the last frame drew something: an empty layer costs nothing.
    if (this.drawn) c.clearRect(0, 0, this.w, this.h);
    this.drawn = this.pops.length > 0;
    if (!this.pops.length) return false;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineJoin = "round";
    const speed = calm.matches ? 2 : 1;
    for (const p of this.pops) {
      if (p.delay > 0) {
        p.delay -= dt;
        continue;
      }
      p.t += dt * speed;
      const k = Math.min(1, p.t / LIFE);
      const at = p.plot >= 0 ? view.project(p.plot) : { x: this.w / 2, y: this.h * 0.36 };
      // A quick pop in size, then a slow rise and fade.
      const grow = k < 0.12 ? 0.6 + (k / 0.12) * 0.55 : k < 0.24 ? 1.15 - ((k - 0.12) / 0.12) * 0.15 : 1;
      c.font = `900 ${Math.round(p.size * (calm.matches ? 1 : grow))}px Nunito, system-ui, sans-serif`;
      c.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
      const y = at.y - p.lift - (calm.matches ? 8 : 6 + k * 34);
      c.lineWidth = Math.max(3, p.size / 4);
      c.strokeStyle = "rgb(30 20 8 / 0.8)";
      c.strokeText(p.text, at.x, y);
      c.fillStyle = p.color;
      c.fillText(p.text, at.x, y);
      c.globalAlpha = 1;
    }
    this.pops = this.pops.filter((p) => p.t < LIFE);
    return this.pops.length > 0;
  }
}
