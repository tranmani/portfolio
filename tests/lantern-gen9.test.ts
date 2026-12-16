import { describe, expect, it } from "vitest";
import { newWorld, step } from "../src/games/lantern-night/sim";
import { REACH_GEN, pickupReach, statsOf, K } from "../src/games/lantern-night/world";
import { RULES_NOW, stillPlayable } from "../src/games/lantern-night/rules";
import { RACE_SLOT_GEN, saveSlots } from "../src/games/lantern-night/run-tabs";
import { boardKey } from "../src/games/core/scores";
import { boardPrefixes } from "../src/games/core/board-rules";

describe("Lantern Night rules generation 9", () => {
  it("raises the base pickup reach from 42 to 60, scaled by the Magnet", () => {
    const old = newWorld("dusk", "wren", 0, 5, {}, REACH_GEN - 1);
    K.st = statsOf(old);
    expect(pickupReach(old)).toBeCloseTo(42 * K.st.magnet);
    const now = newWorld("dusk", "wren", 0, 5, {}, REACH_GEN);
    K.st = statsOf(now);
    expect(pickupReach(now)).toBeCloseTo(60 * K.st.magnet);
  });

  it("pulls a spark 55 pixels away only on the new rules", () => {
    for (const [gen, pulled] of [[REACH_GEN - 1, false], [REACH_GEN, true]] as const) {
      const w = newWorld("dusk", "wren", 0, 5, {}, gen);
      w.enemies = [];
      w.gems = [{ x: w.x + 55, y: w.y, v: 1, pull: false }];
      step(w, 1 / 60, 0, 0);
      expect(w.gems.length === 0 || w.gems[0]!.pull).toBe(pulled);
    }
  });

  it("keeps generation 9 device boards under a prefix older pages never prune", () => {
    expect(boardKey("lantern-night", "daily", new Date("2026-12-27T12:00:00Z"))).toBe("board:lantern-night:daily:2026-12-27:g8");
    expect(boardKey("lantern-night", "daily", new Date("2026-12-28T12:00:00Z"))).toBe("board:lantern-night:daily~g9:2026-12-28");
    expect(boardKey("lantern-night", "weekly", new Date("2027-01-04T12:00:00Z"))).toBe("board:lantern-night:weekly~g9:2027-W01");
    // An older page prunes under "board:lantern-night:daily:" only, which the new key is not under.
    expect("board:lantern-night:daily~g9:2026-12-28".startsWith("board:lantern-night:daily:")).toBe(false);
    expect(boardPrefixes("lantern-night", "daily")).toEqual(["board:lantern-night:daily:", "board:lantern-night:daily~g9:"]);
    expect(boardPrefixes("deepwell", "weekly")).toEqual(["board:deepwell:weekly:"]);
  });

  it("saves generation 9 races to a slot older pages never read", () => {
    const { all, of } = saveSlots("lantern-night");
    expect(all).toContain("save-race-daily:lantern-night");
    expect(all).toContain("save-race-weekly:lantern-night");
    expect(of("daily", 2, RACE_SLOT_GEN - 1)).toBe("save:lantern-night");
    expect(of("weekly", 2, RACE_SLOT_GEN - 1)).toBe("save-weekly:lantern-night");
    expect(of("daily", 2, RACE_SLOT_GEN)).toBe("save-race-daily:lantern-night");
    expect(of("weekly", 3, RACE_SLOT_GEN)).toBe("save-race-weekly:lantern-night");
    expect(of("dusk", 5, RACE_SLOT_GEN)).toBe("save-late:lantern-night");
    expect(of("dusk", 1, RACE_SLOT_GEN)).toBe("save:lantern-night");
    // Generation 10 Survival and Endless runs carry the mastery stat, so older pages must not see or start over them.
    expect(of("dusk", 1, 10)).toBe("save-g10:lantern-night");
    expect(of("dusk", 5, 10)).toBe("save-g10-late:lantern-night");
    expect(of("endless", 1, 10)).toBe("save-g10:lantern-night");
    // Generation 11 runs can carry starred trinkets, so generation 10 pages must not see them either.
    expect(of("dusk", 1, 11)).toBe("save-g11:lantern-night");
    expect(of("dusk", 4, 11)).toBe("save-g11-late:lantern-night");
    expect(of("endless", 1, 11)).toBe("save-g11:lantern-night");
    expect(all).toContain("save-g10:lantern-night");
    expect(of("shadow", 1, 9)).toBe("save:lantern-night");
  });

  it("refuses a save made by rules newer than the page", () => {
    const now = new Date("2026-12-20T12:00:00Z");
    expect(stillPlayable({ mode: "dusk", gen: RULES_NOW }, "2026-12-20", now)).toBe(true);
    expect(stillPlayable({ mode: "dusk", gen: RULES_NOW + 1 }, "2026-12-20", now)).toBe(false);
  });
});
