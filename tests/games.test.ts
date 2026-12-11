import { describe, expect, it } from "vitest";
import { Rand } from "../src/games/core/rng";
import { findEntry, type Board } from "../src/games/core/scores";
import { COLS, ROWS, WEED, drop, emptyBoard, makeTile, sprout, step, weeds } from "../src/games/bloom-drop/logic";
import { N } from "../src/games/petal-grid/logic";
import { GARDENS, GOLD, garden, goldLeft, starsFor } from "../src/games/petal-grid/trail";
import { hardenWall, heatHearts } from "../src/games/brickwild/heat";
import { makeStage } from "../src/games/brickwild/levels";
import { newRun } from "../src/games/deepwell/logic";
import { newWorld, step as simStep } from "../src/games/lantern-night/sim";
import { DEEP_START, makePlanet, zoneAt, type Planet } from "../src/games/orbit-leap/world";

/**
 * The game rules are plain functions, so the promises the games make
 * (seeded layouts are the same for everyone, weeds clear, gardens can be
 * finished) are checked here without a browser.
 */

describe("Bloom Drop weeds", () => {
  it("sprouts under the shortest bed and stops when the board is full", () => {
    const b = emptyBoard();
    for (let c = 0; c < COLS; c++) for (let r = 0; r < (c === 2 ? 0 : 3); r++) b[c]!.push(makeTile(1));
    expect(sprout(b, new Rand(1))).toBe(2);
    expect(b[2]![0]!.e).toBe(WEED);
    for (const col of b) while (col.length < ROWS) col.push(makeTile(1));
    expect(sprout(b, new Rand(1))).toBe(-1);
  });

  it("clears a weed next to a merge and never merges weeds with each other", () => {
    const b = emptyBoard();
    b[0]!.push(makeTile(WEED), makeTile(WEED));
    const a = makeTile(3);
    const z = makeTile(3);
    b[1]!.push(a);
    b[2]!.push(z);
    expect(step(b, [b[0]![1]!], 1)).toBeNull();
    const res = step(b, [z], 1);
    expect(res?.merges[0]?.weeds.length).toBe(1);
    expect(weeds(b)).toBe(1);
    expect(z.e).toBe(4);
  });

  it("clears a weed beside the top tile when a seed merges into a full bed", () => {
    const b = emptyBoard();
    for (let r = 0; r < ROWS; r++) b[1]!.push(makeTile(r === ROWS - 1 ? 2 : 9 + r));
    for (let r = 0; r < ROWS; r++) b[2]!.push(makeTile(r === ROWS - 1 ? WEED : 20 + r));
    const res = drop(b, 1, makeTile(2));
    expect(res.topMerge).toBe(true);
    expect(res.live.e).toBe(3);
    expect(res.weeds.length).toBe(1);
    expect(b[2]!.length).toBe(ROWS - 1);
    expect(weeds(b)).toBe(0);
  });
});

describe("Petal Grid trail", () => {
  it("builds the same garden for the same number", () => {
    expect(garden(17)).toEqual(garden(17));
  });

  it("never starts with a full line and always hides golden petals", () => {
    for (let n = 1; n <= GARDENS; n++) {
      const g = garden(n);
      expect(goldLeft(g.grid)).toBe(g.gold);
      expect(g.gold).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < N; i++) {
        const row = g.grid.slice(i * N, i * N + N);
        const col = Array.from({ length: N }, (_, j) => g.grid[j * N + i]);
        expect(row.every((v) => v)).toBe(false);
        expect(col.every((v) => v)).toBe(false);
        expect(row.filter((v) => v === GOLD).length).toBeLessThanOrEqual(2);
      }
    }
  });

  it("gives three stars at par and one star well over it", () => {
    expect(starsFor(8, 8)).toBe(3);
    expect(starsFor(12, 8)).toBe(2);
    expect(starsFor(13, 8)).toBe(1);
  });
});

describe("Brickwild heat", () => {
  it("leaves the wall alone below heat 3 and toughens it at heat 7", () => {
    const base = makeStage(new Rand(9), 4);
    const cool = base.map((b) => ({ ...b }));
    hardenWall(cool, new Rand(1), 2);
    expect(cool).toEqual(base);
    const hot = base.map((b) => ({ ...b }));
    hardenWall(hot, new Rand(1), 7);
    hot.forEach((b, i) => {
      if (base[i]!.kind !== "gold") expect(b.hp).toBeGreaterThan(base[i]!.hp);
    });
    expect(heatHearts(5)).toBe(2);
  });
});

describe("Deepwell floors", () => {
  it("lays out the same first floor for the same seed", () => {
    const a = newRun(1234, "knight", 0);
    const b = newRun(1234, "knight", 0);
    expect(a.tiles).toEqual(b.tiles);
    expect(a.mons.map((m) => [m.x, m.y])).toEqual(b.mons.map((m) => [m.x, m.y]));
  });
});

describe("Lantern Night simulation", () => {
  it("runs a minute of idle play without breaking", () => {
    const w = newWorld("dusk", "wren", 0, 42);
    for (let i = 0; i < 60 * 30; i++) simStep(w, 1 / 30, 0, 0);
    expect(w.t).toBeGreaterThan(59);
    expect(Number.isFinite(w.hp)).toBe(true);
  });

  it("brings every Paper Kite boomerang back to the player, even while running", () => {
    const w = newWorld("dusk", "wren", 0, 7);
    w.weapons = { kite: 3 };
    let caught = 0;
    let lost = 0;
    let last = new Map<object, number>();
    for (let i = 0; i < 30 * 20; i++) {
      w.enemies = [];
      simStep(w, 1 / 30, i < 300 ? 1 : 0, 0);
      const now = new Map<object, number>();
      for (const s of w.shots) if (s.k === "kite") now.set(s, Math.hypot(s.x - w.x, s.y - w.y));
      for (const [s, d] of last) if (!now.has(s)) d < 40 ? caught++ : lost++;
      last = now;
    }
    expect(caught).toBeGreaterThan(3);
    expect(lost).toBe(0);
  });
});

describe("Orbit Leap planets", () => {
  it("starts Deep start in the Ember reach with a still first planet", () => {
    const rng = new Rand(5);
    let prev: Planet | null = null;
    const list: Planet[] = [];
    for (let i = 0; i < 40; i++) {
      prev = makePlanet(rng, i, prev, DEEP_START);
      list.push(prev);
    }
    expect(zoneAt(list[0]!.k)).toBe(3);
    expect(list[0]!.amp).toBe(0);
    expect(list.every((p) => p.laps >= 1)).toBe(true);
    expect(zoneAt(200)).toBe(6);
  });
});

describe("leaderboard names", () => {
  it("finds a run by its id after a later score moves it down", () => {
    const board: Board = {
      plays: 3,
      top: [
        { name: "You", score: 900, date: "", id: "later" },
        { name: "You", score: 500, date: "", id: "mine" },
        { name: "You", score: 100, date: "" },
      ],
    };
    expect(findEntry(board, "mine", 0)).toBe(1);
    expect(findEntry(board, undefined, 2)).toBe(2);
    expect(findEntry(board, "gone", 0)).toBe(-1);
  });
});
