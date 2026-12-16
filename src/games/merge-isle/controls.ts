/**
 * Merge Isle's pointer and keyboard controls: tap to pick up and put down,
 * drag to move or merge, arrow keys to walk a cursor over the plots, and the
 * letter keys for the HUD buttons. main.ts owns the game state and hands this
 * file a host with the picked plot, the cursor and the actions.
 */
import { forControl, pointer } from "../core/input";
import { buildingName } from "./content";
import { isOpen, lavaPlots, plotNote } from "./rules";
import { KEY_DIRS, nearestPlot } from "./nav";
import type { Game } from "./state";
import type { View } from "./view3d";

export interface ControlHost {
  canvas: HTMLCanvasElement;
  view: View | null;
  game(): Game | null;
  /** True while the island takes taps, drags and keys: live, unpaused, no panel open. */
  playing(): boolean;
  /** The picked plot (-1 for none) and the keyboard cursor. */
  sel: number;
  cursor: number;
  /** When the last run ended (performance.now()), so the Enter or Space that ended it does not start the next. */
  endedAt(): number;
  marks(): void;
  refresh(): void;
  kick(): void;
  say(text: string): void;
  matches(p: number): number[];
  usePlot(p: number, withCoins: boolean): void;
  doMove(a: number, b: number): void;
  doGull(): void;
  /** The letter keys, by KeyboardEvent.code; false for a key that does nothing right now. */
  keys(g: Game, cursor: number): Record<string, (() => void) | false>;
}

export function bindControls(c: ControlHost): void {
  // ---- Pointer: tap to pick up and put down, or drag ----
  let downPlot = -1;
  let downAt: [number, number] | null = null;
  let dragging = false;
  pointer(c.canvas, {
    down: (x, y) => {
      downAt = null;
      const view = c.view;
      if (!view || !c.game() || !c.playing()) return;
      if (view.hitsGull(x, y)) {
        c.doGull();
        return;
      }
      downAt = [x, y];
      downPlot = view.pick(x, y);
      dragging = false;
    },
    move: (x, y) => {
      const view = c.view;
      const g = c.game();
      if (!view || !g || !downAt || !c.playing()) return;
      if (!dragging) {
        if (Math.hypot(x - downAt[0], y - downAt[1]) < 9) return;
        if (downPlot < 0 || !g.isle.plots[downPlot] || !isOpen(g.isle, downPlot)) return;
        dragging = true;
        c.sel = downPlot;
        c.marks();
        c.refresh();
      }
      view.drag(x, y);
      c.kick();
    },
    up: (x, y) => {
      const was = downAt;
      downAt = null;
      const view = c.view;
      if (!view || !c.game() || !was || !c.playing()) return;
      if (dragging) {
        dragging = false;
        const to = view.drag(x, y);
        view.drag(null);
        const from = c.sel;
        c.sel = -1;
        if (to >= 0 && to !== from) c.doMove(from, to);
        c.marks();
        c.refresh();
        c.kick();
        return;
      }
      c.usePlot(view.pick(x, y), true);
    },
    cancel: () => {
      downAt = null;
      if (dragging) {
        dragging = false;
        c.view?.drag(null);
        c.sel = -1;
        c.marks();
      }
    },
  });

  // ---- Keyboard ----
  /** The open plot nearest the cursor in a screen direction, so arrows match what the player sees. */
  function step(dx: number, dy: number): void {
    const g = c.game();
    const view = c.view;
    if (!g || !view) return;
    const lava = lavaPlots(g.isle); // the cursor visits lava too, to read how it cools
    const open = g.isle.plots.flatMap((_, p) => (isOpen(g.isle, p) || lava.includes(p) ? [p] : []));
    if (!open.length) return;
    if (c.cursor < 0 || !open.includes(c.cursor)) {
      c.cursor = c.sel >= 0 ? c.sel : open[0]!;
    } else {
      const next = nearestPlot(open, c.cursor, dx, dy, (p) => view.floor(p));
      if (next >= 0) c.cursor = next;
    }
    const at = c.cursor;
    const lv = g.isle.plots[at] ?? 0;
    const cell = view.cell(at);
    const note = plotNote(g.isle, at);
    const what = lv ? `${buildingName(lv)}${c.sel >= 0 && c.matches(c.sel).includes(at) ? ", a match" : ""}` : note ? "Plot" : "Empty plot";
    c.say(`${what}, row ${cell.row}, column ${cell.col}${note ? `. ${note}` : ""}`);
    c.marks();
    c.kick();
  }

  window.addEventListener("keydown", (e) => {
    // G (gull), O (orders) and L (log) work even with a game button focused (HUD or top bar): the arrival lines tell players to press them.
    const t = e.target;
    const hudKey = (e.code === "KeyG" || e.code === "KeyO" || e.code === "KeyL") && t instanceof HTMLButtonElement && !!t.closest('.gx[data-game="merge-isle"]');
    const g = c.game();
    if (e.metaKey || e.ctrlKey || e.altKey || !g || !c.playing() || (forControl(e) && !hudKey)) return;
    const code = e.code;
    const d = KEY_DIRS[code];
    if (d) {
      e.preventDefault();
      step(d[0], d[1]);
      return;
    }
    if (code === "Enter" || code === "NumpadEnter" || code === "Space") {
      e.preventDefault();
      if (e.repeat) return;
      if (c.cursor < 0) step(0, 0);
      else c.usePlot(c.cursor, true);
      return;
    }
    if (e.repeat) return;
    const act = c.keys(g, c.cursor)[code];
    if (act) {
      e.preventDefault();
      act();
    }
  });

  for (const type of ["keydown", "keyup"] as const) {
    window.addEventListener(
      type,
      (e) => {
        if ((e.code === "Space" || e.code === "Enter") && performance.now() - c.endedAt() < 1200) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true,
    );
  }
}
