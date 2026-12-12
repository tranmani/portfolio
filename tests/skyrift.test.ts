import { describe, expect, it } from "vitest";
import { SECTORS, SHIPS } from "../src/games/skyrift/content";
import { step } from "../src/games/skyrift/sim";
import { carryOf, newCarry, newWorld } from "../src/games/skyrift/world";
import { buy, launch, maxHp, openHangar, pickCard, pickMod, reroll, rerollCost, shop, skipCard, SKIP_SCRAP } from "../src/games/skyrift/hangar";
import { botInput, playRun, resetBot } from "./skyrift-bot";

/** Flies one sector with the bot and returns the world. */
function fly(seed: number, sector = 1) {
  const c = newCarry("run", seed, "wisp", 0);
  c.sector = sector;
  const w = newWorld(c);
  resetBot();
  for (let t = 0; t < 400 && w.phase !== "done" && w.phase !== "dead"; t += 1 / 60) {
    botInput(w);
    step(w, 1 / 60);
    w.fx.length = 0;
  }
  return w;
}

describe("skyrift sim", () => {
  it("is deterministic for a seed", () => {
    const a = fly(42);
    const b = fly(42);
    expect(a.phase).toBe(b.phase);
    expect(Math.round(a.score)).toBe(Math.round(b.score));
    expect(a.run.kills).toBe(b.run.kills);
    expect(a.hp).toBe(b.hp);
  });

  it("lets the bot clear the first sector", () => {
    const w = fly(7);
    expect(w.phase).toBe("done");
    expect(w.run.kills).toBeGreaterThan(5);
  });

  it("lets the bot beat the first boss with every ship", () => {
    for (const s of SHIPS) {
      const r = playRun(s.id, 0, 3, 5);
      // Dying in sector 4 or a timeout there fails: the boss must fall.
      expect(r.won || r.sector > 4, s.id).toBe(true);
    }
  }, 60_000);
});

describe("skyrift hangar", () => {
  const cleared = (sector: number) => {
    const w = fly(11, sector);
    w.phase = "done";
    const c = carryOf(w);
    c.scrap = 500;
    return c;
  };

  it("walks cards, shop and launch", () => {
    const c = cleared(1);
    const h = openHangar(c, 1);
    expect(h.step).toBe("cards");
    expect(h.picks).toBe(2);
    const weapons = Object.keys(c.weapons).length;
    const card = pickCard(c, h, 0);
    expect(card).not.toBeNull();
    expect(h.step).toBe("cards");
    const scrap = c.scrap;
    skipCard(c, h);
    expect(c.scrap).toBe(scrap + SKIP_SCRAP);
    expect(h.step).toBe("shop");
    expect(Object.keys(c.weapons).length).toBeGreaterThanOrEqual(weapons);
    c.hp = 1;
    expect(shop(c, h).some((x) => x.id === "repair")).toBe(true);
    expect(buy(c, h, "repair")).toBe(true);
    expect(c.hp).toBeGreaterThan(1);
    launch(c);
    expect(c.sector).toBe(2);
    expect(c.hp).toBeLessThanOrEqual(maxHp(c));
  });

  it("rolls the same cards when reopened, and rerolls cost more each time", () => {
    const a = openHangar(cleared(2), 0);
    const b = openHangar(cleared(2), 0);
    expect(a.cards.map((x) => x.title)).toEqual(b.cards.map((x) => x.title));
    const c = cleared(2);
    const h = openHangar(c, 0);
    const first = rerollCost(c, h);
    expect(reroll(c, h)).toBe(true);
    expect(rerollCost(c, h)).toBeGreaterThan(first);
  });

  it("offers a mod after a boss and the win screen after the last sector", () => {
    const c = cleared(4);
    const h = openHangar(c, 0);
    expect(h.step).toBe("mod");
    const mod = h.mods[0]!;
    pickMod(c, h, mod);
    expect(c.mods).toContain(mod);
    expect(h.step).toBe("cards");
    const last = cleared(SECTORS);
    expect(openHangar(last, 0).step).toBe("won");
  });

  it("survives a save round trip", () => {
    const c = cleared(3);
    const h = openHangar(c, 1);
    const back = JSON.parse(JSON.stringify({ c, h })) as { c: typeof c; h: typeof h };
    expect(pickCard(back.c, back.h, 0)?.title).toBe(pickCard(c, h, 0)?.title);
    const w = newWorld(back.c);
    expect(w.sector).toBe(3);
  });
});
