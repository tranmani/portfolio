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
import { bounce, faceRing } from "../src/games/rollbound/dice";
import { ART_IDS } from "../src/games/rollbound/itemart";
import { drinkBlock } from "../src/games/rollbound/itemcard";
import { CHARMS as RB_CHARMS, POTIONS as RB_POTIONS, ROOMS_PER_ACT as RB_ROOMS } from "../src/games/rollbound/content";
import { addAffix as rbAddAffix, bestScore as rbBestScore, enter as rbEnter, strike as rbStrike, ensureMap as rbEnsureMap, nextNodes as rbNext, newRun as rbNewRun, reroll as rbReroll, spikeOf, stealOf, toggleHold as rbToggleHold, type Ev, type Run as RbRun } from "../src/games/rollbound/logic";
import { playOn, playRun } from "./rollbound-bot";
import { makeMap } from "../src/games/rollbound/map";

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
  it("runs a minute of play without breaking", () => {
    // Standing still dies in under a minute by design, so the keeper walks in a slow circle.
    const w = newWorld("dusk", "wren", 0, 42);
    for (let i = 0; i < 60 * 30; i++) simStep(w, 1 / 30, Math.cos(i / 60), Math.sin(i / 60));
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

describe("Rollbound", () => {
  const fightRun = (seed: number) => {
    const r = rbNewRun(seed, "wanderer", 0);
    rbEnter(r, rbNext(r)[0]!);
    expect(r.phase).toBe("fight");
    return r;
  };
  const setFaces = (r: RbRun, ns: number[]) => {
    r.dice = ns.map((n) => [{ n }, { n }, { n }, { n }, { n }, { n }]);
  };

  it("deals the same run for the same seed", () => {
    const a = fightRun(42);
    const b = fightRun(42);
    expect(a.fight!.faces).toEqual(b.fight!.faces);
    expect(a.fight!.foe.id).toBe(b.fight!.foe.id);
  });

  it("scores poker hands, and bigger hands hit harder", () => {
    const r = fightRun(7);
    const hit = (ns: number[]) => {
      setFaces(r, ns);
      return rbBestScore(r)!;
    };
    expect(hit([6, 6, 6, 2, 2]).hand).toBe("full");
    expect(hit([1, 2, 3, 4, 5]).hand).toBe("large");
    expect(hit([4, 4, 4, 4, 4]).hand).toBe("five");
    expect(hit([4, 4, 4, 4, 4]).dmg).toBeGreaterThan(hit([6, 6, 6, 2, 2]).dmg);
    expect(hit([6, 6, 6, 2, 2]).dmg).toBeGreaterThan(hit([6, 6, 3, 2, 1]).dmg);
  });

  it("keeps held dice through a reroll", () => {
    const r = fightRun(11);
    const f = r.fight!;
    const before = f.faces.slice();
    for (let i = 0; i < r.dice.length; i++) if (i !== 0) f.held[i] = false;
    expect(rbToggleHold(r, 0) || f.chained === 0).toBe(true);
    if (f.chained === 0) return;
    expect(rbReroll(r, [])).toBe(true);
    expect(f.faces[0]).toBe(before[0]);
  });

  it("resumes a saved run exactly where it left off", () => {
    const a = rbNewRun(99, "wanderer", 0);
    for (let i = 0; i < 3 && a.phase === "doors"; i++) rbEnter(a, rbNext(a)[0]!);
    const b = JSON.parse(JSON.stringify(a)) as RbRun;
    playOn(a);
    playOn(b);
    expect(b.score).toBe(a.score);
    expect(b.phase).toBe(a.phase);
  });

  it("runs the pierce, drain and steal moves and the elite traits", () => {
    // One foe move against a weak 1-2-3-5-6 hand that cannot kill it.
    const turn = (kind: "pierce" | "drain" | "steal", setup?: (r: RbRun) => void) => {
      const r = fightRun(5);
      const foe = r.fight!.foe;
      foe.hp = foe.max = 5000;
      foe.armor = 0;
      foe.moves = [{ kind, n: 6 }];
      foe.move = 0;
      foe.scale = 1;
      r.hp = r.max = 100;
      r.gold = 30;
      setup?.(r);
      setFaces(r, [1, 2, 3, 5, 6]);
      const ev: Ev[] = [];
      expect(rbStrike(r, ev)).toBe(true);
      return { r, foe, ev };
    };
    const p = turn("pierce", (r) => (r.armor = 50));
    expect(p.r.hp).toBe(94);
    expect(p.ev.some((e) => e.t === "hurt" && e.n === 6)).toBe(true);
    const d = turn("drain");
    expect(d.r.hp).toBe(94);
    expect(d.ev.some((e) => e.t === "heal" && e.who === "f" && e.n === 6)).toBe(true);
    const s = turn("steal");
    expect(s.r.gold).toBe(30 - stealOf(s.r));
    expect(s.foe.loot).toBe(stealOf(s.r));
    // Stolen gold comes back when the foe dies: the same win with and without loot
    // pays out exactly the stolen amount apart.
    const win = (loot: boolean) => {
      const r = structuredClone(s.r);
      const f = r.fight!.foe;
      if (!loot) f.loot = 0;
      f.hp = 1;
      setFaces(r, [6, 6, 6, 6, 6]);
      const before = r.gold;
      rbStrike(r, []);
      expect(r.phase).toBe("reward");
      return r.gold - before;
    };
    expect(win(true) - win(false)).toBe(stealOf(s.r));
    const sp = turn("drain", (r) => rbAddAffix(r, r.fight!.foe, "spiked"));
    expect(sp.foe.name.startsWith("Spiked ")).toBe(true);
    expect(sp.r.hp).toBe(100 - 6 - spikeOf(sp.r));
    const ar = fightRun(5);
    const armor = ar.fight!.foe.armor;
    rbAddAffix(ar, ar.fight!.foe, "armored");
    expect(ar.fight!.foe.armor).toBeGreaterThan(armor);
  });

  it("builds act maps whose every room leads on to the boss", () => {
    for (let s = 1; s <= 60; s++) {
      const r = rbNewRun(s * 131, "wanderer", s % 11);
      const m = r.map;
      const boss = m.findIndex((n) => n.room === "boss");
      expect(boss).toBe(m.length - 1);
      expect(rbNext(r).length).toBeGreaterThanOrEqual(2);
      for (const n of m) {
        if (n.room === "boss") continue;
        expect(n.next.length).toBeGreaterThan(0);
        for (const k of n.next) expect(m[k]!.r).toBe(n.r + 1);
      }
      expect(m.filter((n) => n.r === 0).every((n) => n.room === "fight")).toBe(true);
      expect(m.some((n) => n.room === "elite")).toBe(true);
      expect(m.some((n) => n.room === "shop")).toBe(true);
    }
  });

  it("keeps the elite, shop and campfire rules on every map", () => {
    for (let s = 1; s <= 3000; s++) {
      const peril = s % 11;
      const m = makeMap(new Rand(s), 7, peril);
      expect(m.some((n) => n.room === "elite")).toBe(true);
      expect(m.some((n) => n.room === "shop")).toBe(true);
      expect(m.some((n) => n.r === 5 && n.room === "rest")).toBe(true);
      for (const n of m)
        for (const k of n.next)
          if (n.room === "shop" || n.room === "elite") expect(m[k]!.room).not.toBe(n.room);
    }
  });

  it("moves an old save's boss room onto the new boss floor", () => {
    const r = rbNewRun(9, "wanderer", 0);
    const old = r as unknown as { map?: unknown; room: number };
    delete old.map;
    old.room = 5;
    rbEnsureMap(r);
    expect(r.room).toBe(RB_ROOMS - 1);
    expect(rbNext(r).map((i) => r.map[i]!.room)).toEqual(["boss"]);
  });

  it("keeps every door an old save offered", () => {
    const r = rbNewRun(1, "wanderer", 0);
    const old = r as unknown as { map?: unknown; room: number; doors?: string[] };
    delete old.map;
    old.room = 2;
    old.doors = ["fight", "rest", "elite", "shop", "shrine"];
    rbEnsureMap(r);
    const offered = rbNext(r).map((i) => r.map[i]!.room).sort();
    expect(offered).toEqual(["elite", "fight", "rest", "shop", "shrine"]);
    for (const i of rbNext(r)) expect(r.map[i]!.next.length).toBeGreaterThan(0);
  });

  it("walks the map one connected room per floor", () => {
    const r = rbNewRun(5, "wanderer", 0);
    const first = rbNext(r)[0]!;
    rbEnter(r, first);
    expect(r.at).toBe(first);
    const wrong = r.map.findIndex((n, i) => n.r === 1 && !r.map[first]!.next.includes(i));
    for (let i = 0; i < 300 && r.phase !== "doors" && r.phase !== "dead"; i++) playOn(r, 1);
    expect(r.phase).toBe("doors");
    expect(rbNext(r)).toEqual(r.map[first]!.next);
    if (wrong >= 0) {
      rbEnter(r, wrong);
      expect(r.at).toBe(first);
    }
  });

  it("can be won, and Peril makes it harder", () => {
    const rate = (peril: number) => {
      let won = 0;
      for (let s = 1; s <= 150; s++) if (playRun(s * 7919, peril).phase === "won") won++;
      return won / 150;
    };
    const easy = rate(0);
    const hard = rate(10);
    expect(easy).toBeGreaterThan(0.03);
    expect(easy).toBeLessThan(0.6);
    expect(hard).toBeLessThan(easy);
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

describe("rollbound items", () => {
  it("draws a picture for every relic and potion", () => {
    expect(RB_CHARMS.map((c) => c.id).filter((id) => !ART_IDS.charm.includes(id))).toEqual([]);
    expect(RB_POTIONS.map((p) => p.id).filter((id) => !ART_IDS.potion.includes(id))).toEqual([]);
  });
  it("only blocks a drink that would do nothing", () => {
    const r = rbNewRun(5, "wanderer", 0);
    r.hp = r.max;
    expect(drinkBlock(r, "heal")).toBe("HP full");
    r.hp = r.max - 5;
    expect(drinkBlock(r, "heal")).toBeNull();
    expect(drinkBlock(r, "iron")).toBe("Fights only");
  });
});

describe("rollbound dice tumble", () => {
  it("rolls through a ring of four faces that ends on the landing face", () => {
    for (let last = 0; last < 6; last++) {
      for (let pick = 0; pick < 8; pick++) {
        const ring = faceRing(6, last, pick);
        expect(ring[0]).toBe(last);
        expect(new Set(ring).size).toBe(4);
        // Neighbours on the ring are never opposite faces (index sum 5).
        for (let k = 0; k < 4; k++) expect(ring[k]! + ring[(k + 1) % 4]!).not.toBe(5);
      }
    }
  });
  it("lands at rest", () => {
    expect(bounce(1)).toBeCloseTo(0, 5);
    expect(bounce(0)).toBeCloseTo(0, 5);
  });
});
