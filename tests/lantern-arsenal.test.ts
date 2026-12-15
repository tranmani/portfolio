import { describe, expect, it } from "vitest";
import { ARSENAL_GEN, offerPool, type WeaponId } from "../src/games/lantern-night/content";
import { spawn } from "../src/games/lantern-night/spawn";
import { K, R, newWorld, snapshot, statsOf, step, withRng, type Enemy, type World } from "../src/games/lantern-night/sim";
import { POOL_BOSS_SLOW, POOL_SLOW, SEAL_R, dropPool, sealAt, stepSeals, templeBell } from "../src/games/lantern-night/arsenal";
import { dropCoins, killCoins } from "../src/games/lantern-night/props";
import { weaponNow } from "../src/games/lantern-night/sim";
import { buildGrid } from "../src/games/lantern-night/grid";

const NEW: WeaponId[] = ["storm", "beam", "pool", "seal"];

/** A generation 7 world holding only the given weapons, with spawning held back. */
function arsenal(weapons: Partial<Record<WeaponId, number>>, awake: WeaponId[] = []): World {
  const w = newWorld("dusk", "wren", 0, 11, {}, ARSENAL_GEN);
  w.weapons = { ...weapons };
  w.awake = [...awake];
  return w;
}

/** A shadow that stands still and does not die, for counting damage. */
function dummy(w: World, x: number, y: number, boss = false): Enemy {
  const e = withRng(w, () => spawn(w, boss ? "warden" : "brute", w.x + x, w.y + y));
  e.hp = e.max = 1e9;
  e.spd = 0;
  e.dmg = 0;
  return e;
}

function run(w: World, seconds: number): void {
  for (let t = 0; t < seconds; t += 1 / 30) step(w, 1 / 30, 0, 0);
}

describe("Lantern Night arsenal (generation 7)", () => {
  it("offers the four new weapons only from generation 7", () => {
    const ids = (gen: number) => offerPool({ flare: 1 }, {}, [], {}, [], gen).flatMap((o) => (o.t === "weapon" ? [o.id] : []));
    for (const id of NEW) {
      expect(ids(ARSENAL_GEN - 1), id).not.toContain(id);
      expect(ids(ARSENAL_GEN), id).toContain(id);
    }
  });

  it("keeps props and coins out of older generations", () => {
    const old = newWorld("dusk", "wren", 0, 11, {}, ARSENAL_GEN - 1);
    expect(old.props).toBeUndefined();
    expect(old.coins).toBeUndefined();
    withRng(old, () => {
      killCoins(old, old.x, old.y, true, true);
      dropCoins(old, old.x, old.y, 5);
    });
    expect(old.items.some((it) => it.k === "coin")).toBe(false);
    const w = arsenal({ flare: 1 });
    expect(w.props).toEqual([]);
    expect(w.coins).toBe(0);
  });

  it("Storm Jar's lightning strikes and leaves a bolt to draw", () => {
    const w = arsenal({ storm: 1 });
    const a = dummy(w, 70, 0);
    const b = dummy(w, 110, 20);
    let zaps = 0;
    for (let i = 0; i < 60; i++) {
      step(w, 1 / 30, 0, 0);
      zaps = Math.max(zaps, w.zaps?.length ?? 0);
    }
    expect(a.hp).toBeLessThan(a.max);
    // The bolt jumps on from the first shadow to the second.
    expect(b.hp).toBeLessThan(b.max);
    expect(zaps).toBeGreaterThan(0);
  });

  it("Moonbeam burns every shadow along its line", () => {
    const w = arsenal({ beam: 1 });
    const near = dummy(w, 50, -8);
    const far = dummy(w, 140, -8);
    run(w, 1);
    expect(near.hp).toBeLessThan(near.max);
    expect(far.hp).toBeLessThan(far.max);
    const beside = dummy(w, 0, 140);
    const before = beside.hp;
    run(w, 1);
    expect(beside.hp).toBe(before);
  });

  it("keeps one beam on the aimed shadow whatever the beam count", () => {
    for (const level of [4, 8]) {
      for (const awake of [false, true]) {
        const w = arsenal({ beam: level }, awake ? ["beam"] : []);
        const e = dummy(w, 30, 90);
        run(w, 0.5);
        expect(e.hp, `level ${level} awake ${awake}`).toBeLessThan(e.max);
      }
    }
  });

  it("Moon Cross adds three beams around the main one", () => {
    const w = arsenal({ beam: 8 }, ["beam"]);
    dummy(w, 60, -8);
    for (let i = 0; i < 90 && !w.beams?.length; i++) step(w, 1 / 30, 0, 0);
    const count = weaponNow(w, "beam", K.st).count;
    expect(w.beams!.length).toBe(count + 3);
  });

  it("a Moon Pool hurts and slows; Still Water roots shadows but only slows a boss", () => {
    const w = arsenal({ pool: 1 }, ["pool"]);
    const e = dummy(w, 80, 0);
    const boss = dummy(w, -120, 0, true);
    K.st = statsOf(w);
    buildGrid(w);
    withRng(w, () => {
      dropPool(w, e.x, e.y, 30, 10, 3, true);
      dropPool(w, boss.x, boss.y, 30, 10, 3, true);
    });
    expect(e.root ?? 0).toBeGreaterThan(0);
    expect(boss.root ?? 0).toBe(0);
    expect(boss.slow ?? 0).toBeGreaterThan(0);
    run(w, 1);
    expect(e.hp).toBeLessThan(e.max);
    expect(e.slow ?? 0).toBeGreaterThan(0);
    expect(POOL_SLOW).toBeLessThan(POOL_BOSS_SLOW);
  });

  it("a Paper Seal bursts on a shadow's touch, then waits out its cooldown", () => {
    const w = arsenal({ seal: 1 });
    K.st = statsOf(w);
    K.bp = {};
    const s = weaponNow(w, "seal", K.st);
    w.seal = { a: 0, cd: [] };
    const [x, y] = sealAt(w, 0, s.count);
    const e = dummy(w, x - w.x, y - w.y);
    buildGrid(w);
    withRng(w, () => stepSeals(w, s, 0));
    expect(e.hp).toBeLessThan(e.max);
    expect(w.seal.cd[0]).toBeCloseTo(s.cd);
    const hp = e.hp;
    withRng(w, () => stepSeals(w, s, 0));
    expect(e.hp).toBe(hp);
    expect(Math.hypot(x - w.x, y - w.y)).toBeCloseTo(SEAL_R);
  });

  it("a ready seal spends an enemy shot that reaches it", () => {
    const w = arsenal({ seal: 1 });
    K.st = statsOf(w);
    K.bp = {};
    const s = weaponNow(w, "seal", K.st);
    w.seal = { a: 0, cd: [] };
    const [x, y] = sealAt(w, 0, s.count);
    for (let i = 0; i < 3; i++) w.shots.push({ k: "orb", x, y, vx: 0, vy: 0, dmg: 12, life: 4, pierce: 0, r: 6, tgt: -1, back: false, hits: [] });
    buildGrid(w);
    withRng(w, () => stepSeals(w, s, 0));
    // One seal spends exactly one shot, however many overlap it.
    expect(w.shots.filter((sh) => sh.dmg === 0).length).toBe(1);
    expect(w.seal.cd[0]).toBeGreaterThan(0);
  });

  it("Temple Bell brings a burst seal back, and Mirror Seal fires beams from a burst", () => {
    const w = arsenal({ seal: 4, bell: 4, beam: 4 });
    K.st = statsOf(w);
    w.seal = { a: 0, cd: [3, 0] };
    K.bp = { temple: 1 };
    templeBell(w);
    expect(w.seal.cd).toEqual([0, 0]);
    K.bp = { mirror: 1 };
    const s = weaponNow(w, "seal", K.st);
    const [x, y] = sealAt(w, 0, s.count);
    dummy(w, x - w.x, y - w.y);
    dummy(w, x - w.x + 60, y - w.y);
    buildGrid(w);
    w.beams = [];
    withRng(w, () => stepSeals(w, s, 0));
    expect(w.beams.length).toBeGreaterThan(0);
  });

  it("wakes the generation 7 bonds once both weapons reach level 4", () => {
    const w = arsenal({ storm: 4, pool: 4, seal: 4, beam: 4, fireflies: 4, comet: 4, arrows: 4, bell: 4 });
    step(w, 1 / 30, 0, 0);
    for (const id of ["conductor", "mirror", "charged", "starpool", "lightarrows", "temple"]) expect(w.bonds, id).toContain(id);
  });
});

describe("Lantern Night props and ember coins", () => {
  it("raises a prop at the edge of the light and breaks it when the keeper walks in", () => {
    const w = arsenal({ flare: 1 });
    w.nextProp = 0;
    step(w, 1 / 30, 0, 0);
    expect(w.props!.length).toBe(1);
    const p = w.props![0]!;
    expect(Math.hypot(p.x - w.x, p.y - w.y)).toBeGreaterThan(40);
    w.x = p.x;
    w.y = p.y;
    w.ev = [];
    step(w, 1 / 30, 0, 0);
    expect(w.props!.length).toBe(0);
    expect(w.ev.some((e) => e.t === "prop")).toBe(true);
  });

  it("lets a prop left far behind go, so new ones can stand near the keeper", () => {
    const w = arsenal({ flare: 1 });
    w.props!.push({ x: w.x + 5000, y: w.y, k: "urn" });
    step(w, 1 / 30, 0, 0);
    expect(w.props!.some((p) => p.x > w.x + 4000)).toBe(false);
  });

  it("pulls coins in and counts them into the run", () => {
    const w = arsenal({ flare: 1 });
    withRng(w, () => dropCoins(w, w.x + 30, w.y, 3));
    run(w, 1);
    expect(w.coins).toBe(3);
    expect(w.items.some((it) => it.k === "coin")).toBe(false);
  });

  it("drops a handful of coins for a boss and one or two for an elite", () => {
    const w = arsenal({ flare: 1 });
    K.st = statsOf(w);
    buildGrid(w);
    withRng(w, () => killCoins(w, w.x + 300, w.y, false, true));
    const boss = w.items.filter((it) => it.k === "coin").reduce((a, it) => a + (it.v ?? 1), 0);
    expect(boss).toBeGreaterThanOrEqual(4);
    expect(boss).toBeLessThanOrEqual(6);
    w.items = [];
    withRng(w, () => killCoins(w, w.x + 300, w.y, true, false));
    const elite = w.items.filter((it) => it.k === "coin").reduce((a, it) => a + (it.v ?? 1), 0);
    expect([1, 2]).toContain(elite);
    w.items = [];
    withRng(w, () => killCoins(w, w.x + 300, w.y, false, false));
    expect(w.items.length).toBe(0);
  });

  it("joins new coins to old stacks once the ground is full", () => {
    const w = arsenal({ flare: 1 });
    withRng(w, () => {
      for (let i = 0; i < 60; i++) dropCoins(w, w.x + 400 + i * 10, w.y + 400, 1);
    });
    const coins = w.items.filter((it) => it.k === "coin");
    expect(coins.length).toBe(40);
    expect(coins.reduce((a, it) => a + (it.v ?? 1), 0)).toBe(60);
  });

  it("brings a far stack to a fresh drop when the ground is full", () => {
    const w = arsenal({ flare: 1 });
    withRng(w, () => {
      for (let i = 0; i < 40; i++) dropCoins(w, w.x + 2000 + i * 100, w.y, 1);
      dropCoins(w, w.x + 100, w.y + 100, 2);
    });
    const coins = w.items.filter((it) => it.k === "coin");
    expect(coins.length).toBe(40);
    expect(coins.reduce((a, it) => a + (it.v ?? 1), 0)).toBe(42);
    expect(coins.some((it) => Math.hypot(it.x - w.x, it.y - w.y) < 200)).toBe(true);
  });

  it("keeps live Moonbeams and Moon Pools through a save, but not the bolts", () => {
    const w = arsenal({ beam: 1, pool: 1, storm: 1 });
    dummy(w, 60, 0);
    let seen = false;
    for (let i = 0; i < 400 && !seen; i++) {
      step(w, 1 / 60, 0, 0);
      seen = !!w.beams?.length && w.patches.some((p) => p.pl);
    }
    expect(seen).toBe(true);
    const back = JSON.parse(JSON.stringify(snapshot(w))) as World;
    expect(back.beams!.length).toBe(w.beams!.length);
    expect(back.patches.length).toBe(w.patches.filter((p) => p.pl).length);
    expect(back.zaps ?? []).toEqual([]);
  });

  it("slows a shadow the moment it steps into a Moon Pool", () => {
    const w = arsenal({ flare: 1 });
    const e = dummy(w, 200, 0);
    dropPool(w, w.x + 200, w.y, 40, 0, 5, false);
    for (const p of w.patches) p.tick = 0.3;
    step(w, 1 / 60, 0, 0);
    expect(e.slow ?? 0).toBeGreaterThan(0);
  });

  it("lands every Moon Pool jar even against a lone shadow", () => {
    const w = arsenal({ pool: 8 });
    const count = weaponNow(w, "pool").count;
    expect(count).toBeGreaterThan(1);
    dummy(w, 80, 0, true);
    for (let i = 0; i < 300 && !w.patches.some((p) => p.pl); i++) step(w, 1 / 60, 0, 0);
    expect(w.patches.filter((p) => p.pl).length).toBe(count);
  });

  it("evolved Paper Seals come back in two-thirds of the time", () => {
    const w = arsenal({ seal: 8 });
    const st = statsOf(w);
    const plain = weaponNow(w, "seal", st).cd;
    w.awake = ["seal"];
    expect(weaponNow(w, "seal", st).cd).toBeCloseTo((plain * 2) / 3, 5);
  });

  it("uses the world's own draws, so a run replays the same", () => {
    const a = arsenal({ storm: 3, pool: 3, seal: 3, beam: 3 });
    const b = arsenal({ storm: 3, pool: 3, seal: 3, beam: 3 });
    for (const w of [a, b]) {
      R.s = 999;
      run(w, 20);
    }
    expect(a.kills).toBe(b.kills);
    expect(a.coins).toBe(b.coins);
    expect(a.props).toEqual(b.props);
    expect(a.hp).toBeCloseTo(b.hp);
  });
});
