import { describe, expect, it } from "vitest";
import { games } from "../src/games/catalog";
import { NIGHTS } from "../src/games/lantern-night/nights";
import { MODES, WEEKLY, boardOk, cleanDetail, cleanName, originAllowed, weekKey as workerWeek } from "../workers/scores/index.js";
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
