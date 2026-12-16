import { describe, expect, it } from "vitest";
import { cleanDepth } from "../src/games/lantern-night/depth";
import { FLAME_TIER, TIERS, TIER_POINTS, daysLeft, gainSeason, monthFlame, runPoints, seasonFact, seasonGold, seasonName, tierPay } from "../src/games/lantern-night/season";

const fresh = () => ({ embers: 0, depth: cleanDepth(undefined) });

describe("Lantern Night seasons", () => {
  it("scores a run by minutes, the Weekly, a win and tasks", () => {
    expect(runPoints(59, false, false, 0)).toBe(0);
    expect(runPoints(10 * 60 + 30, false, false, 0)).toBe(30);
    expect(runPoints(60 * 60, false, false, 0)).toBe(60);
    expect(runPoints(10 * 60, true, true, 2)).toBe(60 + 15 + 30);
  });

  it("pays every tier reached, once, and keeps the points within a month", () => {
    const m = fresh();
    expect(gainSeason(m, 0, "2026-12-16")).toBeNull();
    const g = gainSeason(m, TIER_POINTS * 3 + 10, "2026-12-16")!;
    expect(g.paid.map((p) => p.tier)).toEqual([1, 2, 3]);
    expect(m.embers).toBe(105 + 110 + 115);
    expect(seasonGold(g)).toBe(330);
    expect(gainSeason(m, 70, "2026-12-31")!.paid.map((p) => p.tier)).toEqual([4]);
    expect(m.depth.season).toEqual({ key: "2026-12", pts: TIER_POINTS * 4 });
  });

  it("starts a fresh track each month, and a turned-back clock keeps the later one", () => {
    const m = fresh();
    gainSeason(m, 500, "2026-12-16");
    gainSeason(m, 10, "2027-01-01");
    expect(m.depth.season).toEqual({ key: "2027-01", pts: 10 });
    gainSeason(m, 20, "2026-12-20");
    expect(m.depth.season).toEqual({ key: "2027-01", pts: 30 });
  });

  it("opens the month's flame at tier 15, shards if it is open, and the title at tier 30", () => {
    const m = fresh();
    const g = gainSeason(m, TIER_POINTS * TIERS + 999, "2027-01-05")!;
    expect(g.paid).toHaveLength(TIERS);
    expect(m.depth.sflames).toEqual(["ember"]);
    expect(m.depth.titles).toEqual(["2027-01"]);
    expect(m.depth.season.fl).toBe(true);
    const n = fresh();
    n.depth.sflames = ["ember"];
    gainSeason(n, TIER_POINTS * FLAME_TIER, "2027-01-05");
    expect([n.depth.season.fl, n.depth.shards]).toEqual([undefined, 8 * 2 + 18]);
    expect(cleanDepth({ season: { key: "2027-01", pts: 1, fl: true } }).season.fl).toBe(true);
    expect(m.depth.shards).toBe(8 * 5 + 15);
    expect(monthFlame("2027-07")).toBe("ember");
    expect(tierPay(FLAME_TIER, "2027-07", m.depth.sflames)).toEqual({ tier: FLAME_TIER, gold: 0, shards: 18 });
    expect(seasonFact(gainSeason(m, 5, "2027-01-06"), true)![1]).toContain("Every tier of January 2027 is done");
  });

  it("names the month, counts the days left, and says when points were not saved", () => {
    expect(seasonName("2026-12")).toBe("December 2026");
    expect(daysLeft("2026-12-31")).toBe(1);
    expect(daysLeft("2027-02-01")).toBe(28);
    const m = fresh();
    expect(seasonFact(gainSeason(m, 50, "2026-12-16"), true)![1]).toBe("+50 points. December 2026: tier 0 of 30, 30 points to tier 1.");
    expect(seasonFact(gainSeason(m, 200, "2026-12-16"), true)![1]).toContain("tiers 1 to 3 reached");
    expect(seasonFact(gainSeason(m, 5, "2026-12-16"), false)![1]).toContain("not saved");
  });

  it("keeps only a well-formed season on load", () => {
    expect(cleanDepth({ season: { key: "2026-13", pts: 50 } }).season).toEqual({ key: "", pts: 0 });
    expect(cleanDepth({ season: { key: "2026-12", pts: 2 ** 40 } }).season).toEqual({ key: "2026-12", pts: 0 });
    expect(cleanDepth({ season: { key: "2026-12", pts: 12.7 }, sflames: ["tide", "tide", 3, "Bad!"], titles: ["2026-11", "x"] })).toMatchObject({
      season: { key: "2026-12", pts: 12 },
      sflames: ["tide"],
      titles: ["2026-11"],
    });
  });
});
