import { describe, expect, it } from "vitest";
import { newWorld } from "../src/games/lantern-night/sim";
import { K, statsOf, withRng } from "../src/games/lantern-night/world";
import { PACE_GEN, spawnRate, xpNeed } from "../src/games/lantern-night/content";
import { RULES_NOW, stillPlayable } from "../src/games/lantern-night/rules";
import { PACE_SLOT_GEN, saveSlots } from "../src/games/lantern-night/run-tabs";
import { kill } from "../src/games/lantern-night/combat";
import { spawn, spawnTick } from "../src/games/lantern-night/spawn";

describe("Lantern Night rules generation 12", () => {
  it("is the newest generation, and its runs save to slots older pages never read", () => {
    expect(RULES_NOW).toBeGreaterThanOrEqual(PACE_GEN);
    expect(PACE_SLOT_GEN).toBe(PACE_GEN);
    const { all, of } = saveSlots("lantern-night");
    expect(of("dusk", 1, 12)).toBe("save-g12:lantern-night");
    expect(of("dusk", 4, 12)).toBe("save-g12-late:lantern-night");
    expect(of("endless", 1, 12)).toBe("save-g12:lantern-night");
    expect(of("dusk", 1, 11)).toBe("save-g11:lantern-night");
    expect(all).toContain("save-g12:lantern-night");
    expect(all).toContain("save-g12-late:lantern-night");
    expect(new Set(all).size).toBe(all.length);
  });

  it("refuses a save from a generation newer than this page", () => {
    const w = newWorld("dusk", "wren", 0, 5, {}, RULES_NOW + 1);
    expect(stillPlayable(w, "2027-01-10")).toBe(false);
    expect(stillPlayable(newWorld("dusk", "wren", 0, 5, {}, RULES_NOW), "2027-01-10")).toBe(true);
  });

  it("spawns faster and holds more at the start, back to the old curve by 5:00", () => {
    const old0 = spawnRate(0, 0), new0 = spawnRate(0, 0, true);
    expect(new0.rate).toBeCloseTo(old0.rate * 1.6);
    expect(new0.cap).toBe(old0.cap + 40);
    const new150 = spawnRate(150, 0, true), old150 = spawnRate(150, 0);
    expect(new150.rate).toBeGreaterThan(old150.rate);
    expect(new150.rate).toBeLessThan(new0.rate * 2);
    for (const t of [300, 600, 1200]) expect(spawnRate(t, 3, true)).toEqual(spawnRate(t, 3));
  });

  it("makes the first levels cheaper, and the cost from level 15 unchanged", () => {
    expect(xpNeed(1, 12)).toBeLessThan(xpNeed(1, 11));
    expect(xpNeed(1, 12)).toBeGreaterThanOrEqual(3);
    expect(xpNeed(5, 12)).toBeLessThan(xpNeed(5, 11));
    for (let l = 15; l < 60; l++) expect(xpNeed(l, 12)).toBe(xpNeed(l, 11));
    for (let l = 1; l < 60; l++) {
      expect(xpNeed(l, 11)).toBe(xpNeed(l));
      expect(xpNeed(l + 1, 12)).toBeGreaterThanOrEqual(xpNeed(l, 12));
    }
  });

  it("drops a magnet beside an elite's chest on generation 12 only, and never in Long Shadow", () => {
    for (const [mode, gen, magnet] of [["dusk", 11, false], ["dusk", 12, true], ["endless", 12, true], ["shadow", 12, false]] as const) {
      const w = newWorld(mode, "wren", 0, 5, {}, gen);
      K.st = statsOf(w);
      w.enemies = [];
      w.items = [];
      withRng(w, () => {
        const e = spawn(w, "shade", w.x + 100, w.y, true);
        e.hp = 0;
        kill(w, e);
      });
      expect(w.items.some((it) => it.k === "chest")).toBe(true);
      expect(w.items.some((it) => it.k === "magnet")).toBe(magnet);
    }
  });

  it("keeps the elite magnet off the chest when a flyer dies beyond a rail or wall", () => {
    // Night 2 is the bridge, Night 3 the court; each elite dies far past the right edge.
    for (const [night, x, y] of [[2, 900, 0], [3, 1400, 0], [3, 1400, 1400]] as const) {
      const w = newWorld("dusk", "wren", 0, 5, {}, 12, 1, night);
      K.st = statsOf(w);
      w.enemies = [];
      w.items = [];
      withRng(w, () => {
        const e = spawn(w, "wisp", x, y, true);
        e.x = x;
        e.y = y;
        e.hp = 0;
        kill(w, e);
      });
      const chest = w.items.find((it) => it.k === "chest")!;
      const magnet = w.items.find((it) => it.k === "magnet")!;
      expect(Math.hypot(magnet.x - chest.x, magnet.y - chest.y)).toBeGreaterThanOrEqual(12);
    }
  });

  it("sends a ring of wisps at 0:40 in a generation 12 Survival Night only", () => {
    for (const [gen, ring] of [[11, false], [12, true]] as const) {
      const w = newWorld("dusk", "wren", 0, 5, {}, gen);
      K.st = statsOf(w);
      w.enemies = [];
      w.t = 40;
      withRng(w, () => spawnTick(w, 1 / 60));
      expect(w.enemies.filter((e) => e.k === "wisp").length >= 15).toBe(ring);
      expect(w.ev.some((v) => v.t === "event")).toBe(ring);
    }
  });

  it("keeps the whole opening ring for a keeper in a court corner", () => {
    const w = newWorld("dusk", "wren", 0, 5, {}, 12, 1, 3);
    K.st = statsOf(w);
    w.enemies = [];
    w.x = 960;
    w.y = 960;
    w.t = 40;
    withRng(w, () => spawnTick(w, 1 / 60));
    expect(w.enemies.filter((e) => e.k === "wisp").length).toBeGreaterThanOrEqual(22);
  });
});
