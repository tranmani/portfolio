import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { games } from "../src/games/catalog";
import { gameFaq, gameGraph, gameTitle, libraryFaq, libraryGraph, ogImagePath, OG_LIBRARY } from "../src/games/seo";

const home = "https://tranmani.com/";

describe("games SEO", () => {
  it("keeps every title within 60 characters and every meta description within 160", () => {
    for (const g of games) {
      expect(gameTitle(g).length, g.slug).toBeLessThanOrEqual(60);
      expect(g.meta.length, g.slug).toBeLessThanOrEqual(160);
      expect(g.meta.length, g.slug).toBeGreaterThan(70);
      expect(gameTitle(g)).toContain(g.title);
    }
  });

  it("has a share picture for every game and for the library", () => {
    for (const g of games) expect(existsSync(new URL(`../public${ogImagePath(g.slug)}`, import.meta.url)), g.slug).toBe(true);
    expect(existsSync(new URL(`../public${OG_LIBRARY}`, import.meta.url))).toBe(true);
  });

  it("describes each game as a free VideoGame with a breadcrumb and an FAQ that match the page", () => {
    for (const g of games) {
      const { page, extra } = gameGraph(g, home, true);
      const game = extra[0] as Record<string, unknown>;
      const faq = extra[1] as { mainEntity: { name: string }[] };
      expect(game["@type"]).toBe("VideoGame");
      expect(game.isAccessibleForFree).toBe(true);
      expect(game.url).toBe(`${home}games/${g.slug}/`);
      expect(page.url).toBe(game.url);
      expect(faq.mainEntity.map((q) => q.name)).toEqual(gameFaq(g, true).map((f) => f.q));
      expect(JSON.stringify(page.breadcrumb)).toContain(`${home}games/`);
    }
  });

  it("lists every game on the library page", () => {
    const { page, extra } = libraryGraph(games, home, "t", "d", true);
    expect(page.mainEntity.numberOfItems).toBe(games.length);
    expect((extra[0] as { mainEntity: unknown[] }).mainEntity).toHaveLength(libraryFaq(true).length);
    expect(JSON.stringify(libraryFaq(false))).not.toMatch(/world/i);
  });

  it("only answers the leaderboard question with a world board when one exists", () => {
    const g = games[0]!;
    expect(gameFaq(g, false).at(-1)!.a).not.toMatch(/world/i);
    expect(gameFaq(g, true).at(-1)!.a).toMatch(/world top 20/);
  });

  it("does not promise a leaderboard for a mode that counts stars", () => {
    const petal = games.find((g) => g.slug === "petal-grid")!;
    const a = gameFaq(petal, true).at(-1)!.a;
    expect(a).toMatch(/^Yes\. Classic, Daily and Zen each have a world top 20/);
    expect(a).toMatch(/Levels counts stars instead of scores/);
  });

  it("says when each game saves", () => {
    for (const g of games) expect(gameFaq(g, true).find((f) => f.q.startsWith("Does"))!.a, g.slug).toContain(g.saves);
  });

  it("emits no gameTip, which schema.org types as a URL", () => {
    for (const g of games) expect(gameGraph(g, home, true).extra[0]).not.toHaveProperty("gameTip");
  });
});
