import { describe, expect, it } from "vitest";
import { CAL_FLAMES, LAMP_GOLD, calFlames, lampFact, lampReward, lightLamp, litInLoop, litToday, unlight } from "../src/games/lantern-night/calendar";
import { cleanDepth } from "../src/games/lantern-night/depth";

const meta = (lamps = 0, day = "") => ({ embers: 0, depth: { ...cleanDepth({}), cal: { day, lamps } } });

describe("lantern calendar", () => {
  it("lights one lamp a day for a run of a minute or more", () => {
    const m = meta();
    expect(lightLamp(m, 59, "2026-12-16")).toBeNull();
    const r = lightLamp(m, 60, "2026-12-16")!;
    expect(r).toEqual({ lamp: 1, loop: 1, gold: 40, shards: 0 });
    expect(m.embers).toBe(40);
    expect(m.depth.cal).toEqual({ day: "2026-12-16", lamps: 1 });
    expect(lightLamp(m, 600, "2026-12-16")).toBeNull();
    // A missed week costs nothing: the next day played lights the next lamp.
    expect(lightLamp(m, 600, "2026-12-24")!.lamp).toBe(2);
    expect(m.embers).toBe(100);
  });

  it("never lights a lamp when the clock is moved back", () => {
    const m = meta(3, "2026-12-20");
    expect(litToday(m.depth.cal, "2026-12-18")).toBe(true);
    expect(lightLamp(m, 600, "2026-12-18")).toBeNull();
    expect(lightLamp(m, 600, "2026-12-21")!.lamp).toBe(4);
  });

  it("pays shards on lamp 7 and a flame every fourth loop", () => {
    expect(LAMP_GOLD.reduce((a, b) => a + b, 0)).toBe(800);
    expect(lampReward(7)).toEqual({ lamp: 7, loop: 1, gold: 250, shards: 10 });
    expect(lampReward(8)).toEqual({ lamp: 1, loop: 2, gold: 40, shards: 0 });
    expect(lampReward(28)).toEqual({ lamp: 7, loop: 4, gold: 250, shards: 10, flame: "dawn" });
    expect(lampReward(56).flame).toBe("violet");
    expect(lampReward(112).flame).toBe("gold");
    // Once every flame is open, a flame loop pays 20 more shards instead.
    expect(lampReward(140)).toEqual({ lamp: 7, loop: 20, gold: 250, shards: 30 });
    expect(calFlames(27)).toEqual([]);
    expect(calFlames(28)).toEqual(["dawn"]);
    expect(calFlames(999)).toEqual(CAL_FLAMES);
  });

  it("shows the finished loop on its last day, then a fresh one", () => {
    expect(litInLoop({ day: "2026-12-16", lamps: 7 }, "2026-12-16")).toBe(7);
    expect(litInLoop({ day: "2026-12-16", lamps: 7 }, "2026-12-17")).toBe(0);
    expect(litInLoop({ day: "2026-12-16", lamps: 9 }, "2026-12-17")).toBe(2);
    expect(litInLoop({ day: "", lamps: 0 }, "2026-12-17")).toBe(0);
  });

  it("takes an unsaved lamp back in full", () => {
    const m = meta(6, "2026-12-15");
    m.depth.shards = 5;
    const before = m.depth.cal;
    const r = lightLamp(m, 90, "2026-12-16")!;
    expect([m.embers, m.depth.shards]).toEqual([250, 15]);
    unlight(m, before, r);
    expect([m.embers, m.depth.shards, m.depth.cal]).toEqual([0, 5, before]);
    expect(lampFact(r, false)![1]).toMatch(/not saved/);
    expect(lampFact(r, true)![1]).toMatch(/^Lamp 7 of 7 lit: \+250 gold and 10 shards\. The next day/);
    expect(lampFact(lampReward(28), true)![1]).toMatch(/Dawn flame is open/);
  });

  it("loads only a well-formed calendar", () => {
    expect(cleanDepth({ cal: { day: "2026-12-16", lamps: 4.7 } }).cal).toEqual({ day: "2026-12-16", lamps: 4 });
    expect(cleanDepth({ cal: { day: "yesterday", lamps: 3 } }).cal).toEqual({ day: "", lamps: 3 });
    expect(cleanDepth({ cal: { day: "2026-99-99", lamps: 3 } }).cal).toEqual({ day: "", lamps: 3 });
    expect(cleanDepth({ cal: { day: "2026-02-30", lamps: 3 } }).cal).toEqual({ day: "", lamps: 3 });
    expect(cleanDepth({ cal: { day: "2026-12-16", lamps: -1 } }).cal).toEqual({ day: "", lamps: 0 });
    expect(cleanDepth({}).cal).toEqual({ day: "", lamps: 0 });
    expect(cleanDepth({ cal: { day: "2026-12-16", lamps: 2 ** 53 } }).cal).toEqual({ day: "", lamps: 0 });
  });
});
