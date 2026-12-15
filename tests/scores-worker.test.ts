import { describe, expect, it } from "vitest";
import { games } from "../src/games/catalog";
import { NIGHTS } from "../src/games/lantern-night/nights";
import { MODES, cleanDetail, cleanName, originAllowed } from "../workers/scores/index.js";

describe("scores worker", () => {
  it("accepts exactly the scored modes each game offers", () => {
    // Petal Grid's Levels count stars, not scores, and have no board.
    const unscored = new Set(["petal-grid:trail"]);
    // Lantern Night's Survival posts to one board per Night.
    const boards = (slug: string, id: string) => (slug === "lantern-night" && id === "dusk" ? NIGHTS.map((d) => d.board) : [id]);
    const fromCatalog = Object.fromEntries(
      games.map((g) => [g.slug, g.modes.flatMap((m) => boards(g.slug, m.id)).filter((id) => id !== "daily" && !unscored.has(`${g.slug}:${id}`))]),
    );
    // Retired games keep their boards: Skyrift and Worldseed were replaced by Merge Isle.
    const retired: Record<string, string[]> = { worldseed: ["run"], skyrift: ["run"] };
    expect(MODES).toEqual({ ...fromCatalog, ...retired });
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
