import { describe, expect, it } from "vitest";
import { Rand } from "../src/games/core/rng";
import { findEntry, type Board } from "../src/games/core/scores";
import { COLS, ROWS, WEED, drop, emptyBoard, makeTile, sprout, step, weeds } from "../src/games/bloom-drop/logic";
import { N } from "../src/games/petal-grid/logic";
import { GARDENS, GOLD, garden, goldLeft, starsFor } from "../src/games/petal-grid/trail";
import { hardenWall, heatHearts } from "../src/games/brickwild/heat";
import { gridFor, makeStage } from "../src/games/brickwild/levels";
import { newRun } from "../src/games/deepwell/logic";
import { newWorld, step as simStep } from "../src/games/lantern-night/sim";
import { COLS as RB_COLS, ROWS as RB_ROWS, MAPS, TOWERS, roadCells, blockedCells, type TowerKind } from "../src/games/rune-bastion/content";
import { World, type Config } from "../src/games/rune-bastion/sim";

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

describe("Brickwild walls", () => {
  it("grow into more, smaller bricks as the stages go up", () => {
    expect(gridFor(1).cols).toBe(12);
    expect(gridFor(30).cols).toBe(24);
    expect(gridFor(30).bw).toBeLessThan(gridFor(1).bw);
    // Averaged over seeds, since each wall picks a pattern that cuts its own holes.
    const count = (stage: number) => [1, 2, 3, 4, 5, 6, 7, 8].reduce((n, s) => n + makeStage(new Rand(s), stage).length, 0);
    expect(count(24)).toBeGreaterThan(count(2) * 3);
    for (const stage of [1, 7, 13, 26, 40]) {
      const g = gridFor(stage);
      for (const b of makeStage(new Rand(stage), stage)) {
        expect(b.c).toBeGreaterThanOrEqual(0);
        expect(b.c).toBeLessThan(g.cols);
        // The wall stays in the top half of the field, clear of the paddle.
        expect((b.r + 1) * g.bh).toBeLessThan(300);
      }
    }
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

describe("Rune Bastion", () => {
  const cfg = (i: number, seed = 7, diff: 0 | 1 | 2 = 0): Config => ({ map: MAPS[i]!, mapIdx: i, tier: i, pool: i, diff, mods: [], runes: {}, endless: false, waves: MAPS[i]!.waves, seed, allowed: [] });

  /** A plain greedy player: covers each road in turn, and maxes towers before adding more. */
  function autoplay(w: World, kinds: TowerKind[], maxTowers: number): void {
    const perRoad = w.cfg.map.paths.map((p) => {
      const cells = [...roadCells({ ...w.cfg.map, paths: [p] })].map((k) => k.split(",").map(Number) as [number, number]);
      const spots: [number, number, number][] = [];
      for (let r = 0; r < RB_ROWS; r++)
        for (let c = 0; c < RB_COLS; c++) {
          if (!w.free(c, r)) continue;
          spots.push([cells.filter(([x, y]) => Math.hypot(x - c, y - r) <= 2.2).length, c, r]);
        }
      return spots.sort((a, b) => b[0] - a[0]);
    });
    let next = 0;
    for (let tick = 0; tick < 60 * 60 * 40 && w.lives > 0 && !w.won; tick++) {
      if (tick % 30 === 0) {
        for (let guard = 0; guard < 8; guard++) {
          const low = [...w.towers].sort((a, b) => a.lvl - b.lvl)[0];
          const grow = w.towers.length < 2 * w.cfg.map.paths.length || (low !== undefined && low.lvl >= 3);
          if (grow && w.towers.length < maxTowers) {
            const spots = perRoad[next % perRoad.length]!;
            const spot = spots.find(([, c, r]) => w.free(c, r));
            const kind = kinds[next % kinds.length]!;
            if (spot && w.build(kind, spot[1], spot[2])) {
              next++;
              continue;
            }
            break;
          }
          const t = w.towers.filter((x) => x.lvl < 5).sort((a, b) => a.lvl - b.lvl)[0];
          if (!t || !w.upgrade(t, 1)) break;
        }
        if (w.wave === 0) w.callWave();
        // Spells: Gold Rush on cooldown, Meteor on the lead enemy in a crowd, Frost Nova near the gate.
        w.cast(2);
        const lead = [...w.enemies].sort((a, b) => b.d / w.roads[b.road]!.len - a.d / w.roads[a.road]!.len)[0];
        if (lead && w.enemies.length >= 4) w.cast(0, lead.x, lead.y);
        if (lead && lead.d / w.roads[lead.road]!.len > 0.75) w.cast(1);
      }
      w.step(1 / 60);
    }
  }


  it("keeps every road on the grid and every blocked tile off the road", () => {
    MAPS.forEach((m, i) => {
      const road = roadCells(m);
      expect(road.size).toBeGreaterThan(8);
      for (const k of road) {
        const [c, r] = k.split(",").map(Number) as [number, number];
        expect(c >= 0 && c < RB_COLS && r >= 0 && r < RB_ROWS).toBe(true);
      }
      for (const k of blockedCells(m, i)) expect(road.has(k)).toBe(false);
    });
  });

  it("plays the same for the same seed", () => {
    const a = new World(cfg(3, 42));
    const b = new World(cfg(3, 42));
    autoplay(a, ["archer", "cannon"], 4);
    autoplay(b, ["archer", "cannon"], 4);
    expect(a.snapshot()).toEqual(b.snapshot());
  });

  it("loses an undefended stage and wins the first stage with a simple build", () => {
    const empty = new World(cfg(0));
    empty.callWave();
    for (let i = 0; i < 60 * 60 * 20 && empty.lives > 0 && !empty.won; i++) empty.step(1 / 60);
    expect(empty.lives).toBe(0);
    const w = new World(cfg(0));
    autoplay(w, ["archer", "cannon", "frost", "arcane"], 8);
    expect(w.won).toBe(true);
    expect(w.lives).toBeGreaterThan(0);
  });

  it("can win the last stage with a full build, and a weak build cannot", () => {
    const last = MAPS.length - 1;
    const strong = new World(cfg(last));
    autoplay(strong, ["archer", "cannon", "frost", "arcane", "storm", "venom"], 12);
    expect(strong.won).toBe(true);
    const weak = new World(cfg(last));
    autoplay(weak, ["archer"], 2);
    expect(weak.won).toBe(false);
  });

  it("restores a saved run at a wave break", () => {
    const w = new World(cfg(2, 9));
    let built = 0;
    // Three towers beside the first road cells, so the first waves are held.
    for (const k of roadCells(w.cfg.map)) {
      const [c, r] = k.split(",").map(Number) as [number, number];
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
        if (built < 3 && w.free(c + dc, r + dr) && w.build(built === 1 ? "frost" : "archer", c + dc, r + dr)) built++;
    }
    w.callWave();
    for (let i = 0; i < 60 * 60 * 5 && !(w.wave >= 2 && w.calm); i++) {
      if (w.calm) w.callWave();
      w.step(1 / 60);
    }
    expect(w.calm).toBe(true);
    expect(w.lives).toBeGreaterThan(0);
    const snap = w.snapshot();
    const back = new World(cfg(2, 9));
    back.restore(JSON.parse(JSON.stringify(snap)));
    expect(back.snapshot()).toEqual(snap);
    // The restored world plays on exactly like the original: same timer, same rolls.
    for (const x of [w, back]) for (let i = 0; i < 60 * 40; i++) x.step(1 / 60);
    expect(back.wave).toBe(w.wave);
    expect({ ...back.snapshot(), time: 0 }).toEqual({ ...w.snapshot(), time: 0 });
    expect(TOWERS.length).toBe(6);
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
