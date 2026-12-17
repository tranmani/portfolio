/**
 * The title screen demo for Deepwell: a calm hero walks to the nearest monster and fights it,
 * then takes the stairs. It only picks a move; main.ts plays it through the real rules.
 */
import { DIRS, GW, STAIRS, WALL, bfs, hidden, idx, monAt, tileAt, type Run } from "./state";
import type { Action } from "./logic";

export function botMove(r: Run): Action {
  const { x, y } = r.p;
  // A monster next to the hero: hit it.
  for (const [dx, dy] of DIRS) {
    const m = monAt(r, x + dx, y + dy);
    if (m && !hidden(m) && r.tiles[idx(m.x, m.y)] !== WALL) return { t: "move", dx, dy };
  }
  const from = bfs(r.tiles, x, y);
  let goal = -1;
  let far = Infinity;
  for (const m of r.mons) {
    if (m.hp <= 0 || hidden(m)) continue;
    const d = from[idx(m.x, m.y)]!; // Wall tiles and unreachable enemies have distance -1.
    if (d >= 0 && d < far) {
      far = d;
      goal = idx(m.x, m.y);
    }
  }
  if (goal < 0) goal = r.tiles.indexOf(STAIRS);
  const dirs = [...DIRS].sort(() => Math.random() - 0.5);
  // Ghosts can be inside walls. Waiting still advances their turn, so they can come out.
  if (goal < 0) return { t: "wait" };
  const to = bfs(r.tiles, goal % GW, Math.floor(goal / GW));
  let best = to[idx(x, y)] ?? 999;
  let pick: [number, number] | null = null;
  for (const [dx, dy] of dirs) {
    if (!free(r, x + dx, y + dy)) continue;
    const d = to[idx(x + dx, y + dy)]!;
    if (d >= 0 && d < best) {
      best = d;
      pick = [dx, dy];
    }
  }
  const step = pick ?? dirs.find(([dx, dy]) => free(r, x + dx, y + dy));
  return step ? { t: "move", dx: step[0], dy: step[1] } : { t: "wait" };
}

function free(r: Run, x: number, y: number): boolean {
  // A sleeping mimic looks like a chest. Stepping on it legally reveals it.
  const m = monAt(r, x, y);
  return tileAt(r, x, y) !== WALL && (!m || hidden(m));
}
