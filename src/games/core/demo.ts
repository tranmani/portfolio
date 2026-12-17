/**
 * Each game has one loop. A demo uses the normal game rules, including while its picture is
 * paused. Only effects inside demo frames are muted, so a player can still save menu choices.
 */
let on = false;
let inFrame = 0;
let paused = false;
let covered = false;
let visible = true;
let wake: (() => void) | undefined;

export function setDemo(active: boolean): void {
  on = active;
  if (!active) {
    bounds = null;
    covered = false;
  }
}

export function demo(): boolean {
  return on;
}

export function onDemoWake(fn: () => void): void {
  wake = fn;
}

/** Keep a still frame available on resize, including when reduced motion was on at page load. */
export function pauseDemo(value: boolean): void {
  paused = value;
  if (on && !paused && visible) wake?.();
}

export function stilled(): boolean {
  return on && (paused || covered);
}

/** An offscreen stage does not even need a still frame. A real run always owns its clock. */
export function showDemo(value: boolean): void {
  visible = value;
  if (on && visible) wake?.();
}

export function offscreen(): boolean {
  return on && !visible;
}

interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

let bounds: Bounds | null = null;

/** A submenu or a collapsed gap still needs a fresh, stationary backdrop after a resize. */
export function frameDemo(gap: Bounds | null, stage: Bounds | null = null): void {
  if (!on) return;
  covered = !gap || gap.w <= 0 || gap.h <= 0;
  bounds = covered ? stage : gap;
  wake?.();
}

export function demoBounds(): Bounds | null {
  return on ? bounds : null;
}

/** Fit the game's playfield, keeping the painted backdrop full bleed and its proportions intact. */
export function fitDemo(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const box = demoBounds();
  if (!box) return;
  const k = Math.min(box.w / w, box.h / h);
  c.translate(box.x + box.w / 2, box.y + box.h / 2);
  c.scale(k, k);
  c.translate(-x - w / 2, -y - h / 2);
}

/** Nested calls and exceptions must restore the previous frame guard. */
export function frame<T>(fn: () => T): T {
  inFrame++;
  try {
    return fn();
  } finally {
    inFrame--;
  }
}

export function muted(): boolean {
  return on && inFrame > 0;
}
