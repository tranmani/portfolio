/**
 * The title screen demo for Petal Grid: a calm player picks up a shape from the tray, glides it
 * over the board and sets it down where it clears the most lines or packs tightest.
 */
import { N, deal, emptyGrid, fits, place, size, type Grid, type Piece } from "./logic";
import type { Rand } from "../core/rng";

/** Deal a few hands before the lobby opens so even a still frame shows a game in progress. */
export function sampleGarden(rng: Rand): Grid {
  const grid = emptyGrid();
  for (let i = 0; i < 3; i++) {
    const tray = deal(rng, grid);
    while (tray.length) {
      const m = pickMove(grid, tray);
      if (!m) break;
      place(grid, tray.splice(m.i, 1)[0]!, m.x, m.y);
    }
  }
  return grid;
}

export interface BotHost {
  grid(): Grid;
  tray(): (Piece | null)[];
  /** Screen centre of a tray slot. */
  slot(i: number): [number, number];
  /** Screen corner of a board cell, and the cell size. */
  spot(x: number, y: number): [number, number];
  cell(): number;
  /** Shows the shape held at a screen point, as a finger drag would. */
  hold(i: number, x: number, y: number): void;
  place(i: number, x: number, y: number): void;
  /** No shape fits any more: a new demo game. */
  restart(): void;
}

interface Move {
  i: number;
  x: number;
  y: number;
}

/** The best place for any tray shape: lines it completes first, then neighbours it touches. */
export function pickMove(g: Grid, tray: (Piece | null)[]): Move | null {
  let best: Move | null = null;
  let top = -Infinity;
  tray.forEach((p, i) => {
    if (!p) return;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        if (!fits(g, p.cells, x, y)) continue;
        const v = rate(g, p, x, y) + Math.random() * 1.5;
        if (v > top) {
          top = v;
          best = { i, x, y };
        }
      }
  });
  return best;
}

function rate(g: Grid, p: Piece, cx: number, cy: number): number {
  const t = g.slice();
  for (const [x, y] of p.cells) t[(cy + y) * N + cx + x] = 1;
  let lines = 0;
  for (let i = 0; i < N; i++) {
    let r = true;
    let c = true;
    for (let j = 0; j < N; j++) {
      if (!t[i * N + j]) r = false;
      if (!t[j * N + i]) c = false;
    }
    lines += +r + +c;
  }
  let touch = 0;
  for (const [x, y] of p.cells) {
    const gx = cx + x;
    const gy = cy + y;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = gx + dx;
      const ny = gy + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N || t[ny * N + nx]) touch++;
    }
  }
  return lines * 40 + touch;
}

export class PetalBot {
  private wait = 1;
  private move: (Move & { fx: number; fy: number; t: number }) | null = null;

  constructor(private host: BotHost) {}

  reset(): void {
    this.wait = 1;
    this.move = null;
  }

  step(dt: number): void {
    const h = this.host;
    const m = this.move;
    if (m) {
      const p = h.tray()[m.i];
      if (!p) return this.reset();
      m.t = Math.min(1, m.t + dt / 0.9);
      const e = m.t * m.t * (3 - 2 * m.t);
      const [w, hh] = size(p.cells);
      const [bx, by] = h.spot(m.x, m.y);
      const tx = bx + (w * h.cell()) / 2;
      const ty = by + (hh * h.cell()) / 2;
      h.hold(m.i, m.fx + (tx - m.fx) * e, m.fy + (ty - m.fy) * e);
      if (m.t < 1) return;
      this.move = null;
      this.wait = 0.8;
      h.place(m.i, m.x, m.y);
      return;
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    const next = pickMove(h.grid(), h.tray());
    if (!next) return h.restart();
    const [fx, fy] = h.slot(next.i);
    this.move = { ...next, fx, fy, t: 0 };
    h.hold(next.i, fx, fy);
  }
}
