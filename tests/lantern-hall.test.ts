import { describe, expect, it } from "vitest";
import { loadMeta } from "../src/games/lantern-night/meta";
import { PER, RANKS, rankOf, readLine, renownDetail, renownOf } from "../src/games/lantern-night/renown";
import { xpFor } from "../src/games/lantern-night/mastery";
import { cleanDetail } from "../workers/scores/index.js";

describe("lantern renown", () => {
  it("starts at zero and counts stars, levels gained, feats and lamps", () => {
    const meta = loadMeta();
    expect(renownOf(meta).score).toBe(0);
    meta.miles = { "1:1": 7, "1:2": 4, "2:1": 4 };
    meta.mxp = { wren: xpFor(3) };
    meta.feats = ["first-dawn", "boss-1"];
    meta.depth.cal.lamps = 5;
    const r = renownOf(meta);
    expect(r.levels).toBe(2);
    expect(r.feats).toBe(2);
    expect(r.lamps).toBe(5);
    expect(r.stars).toBeGreaterThan(0);
    expect(r.score).toBe(r.stars * PER.star + 2 * PER.level + 2 * PER.feat + 5 * PER.lamp);
  });

  it("names a title for any score and the distance to the next", () => {
    expect(rankOf(0)).toEqual({ name: "Wick", next: { name: "Candle", need: RANKS[1]!.at } });
    expect(rankOf(RANKS[1]!.at).name).toBe("Candle");
    expect(rankOf(1e9)).toEqual({ name: RANKS[RANKS.length - 1]!.name, next: null });
  });

  it("posts a detail line the scores Worker accepts", () => {
    const d = renownDetail("sable", { score: 999, stars: 66, levels: 120, feats: 40, lamps: 300 });
    expect(cleanDetail(d)).toBe(d);
    expect(readLine(d, "renown")).toEqual({ keeper: "sable", clock: null, end: null, rest: "66 stars · 120 levels" });
  });

  it("reads back the run lines the game posts", () => {
    expect(readLine("Wren · 15:00 · win", "dusk")).toEqual({ keeper: "wren", clock: "15:00", end: "dawn", rest: "" });
    expect(readLine("Wren · 15:00 · dawn", "dusk").end).toBe("dawn");
    expect(readLine("Ivy · 8:02", "dusk3")).toEqual({ keeper: "ivy", clock: "8:02", end: null, rest: "" });
    expect(readLine("Bram · fell at 12:30", "shadow")).toEqual({ keeper: "bram", clock: "12:30", end: "fell", rest: "" });
    expect(readLine("Oren · left at 3:10", "shadow").end).toBe("left");
    expect(readLine("Bram", "shadow").end).toBe("clear");
    expect(readLine(undefined, "dusk")).toEqual({ keeper: null, clock: null, end: null, rest: "" });
    expect(readLine("Knight · floor 12", "dusk")).toEqual({ keeper: null, clock: null, end: null, rest: "Knight · floor 12" });
  });
});
