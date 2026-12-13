import { describe, expect, it } from "vitest";
import { act, buildFloor, chooseShrine, itemText, newRun } from "../src/games/deepwell/logic";
import { makeMon } from "../src/games/deepwell/floors";
import { FLOOR, FOUNTAIN, GH, GW, SHRINE, hidden, idx, type Ev, type Run } from "../src/games/deepwell/state";
import type { HeroId } from "../src/games/deepwell/content";

/** A run standing at (3, 4) on an empty, wall-free floor 4. */
function arena(hero: HeroId = "knight"): Run {
  const r = newRun(99, hero, 0);
  r.depth = 4;
  r.tiles = new Array<number>(GW * GH).fill(FLOOR);
  r.mons = [];
  r.loot = [];
  r.bones = [];
  r.omen = null;
  r.p.x = 3;
  r.p.y = 4;
  return r;
}

const wait = (r: Run, ev: Ev[] = []) => act(r, { t: "wait" }, ev);

describe("Deepwell floor extras", () => {
  it("lays out old saved runs without any of the new extras", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const r = newRun(seed, "knight", 0);
      delete r.gen;
      for (let d = 2; d <= 24; d++) {
        if (d % 5 === 0) continue;
        r.depth = d;
        buildFloor(r);
        expect(r.omen).toBeNull();
        expect(r.tiles.some((t) => t === FOUNTAIN || t === SHRINE)).toBe(false);
        expect(r.mons.some((m) => m.kind === "barrel" || m.kind === "mimic")).toBe(false);
      }
    }
  });

  it("gives new runs omens, fountains, shrines, kegs and mimics, the same for everyone on a seed", () => {
    const found = new Set<string>();
    for (let seed = 1; seed <= 80; seed++) {
      const a = newRun(seed, "knight", 0);
      const b = newRun(seed, "rogue", 2);
      for (let d = 2; d <= 24; d++) {
        if (d % 5 === 0) continue;
        a.depth = b.depth = d;
        buildFloor(a);
        buildFloor(b);
        expect(a.tiles).toEqual(b.tiles);
        expect(a.omen).toBe(b.omen);
        if (a.omen) found.add(a.omen);
        if (a.tiles.includes(FOUNTAIN)) found.add("fountain");
        if (a.tiles.includes(SHRINE)) found.add("shrine");
        for (const m of a.mons) if (m.kind === "barrel" || m.kind === "mimic") found.add(m.kind);
      }
    }
    for (const k of ["vault", "swarm", "den", "cursed", "powder", "fountain", "shrine", "barrel", "mimic"]) expect(found.has(k)).toBe(true);
  });

  it("keeps omens off boss floors", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = newRun(seed, "knight", 0);
      r.depth = 10;
      buildFloor(r);
      expect(r.omen).toBeNull();
    }
  });
});

describe("Deepwell powder kegs", () => {
  it("lights when hit, blows up a turn later and hits everything around it", () => {
    const r = arena();
    const keg = makeMon(r, "barrel", 4, 4);
    const rat = makeMon(r, "rat", 5, 4);
    rat.hp = rat.max = 2;
    r.mons.push(keg, rat);
    const ev: Ev[] = [];
    expect(act(r, { t: "move", dx: 1, dy: 0 }, ev)).toBe(true);
    expect(ev.some((e) => e.t === "lit")).toBe(true);
    expect(keg.hp).toBe(1);
    expect(keg.intent).toMatchObject({ t: "fuse", n: 1 });
    // Step away; the blast lands at the end of this turn and catches the rat.
    const ev2: Ev[] = [];
    act(r, { t: "move", dx: -1, dy: 0 }, ev2);
    act(r, { t: "move", dx: -1, dy: 0 }, ev2);
    expect(ev2.some((e) => e.t === "boom" && e.keg)).toBe(true);
    expect(r.mons.includes(keg)).toBe(false);
    expect(rat.hp).toBeLessThanOrEqual(0);
    expect(r.kills).toBe(1);
  });

  it("sets off a second keg in its blast, and the Powder Horn spares the player", () => {
    const r = arena();
    r.relics.push("keg");
    const a = makeMon(r, "barrel", 3, 3);
    const b = makeMon(r, "barrel", 4, 2);
    r.mons.push(a, b);
    const hp = r.p.hp;
    act(r, { t: "move", dx: 0, dy: -1 }, []);
    wait(r);
    expect(r.mons.includes(a)).toBe(false);
    expect(b.intent.t).toBe("fuse");
    expect(r.p.hp).toBe(hp);
  });

  it("blows a chained keg on the next turn whatever its place in the list", () => {
    for (const first of [true, false]) {
      const r = arena();
      const a = makeMon(r, "barrel", 1, 1);
      const b = makeMon(r, "barrel", 2, 1);
      a.intent = { t: "fuse", n: 1, dmg: 3 };
      r.mons.push(...(first ? [b, a] : [a, b]));
      wait(r);
      expect(r.mons.includes(a)).toBe(false);
      expect(b.intent).toMatchObject({ t: "fuse", n: 1 });
      wait(r);
      expect(r.mons.includes(b)).toBe(false);
    }
  });

  it("credits Demolition only for kills inside the blast", () => {
    const r = arena();
    const keg = makeMon(r, "barrel", 0, 0);
    keg.intent = { t: "fuse", n: 1, dmg: 3 };
    const rat = makeMon(r, "rat", 1, 1);
    rat.hp = rat.max = 1;
    r.mons.push(keg, rat);
    const ev: Ev[] = [];
    wait(r, ev);
    expect(ev.some((e) => e.t === "die" && e.kind === "rat" && e.keg)).toBe(true);
  });

  it("never counts toward kills or the bestiary", () => {
    const r = arena();
    r.seen = [];
    r.mons.push(makeMon(r, "barrel", 0, 0));
    expect(r.seen).not.toContain("barrel");
  });
});

describe("Deepwell mimics", () => {
  it("hides as a chest until you step next to it, then bites and drops a real chest", () => {
    const r = arena();
    r.seen = [];
    const m = makeMon(r, "mimic", 3, 1);
    r.mons.push(m);
    expect(hidden(m)).toBe(true);
    expect(r.seen).not.toContain("mimic");
    const ev: Ev[] = [];
    act(r, { t: "move", dx: 0, dy: -1 }, ev);
    act(r, { t: "move", dx: 0, dy: -1 }, ev);
    expect(ev.some((e) => e.t === "wake")).toBe(true);
    expect(hidden(m)).toBe(false);
    expect(r.seen).toContain("mimic");
    expect(m.intent).toMatchObject({ t: "hit", tiles: [[3, 2]] });
    m.hp = 1;
    act(r, { t: "move", dx: 0, dy: -1 }, []);
    expect(r.loot.some((l) => l.kind === "chest" && l.x === 3 && l.y === 1)).toBe(true);
  });
});

describe("Deepwell drops", () => {
  it("still gives the mimic's chest when it dies on a fountain", () => {
    const r = arena();
    r.tiles[idx(3, 3)] = FOUNTAIN;
    const m = makeMon(r, "mimic", 3, 3);
    m.flag = true;
    m.hp = 1;
    r.mons.push(m);
    act(r, { t: "move", dx: 0, dy: -1 }, []);
    expect(r.loot.filter((l) => l.kind === "chest")).toHaveLength(1);
  });

  it("keeps the new relics out of runs saved before them", () => {
    const r = arena();
    delete r.gen;
    r.depth = 6;
    for (let i = 0; i < 40; i++) {
      r.loot = [{ x: 3, y: 3, kind: "chest", n: 0 }];
      r.p.items = [];
      act(r, { t: "move", dx: 0, dy: -1 }, []);
      act(r, { t: "move", dx: 0, dy: 1 }, []);
    }
    expect(r.relics.length).toBeGreaterThan(0);
    expect(r.relics).not.toContain("keg");
    expect(r.relics).not.toContain("rod");
  });
});

describe("Deepwell Blink", () => {
  it("never lands in a keg blast while a safe tile is open", () => {
    const r = arena();
    r.p.items = ["blink"];
    // The hero and one spare tile sit beside a keg about to blow; the only other open tile is next to a rat.
    r.tiles = r.tiles.map(() => 1);
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [5, 8], [6, 8]]) r.tiles[idx(x!, y!)] = FLOOR;
    r.p.x = 0;
    r.p.y = 0;
    const keg = makeMon(r, "barrel", 1, 1);
    keg.intent = { t: "fuse", n: 1, dmg: 3 };
    r.mons.push(keg, makeMon(r, "rat", 6, 8));
    act(r, { t: "item", i: 0 }, []);
    expect([r.p.x, r.p.y]).toEqual([5, 8]);
  });
});

describe("Deepwell fountains and shrines", () => {
  it("heals at a fountain once, and only when hurt", () => {
    const r = arena();
    r.tiles[idx(3, 3)] = FOUNTAIN;
    act(r, { t: "move", dx: 0, dy: -1 }, []);
    expect(r.tiles[idx(3, 3)]).toBe(FOUNTAIN);
    act(r, { t: "move", dx: 0, dy: 1 }, []);
    r.p.hp = 2;
    const ev: Ev[] = [];
    act(r, { t: "move", dx: 0, dy: -1 }, ev);
    expect(r.p.hp).toBeGreaterThan(2);
    expect(ev.some((e) => e.t === "spring")).toBe(true);
    expect(r.tiles[idx(3, 3)]).toBe(FLOOR);
  });

  it("opens a shrine after the monsters move, trades blood for a perk, and can be left for later", () => {
    const r = arena();
    r.tiles[idx(3, 3)] = SHRINE;
    act(r, { t: "move", dx: 0, dy: -1 }, []);
    expect(r.phase).toBe("shrine");
    expect(r.offers).toContain("pray");
    const first = r.offers.slice();
    expect(chooseShrine(r, null)).toBe(true);
    expect(r.phase).toBe("play");
    expect(r.tiles[idx(3, 3)]).toBe(SHRINE);
    // Waiting on it does not ask again; stepping back on does.
    wait(r);
    expect(r.phase).toBe("play");
    act(r, { t: "move", dx: 0, dy: 1 }, []);
    act(r, { t: "move", dx: 0, dy: -1 }, []);
    expect(r.offers).toEqual(first);
    const blood = r.offers.find((o) => o.startsWith("blood:"))!;
    const hp = r.p.hp;
    expect(chooseShrine(r, blood)).toBe(true);
    expect(r.p.hp).toBeLessThan(hp);
    expect(Object.values(r.p.perks).some((n) => n > 0)).toBe(true);
    expect(r.tiles[idx(3, 3)]).toBe(FLOOR);
    expect(r.shrines).toBe(1);
  });

  it("refuses a gold offering the player cannot pay", () => {
    const r = arena();
    r.tiles[idx(3, 3)] = SHRINE;
    r.p.coins = 0;
    act(r, { t: "move", dx: 0, dy: -1 }, []);
    const gold = r.offers.find((o) => o.startsWith("gold:"))!;
    expect(chooseShrine(r, gold)).toBe(false);
    expect(r.phase).toBe("shrine");
  });
});

describe("Deepwell Berserker", () => {
  it("whirls through all eight tiles around", () => {
    const r = arena("berserker");
    const ring = [
      [2, 3],
      [3, 3],
      [4, 3],
      [2, 4],
      [4, 4],
      [2, 5],
      [3, 5],
      [4, 5],
    ].map(([x, y]) => {
      const m = makeMon(r, "rat", x!, y!);
      m.hp = m.max = 2;
      return m;
    });
    r.mons.push(...ring);
    expect(act(r, { t: "ability" }, [])).toBe(true);
    expect(ring.every((m) => m.hp <= 0)).toBe(true);
    expect(r.p.cd).toBeGreaterThan(0);
  });
});

describe("Deepwell item tooltips", () => {
  const num = (s: string) => Number(/\d+/.exec(s)![0]);

  it("quotes the potion heal the run really gets", () => {
    for (const [hero, relics, pressure] of [["knight", [], 0], ["mystic", [], 0], ["mystic", ["idol"], 0], ["knight", [], 6]] as const) {
      const r = arena(hero);
      r.pressure = pressure;
      r.relics = [...relics];
      r.p.max = 40;
      r.p.hp = 1;
      r.p.items = ["potion"];
      const said = num(itemText(r, "potion"));
      act(r, { t: "item", i: 0 }, []);
      expect(r.p.hp - 1).toBe(said);
    }
  });

  it("quotes the Firebomb damage the run really deals", () => {
    for (const [hero, relics] of [["knight", []], ["mystic", []], ["mystic", ["keg"]]] as const) {
      const r = arena(hero);
      r.relics = [...relics];
      const m = makeMon(r, "rat", 4, 4);
      m.hp = m.max = 50;
      r.mons = [m];
      r.p.items = ["bomb"];
      const said = num(itemText(r, "bomb"));
      act(r, { t: "item", i: 0 }, []);
      expect(50 - m.hp).toBe(said);
    }
  });
});

describe("Deepwell attack events", () => {
  it("reports every monster swing, hit or miss, with the tiles it covers", () => {
    const r = arena();
    const m = makeMon(r, "rat", 4, 4);
    m.intent = { t: "hit", tiles: [[3, 4]], dmg: 1 };
    const far = makeMon(r, "brute", 1, 1);
    far.intent = { t: "hit", tiles: [[1, 2]], dmg: 3 };
    r.mons = [m, far];
    const ev: Ev[] = [];
    wait(r, ev);
    const atk = ev.filter((e) => e.t === "atk");
    expect(atk.map((e) => (e.t === "atk" ? e.id : 0)).sort()).toEqual([m.id, far.id].sort());
    expect(ev.some((e) => e.t === "dmg" && e.who === "p")).toBe(true);
  });

  it("reports a charge with the tiles it crossed", () => {
    const r = arena();
    const m = makeMon(r, "rat", 3, 0);
    m.intent = { t: "charge", tiles: [[3, 1], [3, 2], [3, 3], [3, 4], [3, 5]], dmg: 2 };
    r.mons = [m];
    const ev: Ev[] = [];
    wait(r, ev);
    const a = ev.find((e) => e.t === "atk");
    expect(a && a.t === "atk" && a.charge).toBe(true);
    expect(a && a.t === "atk" ? a.tiles : []).toEqual([[3, 1], [3, 2], [3, 3], [3, 4]]);
  });

  it("reports item use and abilities", () => {
    const r = arena("berserker");
    r.p.items = ["ward"];
    const ev: Ev[] = [];
    act(r, { t: "item", i: 0 }, ev);
    expect(ev.some((e) => e.t === "use" && e.item === "ward")).toBe(true);
    const ev2: Ev[] = [];
    r.p.cd = 0;
    act(r, { t: "ability" }, ev2);
    expect(ev2.some((e) => e.t === "skill")).toBe(true);
  });
});
