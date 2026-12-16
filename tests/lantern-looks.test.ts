import { describe, expect, it } from "vitest";
import { cleanDepth } from "../src/games/lantern-night/depth";
import { flameSource, flameTint, openFlames, wearFlame, wornFlame } from "../src/games/lantern-night/looks";
import { xpFor as levelXp } from "../src/games/lantern-night/mastery";

const fresh = () => ({ mxp: {} as Record<string, number>, depth: cleanDepth(undefined) });

describe("Lantern Night looks", () => {
  it("opens Lamplight for all, mastery flames per hero, calendar and season flames for every hero", () => {
    const m = fresh();
    expect(openFlames(m, "wren")).toEqual(["lamp"]);
    m.mxp.wren = levelXp(15);
    m.depth.cal.lamps = 28;
    m.depth.sflames = ["tide", "nova"];
    expect(openFlames(m, "wren")).toEqual(["lamp", "rose", "moon", "dawn", "tide"]);
    expect(openFlames(m, "oren")).toEqual(["lamp", "dawn", "tide"]);
  });

  it("wears only an open flame, and falls back to Lamplight when the choice is not open", () => {
    const m = fresh();
    expect(wearFlame(m, "wren", "rose")).toBe(false);
    m.depth.cal.lamps = 28;
    expect(wearFlame(m, "wren", "dawn")).toBe(true);
    expect(wornFlame(m, "wren").id).toBe("dawn");
    expect(wornFlame(m, "oren").id).toBe("lamp");
    expect(wearFlame(m, "wren", "lamp")).toBe(true);
    expect(m.depth.worn).toEqual({});
    m.depth.worn = { oren: "jade", wren: "nova" };
    expect([wornFlame(m, "oren").id, wornFlame(m, "wren").id]).toEqual(["lamp", "lamp"]);
  });

  it("says how each flame opens, and tints the light faintly", () => {
    expect(flameSource("moon")).toBe("this hero's mastery level 15");
    expect(flameSource("frost")).toBe("the lantern calendar, 84 days played");
    expect(flameSource("crimson")).toBe("tier 15 of a June or December season");
    expect(flameTint("#ff8a9c")).toBe("rgba(255,138,156,0.2)");
  });

  it("keeps only well-formed choices on load, even ones this page does not know", () => {
    expect(cleanDepth({ worn: { wren: "dawn", oren: 4, "Bad id": "rose", sable: "nova" } }).worn).toEqual({ wren: "dawn", sable: "nova" });
    expect(cleanDepth({ worn: ["dawn"] }).worn).toEqual({});
  });
});
