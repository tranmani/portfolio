/**
 * Keyboard movement over the island: arrows pick the open plot that lies in
 * that direction on screen, so the cursor moves the way the player sees it,
 * whatever angle the camera has.
 */

/** Keys that move the cursor, as a screen direction. S is left out: it sails. */
export const KEY_DIRS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyW: [0, -1],
};

/** Screen position of a plot, from the view. */
type Floor = (p: number) => { x: number; y: number };

/** The open plot nearest `from` in screen direction (dx, dy), or -1 when none lies that way. */
export function nearestPlot(open: number[], from: number, dx: number, dy: number, floor: Floor): number {
  const a = floor(from);
  let best = -1;
  let bestScore = Infinity;
  for (const p of open) {
    if (p === from) continue;
    const b = floor(p);
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const along = vx * dx + vy * dy;
    if (along <= 4) continue;
    // Straight ahead beats off to the side.
    const score = along + Math.abs(vx * dy - vy * dx) * 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}
