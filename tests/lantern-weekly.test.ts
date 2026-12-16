import { describe, expect, it } from "vitest";
import { weekKey, weekStillOpen } from "../src/games/core/rng";
import { boardOpen, worldBoard } from "../src/games/core/online";
import { boonText } from "../src/games/lantern-night/omens";
import { RULES_NOW, stillPlayable } from "../src/games/lantern-night/rules";
import { boardKey } from "../src/games/core/scores";
import { EDICTS, EDICT_COUNT, awakeNote, cleanEdicts, edictMods, edictNames, edictStats, weekLabel, weeklyDraw, type Edict } from "../src/games/lantern-night/weekly";
import { NIGHTS } from "../src/games/lantern-night/nights";
import { applyEdicts, newWorld, snapshot, statsOf } from "../src/games/lantern-night/sim";
import { spawn } from "../src/games/lantern-night/spawn";
import { formMove } from "../src/games/lantern-night/formations";

describe("lantern night weekly", () => {
  it("deals the same Night and edicts for a week on every device", () => {
    const a = weeklyDraw("2026-W51");
    expect(weeklyDraw("2026-W51")).toEqual(a);
    expect(a.edicts).toHaveLength(EDICT_COUNT);
    expect(new Set(a.edicts).size).toBe(EDICT_COUNT);
    expect(a.night).toBeGreaterThanOrEqual(1);
    expect(a.night).toBeLessThanOrEqual(NIGHTS.length);
  });

  it("never deals Glass Lantern with Drought, and varies from week to week", () => {
    const seen = new Set<string>();
    for (let n = 1; n <= 52; n++) {
      const d = weeklyDraw(`2027-W${String(n).padStart(2, "0")}`);
      expect(d.edicts.includes("glass") && d.edicts.includes("drought")).toBe(false);
      for (const e of d.edicts) expect(EDICTS[e]).toBeDefined();
      seen.add(d.edicts.join());
    }
    expect(seen.size).toBeGreaterThan(20);
  });

  it("keeps only known edicts from a save", () => {
    expect(cleanEdicts(["swarm", "nope", 3, "glass"])).toEqual(["swarm", "glass"]);
    expect(cleanEdicts("swarm")).toEqual([]);
  });

  it("files weekly scores under the ISO week the run was dealt", () => {
    const sun = new Date("2026-12-20T23:50:00Z");
    expect(weekKey(sun)).toBe("2026-W51");
    expect(worldBoard("weekly", sun)).toBe("weekly:2026-W51");
    expect(boardKey("lantern-night", "weekly", sun)).toBe("board:lantern-night:weekly:2026-W51");
    expect(worldBoard("dusk", sun)).toBe("dusk");
  });

  it("lets a run dealt on Sunday finish on Monday, and no later", () => {
    expect(weekStillOpen("2026-12-20", new Date("2026-12-20T23:00:00Z"))).toBe(true);
    expect(weekStillOpen("2026-12-20", new Date("2026-12-21T20:00:00Z"))).toBe(true);
    expect(weekStillOpen("2026-12-20", new Date("2026-12-22T00:30:00Z"))).toBe(false);
    expect(weekStillOpen("2026-12-14", new Date("2026-12-20T12:00:00Z"))).toBe(true);
  });

  it("changes the keeper's numbers and the night by the edicts", () => {
    const w = newWorld("weekly", "wren", 2, 7, {}, 7, 1, 1);
    const plain = statsOf(w);
    w.edicts = ["glass", "narrow", "swarm"] as Edict[];
    const st = statsOf(w);
    expect(st.maxHp).toBeCloseTo(plain.maxHp * 0.5);
    expect(st.might).toBeCloseTo(plain.might * 1.3);
    expect(st.magnet).toBeCloseTo(plain.magnet * 0.5);
    expect(st.haste).toBeCloseTo(plain.haste * 0.85);
    const m = edictMods(w);
    expect(m.spawn).toBe(1.5);
    expect(m.hp).toBeCloseTo(0.7);
    expect(m.bossHp).toBe(1);
    expect(edictMods({ edicts: ["drought"] }).heart).toBe(0);
    expect(edictStats({ edicts: ["drought"] }, { ...plain, regen: 3 }).regen).toBe(0);
    expect(edictMods({ edicts: ["bulwark"] })).toMatchObject({ hp: 1.5, bossHp: 1.5, hurt: 0.75 });
    // A run with no edicts plays exactly as before.
    expect(edictMods({})).toMatchObject({ spawn: 1, hp: 1, bossHp: 1, speed: 1, xp: 1, elite: 1, heart: 1, hurt: 1 });
  });

  it("names edicts and weeks for people", () => {
    expect(edictNames(["swarm", "marked", "narrow"])).toBe("Swarm, Marked and Narrow Light");
    expect(edictNames(["glass"])).toBe("Glass Lantern");
    expect(weekLabel("2026-W05")).toBe("Week 5");
  });

  it("keeps attacks in flight when a Weekly run is saved", () => {
    for (const mode of ["weekly", "daily", "dusk"] as const) {
      const w = newWorld(mode, "wren", 2, 7, {}, 7, 1, 1);
      const shot = { k: "orb", x: 1, y: 2, vx: 0, vy: 0, dmg: 5, life: 2, pierce: 0, r: 6, tgt: -1, back: false, hits: [] } as const;
      w.shots.push({ ...shot, hits: [] }, { ...shot, skill: true, hits: [] });
      expect(snapshot(w).shots.length).toBe(mode === "weekly" ? w.shots.length : w.shots.filter((s) => s.skill).length);
    }
  });

  it("hurries formations under Restless too", () => {
    const w = newWorld("weekly", "wren", 0, 7, {}, 7, 1, 1);
    const e = spawn(w, "wisp", 300, 0);
    e.fm = { k: "spiral", x: 0, y: 0, s: 1 };
    const [vx, vy] = formMove(w, e)!;
    w.edicts = ["restless"];
    const [rx, ry] = formMove(w, e)!;
    expect(Math.hypot(rx, ry)).toBeCloseTo(Math.hypot(vx, vy) * 1.2);
  });

  it("closes a race board for posting when its time is up", () => {
    const dealt = new Date("2026-12-20T12:00:00Z");
    expect(boardOpen("weekly", dealt, new Date("2026-12-21T23:00:00Z"))).toBe(true);
    expect(boardOpen("weekly", dealt, new Date("2026-12-22T00:10:00Z"))).toBe(false);
    expect(boardOpen("daily", dealt, new Date("2026-12-21T23:00:00Z"))).toBe(true);
    expect(boardOpen("daily", dealt, new Date("2026-12-22T00:10:00Z"))).toBe(false);
    expect(boardOpen("dusk", dealt, new Date("2027-06-01T00:00:00Z"))).toBe(true);
  });

  it("shows a Ward blessing without healing under Drought", () => {
    expect(boonText({}, "ward")).toBe("+6 Armor, +3 HP/s");
    expect(boonText({ edicts: ["drought"] }, "ward")).toBe("+6 Armor");
  });

  it("brings the first elite forward under Marked", () => {
    const plain = newWorld("weekly", "ivy", 2, 1, {}, 7, 1, 1);
    applyEdicts(plain, ["swarm"]);
    const marked = newWorld("weekly", "ivy", 2, 1, {}, 7, 1, 1);
    applyEdicts(marked, ["marked"]);
    expect(marked.nextElite).toBe(plain.nextElite / 2);
    const glass = newWorld("weekly", "ivy", 2, 1, {}, 7, 1, 1);
    applyEdicts(glass, ["glass"]);
    expect(glass.hp).toBe(statsOf(glass).maxHp);
  });

  it("drops a saved race run once its board has closed", () => {
    const mon = new Date("2026-12-21T10:00:00Z");
    const tue = new Date("2026-12-22T00:30:00Z");
    expect(stillPlayable({ mode: "weekly" }, "2026-12-20", mon)).toBe(true);
    expect(stillPlayable({ mode: "weekly" }, "2026-12-20", tue)).toBe(false);
    expect(stillPlayable({ mode: "daily", gen: RULES_NOW }, "2026-12-20", mon)).toBe(true);
    expect(stillPlayable({ mode: "daily", gen: RULES_NOW }, "2026-12-20", tue)).toBe(false);
    expect(stillPlayable({ mode: "daily", gen: 1 }, "2026-12-20", mon)).toBe(false);
    expect(stillPlayable({ mode: "dusk" }, "2020-01-01", tue)).toBe(true);
  });

  it("lets Sunrise heal only on a hit under Drought", () => {
    expect(awakeNote({}, "flare")).toBe("");
    expect(awakeNote({ edicts: ["drought"] }, "flare")).toContain("only when the pulse hits");
    expect(awakeNote({ edicts: ["drought"] }, "arrows")).toBe("");
  });
});
