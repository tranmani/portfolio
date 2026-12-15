import { describe, expect, it } from "vitest";
import { BANISHES, K, newWorld, openChest, statsOf, withRng, type Prize, type World } from "../src/games/lantern-night/sim";
import { CHARMS, WEAPONS, WEAPON_MAX, lv, offerFor, offerKey, offerPool, offers, type Offer } from "../src/games/lantern-night/content";
import { Rand } from "../src/games/core/rng";

/** Opens one chest the way the night does: current stats, the run's own random numbers. */
function open(w: World, big: boolean): Prize[] {
  K.st = statsOf(w);
  w.ev = [];
  withRng(w, () => openChest(w, big));
  const e = w.ev.find((x) => x.t === "chest");
  if (!e || e.t !== "chest") throw new Error("no chest event");
  expect(e.big).toBe(big);
  return e.prizes;
}

/** A keeper carrying several weapons and charms with room to grow. */
function stocked(seed: number, gen: number): World {
  const w = newWorld("dusk", "wren", 0, seed, {}, gen);
  w.weapons = { flare: 2, arrows: 3, bell: 1, thorns: 2 };
  w.charms = { glass: 1, clock: 2, iron: 1 };
  return w;
}

describe("Lantern Night chests", () => {
  it("keeps generation 3 chests at one or three upgrades", () => {
    const sizes = new Set<number>();
    for (let seed = 1; seed <= 300; seed++) {
      sizes.add(open(stocked(seed, 3), false).length);
      expect(open(stocked(seed, 3), true)).toHaveLength(3);
    }
    expect([...sizes].sort()).toEqual([1, 3]);
  });

  it("gives generation 4 elite chests one to three prizes and boss chests three to five", () => {
    const small = new Map<number, number>();
    const big = new Map<number, number>();
    for (let seed = 1; seed <= 600; seed++) {
      const a = open(stocked(seed, 4), false).length;
      const b = open(stocked(seed, 4), true).length;
      small.set(a, (small.get(a) ?? 0) + 1);
      big.set(b, (big.get(b) ?? 0) + 1);
    }
    expect([...small.keys()].sort()).toEqual([1, 2, 3]);
    expect([...big.keys()].sort()).toEqual([3, 4, 5]);
    // Most elite chests stay small, so a big one still feels like luck.
    expect(small.get(1)!).toBeGreaterThan(small.get(2)!);
    expect(small.get(2)!).toBeGreaterThan(small.get(3)!);
  });

  it("lists exactly what the chest changed", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const w = stocked(seed, 4);
      const before = { weapons: { ...w.weapons }, charms: { ...w.charms }, gold: w.gold };
      const prizes = open(w, true);
      const got = { weapons: { ...before.weapons }, charms: { ...before.charms }, gold: before.gold };
      for (const p of prizes) {
        if (p.k === "weapon") {
          expect(p.level).toBe(lv(got.weapons, p.id) + 1);
          got.weapons[p.id] = p.level;
        } else if (p.k === "charm") {
          expect(p.level).toBe(lv(got.charms, p.id) + 1);
          got.charms[p.id] = p.level;
        } else if (p.k === "gold") got.gold += p.v;
      }
      expect(w.weapons).toEqual(got.weapons);
      expect(w.charms).toEqual(got.charms);
      expect(w.gold).toBe(got.gold);
    }
  });

  it("puts an evolution first in a generation 4 boss chest, with upgrades after it", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const w = stocked(seed, 4);
      w.weapons.flare = WEAPON_MAX;
      const prizes = open(w, true);
      expect(prizes[0]).toEqual({ k: "awake", id: "flare" });
      expect(w.awake).toEqual(["flare"]);
      expect(prizes.length).toBeGreaterThanOrEqual(3);
      expect(prizes.slice(1).every((p) => p.k === "weapon" || p.k === "charm")).toBe(true);
      expect(w.ev.some((e) => e.t === "awake" && e.id === "flare")).toBe(true);
    }
  });

  it("keeps a generation 3 evolution as the whole chest", () => {
    const w = stocked(5, 3);
    w.weapons.flare = WEAPON_MAX;
    expect(open(w, true)).toEqual([{ k: "awake", id: "flare" }]);
  });

  it("pays score for slots with nothing left to rank up", () => {
    const w = newWorld("dusk", "wren", 0, 9, {}, 4);
    w.weapons = { flare: WEAPON_MAX - 1 };
    w.charms = {};
    const prizes = open(w, true);
    expect(prizes[0]).toEqual({ k: "weapon", id: "flare", level: WEAPON_MAX });
    // Every boss chest has three to five slots; the ones past the single rank-up pay 400 each.
    expect(prizes).toHaveLength(2);
    const gold = prizes[1]!;
    expect(gold.k).toBe("gold");
    const v = gold.k === "gold" ? gold.v : 0;
    expect([800, 1200, 1600]).toContain(v);
    expect(w.gold).toBe(v);
  });

  it("heals and pays when the pack is full", () => {
    for (const gen of [3, 4]) {
      const w = newWorld("dusk", "wren", 0, 3, {}, gen);
      w.weapons = { flare: WEAPON_MAX };
      w.awake = ["flare"];
      w.charms = {};
      w.hp = 5;
      expect(open(w, false)).toEqual([{ k: "heal" }, { k: "gold", v: 800 }]);
      expect(w.hp).toBe(statsOf(w).maxHp);
      expect(w.gold).toBe(800);
    }
  });

  it("pays every slot of a generation 4 boss chest when the build is maxed", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const maxed = newWorld("dusk", "wren", 0, seed, {}, 4);
      maxed.weapons = { flare: WEAPON_MAX };
      maxed.awake = ["flare"];
      maxed.charms = {};
      const prizes = open(maxed, true);
      expect(prizes[0]).toEqual({ k: "heal" });
      const gold = prizes[1]!;
      const v = gold.k === "gold" ? gold.v : 0;
      // Three to five slots at 400 each: never less than a build with one rank left would get.
      expect([1200, 1600, 2000]).toContain(v);
      expect(maxed.gold).toBe(v);
    }
  });
});

describe("Lantern Night banishing", () => {
  it("starts generation 4 runs with banishes and leaves older worlds untouched", () => {
    const w4 = newWorld("dusk", "wren", 0, 1, {}, 4);
    expect(w4.banish).toBe(BANISHES);
    expect(w4.banned).toEqual([]);
    // Older generations must not gain fields: the replay hashes read the whole world.
    for (const gen of [1, 2, 3]) {
      const w = newWorld("dusk", "wren", 0, 1, {}, gen);
      expect("banish" in w).toBe(false);
      expect("banned" in w).toBe(false);
    }
  });

  it("never offers a banished weapon, charm or limit break again", () => {
    const weapons = { flare: WEAPON_MAX, arrows: 2 };
    const charms = { glass: 1 };
    const banned = ["arrows", "glass", "flare", "bell"];
    const pool = offerPool(weapons, charms, ["flare"], {}, banned);
    expect(pool.some((o) => banned.includes(offerKey(o)))).toBe(false);
    expect(pool.length).toBeGreaterThan(0);
    const r = new Rand(77);
    for (let i = 0; i < 300; i++) for (const o of offers(r, weapons, charms, 1.4, ["flare"], {}, banned)) expect(banned.includes(offerKey(o))).toBe(false);
  });

  it("refills one slot with a choice not already shown", () => {
    const r = new Rand(5);
    for (let i = 0; i < 200; i++) {
      const shown: Offer[] = [
        { t: "weapon", id: "arrows", level: 1 },
        { t: "charm", id: "glass", level: 1 },
      ];
      const next = offerFor(r, shown, { flare: 1 }, {}, [], {}, ["bell"]);
      expect(next).not.toBeNull();
      expect(["arrows", "glass", "bell"]).not.toContain(offerKey(next!));
    }
  });

  it("falls back to heal, then gold, then nothing when the pool is dry", () => {
    const r = new Rand(1);
    const all = [...WEAPONS.map((x) => x.id), ...CHARMS.map((x) => x.id)];
    expect(offerFor(r, [], {}, {}, [], {}, all)).toEqual({ t: "heal" });
    expect(offerFor(r, [{ t: "heal" }], {}, {}, [], {}, all)).toEqual({ t: "gold" });
    expect(offerFor(r, [{ t: "heal" }, { t: "gold" }], {}, {}, [], {}, all)).toBeNull();
  });

  it("draws the same choices as before when nothing is banished", () => {
    const a = offers(new Rand(42), { flare: 3 }, { glass: 1 }, 1, [], {});
    const b = offers(new Rand(42), { flare: 3 }, { glass: 1 }, 1, [], {}, []);
    expect(b).toEqual(a);
  });
});
