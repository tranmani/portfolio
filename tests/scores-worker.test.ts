import { describe, expect, it } from "vitest";
import { games } from "../src/games/catalog";
import { NIGHTS } from "../src/games/lantern-night/nights";
import { MODES, RULES, WEEKLY, boardOk, cleanDetail, cleanName, originAllowed, rulesOk, weekKey as workerWeek } from "../workers/scores/index.js";
import { rulesFor } from "../src/games/lantern-night/rules";
import { BOARD_GEN } from "../src/games/core/board-rules";
import { boardKey } from "../src/games/core/scores";
import { weekKey } from "../src/games/core/rng";

describe("scores worker", () => {
  it("accepts exactly the scored modes each game offers", () => {
    // Petal Grid's Levels count stars, not scores, and have no board.
    const unscored = new Set(["petal-grid:trail"]);
    // Lantern Night's Survival posts to one board per Night.
    const boards = (slug: string, id: string) => (slug === "lantern-night" && id === "dusk" ? NIGHTS.map((d) => d.board) : [id]);
    const fromCatalog = Object.fromEntries(
      games.map((g) => [g.slug, g.modes.flatMap((m) => boards(g.slug, m.id)).filter((id) => id !== "daily" && id !== "weekly" && !unscored.has(`${g.slug}:${id}`))]),
    );
    // Retired games keep their boards: Skyrift and Worldseed were replaced by Merge Isle.
    const retired: Record<string, string[]> = { worldseed: ["run"], skyrift: ["run"] };
    // Lantern Night also ranks lifetime Renown, which no mode plays.
    fromCatalog["lantern-night"] = [...fromCatalog["lantern-night"]!, "renown"];
    expect(MODES).toEqual({ ...fromCatalog, ...retired });
    // The weekly boards are open to exactly the games with a Weekly mode.
    expect(WEEKLY).toEqual(games.filter((g) => g.modes.some((m) => m.id === "weekly")).map((g) => g.slug));
  });

  it("takes a weekly board for this week, and last week only while it is Monday", () => {
    const wed = Date.parse("2026-12-16T10:00:00Z");
    expect(boardOk("lantern-night", "weekly:2026-W51", wed)).toBe(true);
    expect(boardOk("lantern-night", "weekly:2026-W50", wed)).toBe(false);
    expect(boardOk("lantern-night", "weekly:2026-W52", wed)).toBe(false);
    const mon = Date.parse("2026-12-21T05:00:00Z");
    expect(boardOk("lantern-night", "weekly:2026-W52", mon)).toBe(true);
    expect(boardOk("lantern-night", "weekly:2026-W51", mon)).toBe(true);
    expect(boardOk("lantern-night", "weekly:2026-W51", Date.parse("2026-12-22T00:00:00Z"))).toBe(false);
    // Only games with a Weekly mode, and a well formed key.
    expect(boardOk("deepwell", "weekly:2026-W51", wed)).toBe(false);
    expect(boardOk("lantern-night", "weekly:2026-51", wed)).toBe(false);
    expect(boardOk("lantern-night", "weekly", wed)).toBe(false);
  });

  it("refuses a Daily or Weekly post made by rules older than its board's", () => {
    const days = ["2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2027-01-03", "2027-01-04", "2027-02-01"];
    for (const d of days) {
      const gen = rulesFor("daily", d);
      expect(rulesOk("lantern-night", `daily:${d}`, gen)).toBe(true);
      // The day before the first enforced switch takes any post; from it on, only the day's own generation.
      expect(rulesOk("lantern-night", `daily:${d}`, gen - 1)).toBe(d < "2026-12-26");
      const week = weekKey(new Date(`${d}T12:00:00Z`));
      const wgen = rulesFor("weekly", d);
      expect(rulesOk("lantern-night", `weekly:${week}`, wgen)).toBe(true);
      expect(rulesOk("lantern-night", `weekly:${week}`, wgen - 1)).toBe(week < "2026-W53");
    }
    // The device keeps the same table, and files a switched board under its generation.
    expect(RULES).toEqual(BOARD_GEN);
    expect(boardKey("lantern-night", "daily", new Date("2026-12-25T12:00:00Z"))).toBe("board:lantern-night:daily:2026-12-25");
    expect(boardKey("lantern-night", "daily", new Date("2026-12-26T12:00:00Z"))).toBe("board:lantern-night:daily:2026-12-26:g8");
    expect(boardKey("lantern-night", "weekly", new Date("2026-12-27T12:00:00Z"))).toBe("board:lantern-night:weekly:2026-W52");
    expect(boardKey("lantern-night", "weekly", new Date("2026-12-28T12:00:00Z"))).toBe("board:lantern-night:weekly:2026-W53:g8");
    expect(boardKey("deepwell", "daily", new Date("2027-01-04T12:00:00Z"))).toBe("board:deepwell:daily:2027-01-04");
    // An older build sends no generation at all.
    expect(rulesOk("lantern-night", "daily:2026-12-27", undefined)).toBe(false);
    expect(rulesOk("lantern-night", "daily:2026-12-20", undefined)).toBe(true);
    // Boards without a switch, and other games, take any post.
    expect(rulesOk("lantern-night", "dusk", undefined)).toBe(true);
    expect(rulesOk("deepwell", "daily:2027-01-04", undefined)).toBe(true);
  });

  it("counts weeks the same as the game", () => {
    for (const iso of ["2026-12-15T12:00:00Z", "2021-01-03T00:00:00Z", "2024-12-30T00:00:00Z", "2026-01-01T00:00:00Z", "2027-01-03T23:59:00Z"]) {
      expect(workerWeek(Date.parse(iso))).toBe(weekKey(new Date(iso)));
    }
  });

  it("keeps game details and drops anything else", () => {
    expect(cleanDetail("Knight · floor 12 · P3")).toBe("Knight · floor 12 · P3");
    expect(cleanDetail("Biggest 4096 · 2 drops")).toBe("Biggest 4096 · 2 drops");
    expect(cleanDetail("<b>hi</b>")).toBeNull();
    expect(cleanDetail("x".repeat(61))).toBeNull();
    expect(cleanDetail(undefined)).toBeNull();
  });

  it("cleans names without catching ordinary words", () => {
    expect(cleanName("  Grape  Fan ")).toBe("Grape Fan");
    expect(cleanName("")).toBe("Player");
    expect(cleanName("a<b>c")).toBe("abc");
  });

  it("accepts only the site, localhost and listed preview origins", () => {
    expect(originAllowed("https://tranmani.com")).toBe(true);
    expect(originAllowed("http://localhost:4321")).toBe(true);
    expect(originAllowed("https://portfolio-evil.vercel.app")).toBe(false);
    expect(originAllowed("https://portfolio-git-games-me.vercel.app", "https://portfolio-git-games-me.vercel.app")).toBe(true);
    expect(originAllowed("https://portfolio-git-games-me.vercel.app.evil.com", "https://portfolio-git-games-me.vercel.app")).toBe(false);
  });
});
