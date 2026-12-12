/**
 * A flat canvas over the planet for numbers: what each lit tile would add if
 * the picked card went there, meteor countdowns, and the Life that rises off
 * tiles at the end of a season.
 */
import type { World } from "./state";
import type { View } from "./view3d";

interface Pop {
  cell: number;
  text: string;
  color: string;
  t: number;
  delay: number;
}

const calm = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : ({ matches: false } as MediaQueryList);

export class Overlay {
  readonly canvas: HTMLCanvasElement;
  private c: CanvasRenderingContext2D | null;
  private w = 1;
  private h = 1;
  private pops: Pop[] = [];

  constructor(stage: HTMLElement, before: Element) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "gx-canvas ws-ov";
    this.canvas.setAttribute("aria-hidden", "true");
    stage.insertBefore(this.canvas, before);
    this.c = this.canvas.getContext("2d");
  }

  resize(w: number, h: number, dpr: number): void {
    // Setting the canvas size clears it and reallocates; skip it when nothing changed.
    if (w === this.w && h === this.h && Math.round(w * dpr) === this.canvas.width && Math.round(h * dpr) === this.canvas.height) return;
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.c?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** A number that rises off a tile. Pops on the same tile queue up one after another. */
  pop(cell: number, text: string, color = "#c8ff8a", delay = 0): void {
    this.pops.push({ cell, text, color, t: 0, delay });
  }

  clear(): void {
    this.pops = [];
  }

  get busy(): boolean {
    return this.pops.length > 0;
  }

  /** Draws one frame; returns true while pops are still rising. */
  draw(dt: number, view: View, w: World | null, gains: ReadonlyMap<number, number> | null, focus: number): boolean {
    const c = this.c;
    if (!c) return false;
    c.clearRect(0, 0, this.w, this.h);
    if (!w) {
      this.pops = [];
      return false;
    }
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineJoin = "round";

    if (gains) {
      c.font = "800 13px Nunito, system-ui, sans-serif";
      for (const [i, g] of gains) {
        // On the tile's own top face, and only where it faces the camera squarely: near the
        // planet's edge a raised label would sit over the neighbour a tap actually hits.
        const p = view.project(i, 0, 0.4);
        if (!p.front) continue;
        const text = g > 0 ? `+${g}` : String(g);
        const big = i === focus;
        if (big) c.font = "900 16px Nunito, system-ui, sans-serif";
        c.lineWidth = 4;
        c.strokeStyle = "rgb(8 16 24 / 0.85)";
        c.strokeText(text, p.x, p.y);
        c.fillStyle = g > 0 ? (big ? "#ffffff" : "#d8ffb0") : g < 0 ? "#ffb0a0" : "#c8d4e0";
        c.fillText(text, p.x, p.y);
        if (big) c.font = "800 13px Nunito, system-ui, sans-serif";
      }
    }

    // Meteor countdowns sit above the ring.
    c.font = "900 15px Nunito, system-ui, sans-serif";
    for (const m of w.meteors) {
      const p = view.project(m.cell, 0.16);
      if (!p.front) continue;
      c.beginPath();
      c.arc(p.x, p.y - 14, 10, 0, Math.PI * 2);
      c.fillStyle = m.in <= 1 ? "#ff5a4a" : "#ff9a3a";
      c.fill();
      c.fillStyle = "#fff";
      c.fillText(String(m.in), p.x, p.y - 13);
    }

    const speed = calm.matches ? 2 : 1;
    c.font = "900 15px Nunito, system-ui, sans-serif";
    for (const pp of this.pops) {
      if (pp.delay > 0) {
        pp.delay -= dt;
        continue;
      }
      pp.t += dt * speed;
      const k = Math.min(1, pp.t / 1.1);
      const at = pp.cell >= 0 ? view.project(pp.cell, 0.08) : { x: this.w / 2, y: this.h * 0.42, front: true };
      if (!at.front) continue;
      c.globalAlpha = k < 0.75 ? 1 : (1 - k) / 0.25;
      const y = at.y - (calm.matches ? 10 : 8 + k * 26);
      c.lineWidth = 4;
      c.strokeStyle = "rgb(8 16 24 / 0.8)";
      c.strokeText(pp.text, at.x, y);
      c.fillStyle = pp.color;
      c.fillText(pp.text, at.x, y);
      c.globalAlpha = 1;
    }
    this.pops = this.pops.filter((p) => p.t < 1.1);
    return this.pops.length > 0;
  }
}
