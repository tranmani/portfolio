import { afterEach, describe, expect, it, vi } from "vitest";
import { demoBounds, frame, frameDemo, muted, pauseDemo, setDemo, showDemo, stilled } from "../src/games/core/demo";
import { Loop } from "../src/games/core/loop";
import { Rand } from "../src/games/core/rng";
import { buzz, remove, save } from "../src/games/core/store";
import { botMove } from "../src/games/deepwell/demo-bot";
import { makeMon } from "../src/games/deepwell/floors";
import { act, newRun } from "../src/games/deepwell/logic";
import { FLOOR, STAIRS, WALL, idx } from "../src/games/deepwell/state";
import { demoStep, demoWorld } from "../src/games/lantern-night/demo-night";
import { sampleIsle, showcase } from "../src/games/merge-isle/demo-isle";
import { findPair, fx, newGame } from "../src/games/merge-isle/rules";
import { pickMove, sampleGarden } from "../src/games/petal-grid/demo-bot";
import { deal, fits, fitsAnywhere, place } from "../src/games/petal-grid/logic";

afterEach(() => {
  setDemo(false);
  pauseDemo(false);
  showDemo(true);
  fx.length = 0;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Play behind a modal", () => {
  it("stops a multi-step frame on the choice, repaints on resize and resumes without catch-up", () => {
    let tick: FrameRequestCallback;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { tick = cb; return 1; });
    const now = vi.spyOn(performance, "now").mockReturnValue(0);
    const paint = vi.fn(() => true);
    const step = vi.fn(() => { loop.hold(true); });
    const loop = new Loop(step, paint);
    loop.wake();
    tick!(100);
    expect(step).toHaveBeenCalledOnce();
    expect(loop.running).toBe(false);
    loop.wake();
    tick!(5000);
    expect(step).toHaveBeenCalledOnce();
    expect(paint).toHaveBeenCalledTimes(2);
    expect(loop.running).toBe(false);
    now.mockReturnValue(6000);
    loop.hold(false);
    tick!(6020);
    expect(step).toHaveBeenCalledTimes(2);
  });
});

describe("Title screen isolation", () => {
  it("mutes nested demo frames while letting the player change menu settings and save real runs", () => {
    const storage = { setItem: vi.fn(), removeItem: vi.fn(), getItem: () => null };
    const vibrate = vi.fn();
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("navigator", { vibrate });
    setDemo(true);
    frame(() => {
      expect(() => frame(() => { throw new Error("cancel"); })).toThrow("cancel");
      expect(muted()).toBe(true);
      save("save", { score: 500 });
      remove("save");
      buzz(20);
    });
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.removeItem).not.toHaveBeenCalled();
    expect(vibrate).not.toHaveBeenCalled();
    save("demo-paused", true);
    setDemo(false);
    frame(() => {
      save("save", { score: 1 });
      buzz(20);
    });
    expect(storage.setItem.mock.calls).toEqual([["tm-games:v1:demo-paused", "true"], ["tm-games:v1:save", '{"score":1}']]);
    expect(vibrate).toHaveBeenCalledExactlyOnceWith(20);
  });

  it("forgets a collapsed gap and repaints a still scene behind a resized submenu", () => {
    let tick: FrameRequestCallback;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { tick = cb; return 1; });
    vi.spyOn(performance, "now").mockReturnValue(0);
    const step = vi.fn();
    const paint = vi.fn(() => true);
    const loop = new Loop(step, paint);
    const gap = { x: 10, y: 80, w: 300, h: 220 };
    const stage = { x: 0, y: 0, w: 800, h: 332 };
    setDemo(true);
    frameDemo(gap);
    frameDemo({ ...gap, h: 0 });
    expect(demoBounds()).toBeNull();
    expect(stilled()).toBe(true);
    frameDemo(null, stage);
    tick!(40);
    expect(demoBounds()).toEqual(stage);
    expect(paint).toHaveBeenCalledOnce();
    expect(step).not.toHaveBeenCalled();
    expect(loop.running).toBe(false);
    frameDemo(gap);
    tick!(20);
    expect(step).toHaveBeenCalledOnce();
    expect(loop.running).toBe(true);
  });

  it("sleeps offscreen, redraws a paused scene on resize, and hands the clock back to the real run", () => {
    let tick: FrameRequestCallback;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { tick = cb; return 1; });
    vi.spyOn(performance, "now").mockReturnValue(0);
    const step = vi.fn();
    const paint = vi.fn(() => true);
    const loop = new Loop(step, paint);
    setDemo(true);
    loop.wake();
    showDemo(false);
    tick!(40);
    expect(loop.running).toBe(false);
    expect(paint).not.toHaveBeenCalled();
    pauseDemo(true);
    showDemo(true);
    tick!(40);
    expect(loop.running).toBe(false);
    frameDemo({ x: 12, y: 80, w: 300, h: 320 });
    tick!(60);
    expect(paint).toHaveBeenCalledTimes(2);
    expect(step).not.toHaveBeenCalled();
    pauseDemo(false);
    tick!(20);
    expect(step).toHaveBeenCalledOnce();
    pauseDemo(true);
    showDemo(false);
    setDemo(false);
    expect(demoBounds()).toBeNull();
    tick!(40);
    expect(step).toHaveBeenCalledTimes(2);
    expect(loop.running).toBe(true);
  });
});

describe("Title screen games", () => {
  it("advances Deepwell's turn even when the only adjacent ghost is inside a wall", () => {
    const r = newRun(114, "knight", 0);
    r.depth = 11;
    r.tiles.fill(WALL);
    r.p.x = 3;
    r.p.y = 4;
    r.tiles[idx(3, 4)] = FLOOR;
    r.mons = [makeMon(r, "ghost", 3, 3)];
    expect(botMove(r)).toEqual({ t: "wait" });
    r.tiles[idx(4, 4)] = STAIRS;
    expect(botMove(r)).toEqual({ t: "move", dx: 1, dy: 0 });
    expect(act(r, botMove(r), [])).toBe(true);
  });

  it("merges a matching pair on the sample island without advancing the player's island", () => {
    const player = newGame("run", 7);
    const original = structuredClone(player);
    const sample = sampleIsle();
    const [a, b] = findPair(sample.isle)!;
    const level = sample.isle.plots[b]!;
    expect(showcase(sample, 1)).toBe(false);
    expect(showcase(sample, 0.7)).toBe(true);
    expect(sample.isle.plots[a]).toBe(0);
    expect(sample.isle.plots[b]).toBe(level + 1);
    expect(fx).toEqual([{ k: "merge", at: b, from: a, lv: level + 1 }]);
    expect(player).toEqual(original);
  });

  it("plays legal Petal Grid placements with the normal deal and line clearing rules", () => {
    const rng = new Rand(352);
    vi.spyOn(Math, "random").mockImplementation(() => rng.next());
    const board = sampleGarden(rng);
    expect(board.some(Boolean)).toBe(true);
    const tray = deal(rng, board);
    while (tray.length) {
      const move = pickMove(board, tray);
      if (!move) {
        expect(tray.some((piece) => fitsAnywhere(board, piece.cells))).toBe(false);
        break;
      }
      const piece = tray.splice(move.i, 1)[0]!;
      expect(fits(board, piece.cells, move.x, move.y)).toBe(true);
      place(board, piece, move.x, move.y);
    }
  });

  it("previews the selected Night and discards combat and reward events", () => {
    const world = demoWorld("wren", 2, () => {});
    expect(world.night).toBe(2);
    expect(world.t).toBeGreaterThan(0);
    for (let i = 0; i < 180; i++) demoStep(world, 1 / 60);
    expect(world.ev).toEqual([]);
    expect(world.pending).toBe(0);
  });
});
