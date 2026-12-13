import { describe, expect, it } from "vitest";
import { AFFIXES, BOON_TIME, SHRINE_CHARGE, fresh, rollAffix } from "../src/games/lantern-night/omens";
import { spawn } from "../src/games/lantern-night/spawn";
import { hit, newWorld, statsOf, step, type World } from "../src/games/lantern-night/sim";

const DT = 1 / 30;

/** Steps the night with the field kept empty, so only the omens act. */
function quiet(w: World, seconds: number, keep: (w: World) => void = () => {}): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    w.enemies = w.enemies.filter((e) => e.rich !== undefined || e.ax !== undefined);
    keep(w);
    step(w, DT, 0, 0);
  }
}

describe("Lantern Night omens", () => {
  it("leaves first-generation nights untouched", () => {
    const w = newWorld("dusk", "bram", 0, 5, {}, 1);
    expect(fresh(w)).toBe(false);
    w.t = 70;
    w.nextElite = 71;
    quiet(w, 40, (x) => (x.inv = 1));
    expect(w.om.shrines).toEqual([]);
    expect(w.enemies.some((e) => e.ax)).toBe(false);
    // A save from before omens has no om at all and still plays.
    const old = { ...newWorld("dusk", "wren", 0, 5) } as Partial<World>;
    delete old.om;
    delete old.gen;
    const ow = old as World;
    for (let i = 0; i < 30; i++) step(ow, DT, 0, 0);
    expect(fresh(ow)).toBe(false);
    expect(Number.isFinite(ow.hp)).toBe(true);
  });

  it("raises a shrine that lights after standing in it, and grants a blessing for a while", () => {
    const w = newWorld("dusk", "bram", 0, 5);
    w.t = 74.9;
    quiet(w, 0.2);
    expect(w.om.shrines.length).toBe(1);
    const s = w.om.shrines[0]!;
    const before = statsOf(w);
    quiet(w, SHRINE_CHARGE + 0.2, (x) => {
      x.x = s.x;
      x.y = s.y;
      x.inv = 1;
    });
    expect(w.om.shrines.length).toBe(0);
    expect(w.om.lit).toBe(1);
    const b = w.om.boon!;
    expect(b).toBeTruthy();
    const after = statsOf(w);
    const changed = after.might > before.might || after.haste < before.haste || after.armor > before.armor || after.magnet > before.magnet;
    expect(changed).toBe(true);
    quiet(w, BOON_TIME + 0.5, (x) => (x.inv = 1));
    expect(w.om.boon).toBe(null);
  });

  it("never grants the same blessing from two shrines in a row, even after it ran out", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const w = newWorld("dusk", "bram", 0, seed);
      const got: string[] = [];
      for (let n = 0; n < 4; n++) {
        w.om.shrines = [{ x: w.x, y: w.y, charge: 0.99, life: 30 }];
        quiet(w, 0.2, (x) => (x.inv = 1));
        got.push(w.om.boon!);
        // Let the blessing run out before the next shrine.
        quiet(w, BOON_TIME + 0.5, (x) => (x.inv = 1));
        expect(w.om.boon).toBe(null);
      }
      for (let i = 1; i < got.length; i++) expect(got[i]).not.toBe(got[i - 1]);
    }
  });

  it("never gives Leech to a spitter, which hurts from range", () => {
    const w = newWorld("dusk", "bram", 0, 5);
    for (let i = 0; i < 60; i++) {
      const e = spawn(w, "spitter", 300, 0, true);
      rollAffix(w, e);
      expect(e.ax).not.toBe("leech");
    }
  });

  it("lets an unlit shrine gutter out", () => {
    const w = newWorld("dusk", "bram", 0, 5);
    w.t = 74.9;
    quiet(w, 40, (x) => {
      x.x = 0;
      x.y = 0;
      x.inv = 1;
    });
    expect(w.om.shrines.length).toBe(0);
    expect(w.om.lit).toBe(0);
  });

  it("doubles XP under Harvest", () => {
    const a = newWorld("dusk", "wren", 0, 5);
    const b = newWorld("dusk", "wren", 0, 5);
    b.om.boon = "harvest";
    b.om.boonT = 10;
    for (const w of [a, b]) w.gems.push({ x: 0, y: 0, v: 1, pull: true });
    step(a, DT, 0, 0);
    step(b, DT, 0, 0);
    expect(b.xp).toBeCloseTo(a.xp * 2, 5);
  });

  it("marks elites, and each mark changes the fight", () => {
    const w = newWorld("dusk", "bram", 0, 5);
    w.t = 200;
    w.nextElite = 200.01;
    w.nextEvent = 9999;
    step(w, DT, 0, 0);
    const el = w.enemies.find((e) => e.elite)!;
    expect(Object.keys(AFFIXES)).toContain(el.ax);

    const ward = spawn(w, "brute", 300, 0, true);
    const plain = spawn(w, "brute", 300, 40, true);
    ward.ax = "warded";
    // Crits are random; take the smaller of two hits for each, so a crit on one side cannot flip the result.
    const dealt = (e: typeof ward) => {
      const h0 = e.hp;
      hit(w, e, 10, 0, 0, 0, false);
      return h0 - e.hp;
    };
    expect(dealt(ward)).toBeCloseTo(dealt(plain) * 0.55, 5);

    const brood = spawn(w, "shade", 300, 80, true);
    brood.ax = "brood";
    const n = w.enemies.length;
    hit(w, brood, 1e9, 0, 0, 0, false);
    expect(w.enemies.length - n).toBe(5);

    const leech = spawn(w, "shade", 0, 0, true);
    leech.ax = "leech";
    leech.hp = leech.max * 0.5;
    w.inv = 0;
    w.enemies = [leech];
    step(w, DT, 0, 0);
    expect(leech.hp).toBeGreaterThan(leech.max * 0.6);
  });

  it("sends a treasure moth that flees and pays out when caught", () => {
    const w = newWorld("dusk", "bram", 0, 5);
    w.t = 269.9;
    w.nextEvent = 270;
    w.eventN = 1;
    w.viewR = 300;
    quiet(w, 0.2, (x) => (x.inv = 1));
    const moth = w.enemies.find((e) => e.rich !== undefined)!;
    expect(moth).toBeTruthy();
    expect(Math.hypot(moth.x - w.x, moth.y - w.y)).toBeLessThan(300);
    const d0 = Math.hypot(moth.x - w.x, moth.y - w.y);
    quiet(w, 1, (x) => (x.inv = 1));
    expect(Math.hypot(moth.x - w.x, moth.y - w.y)).toBeGreaterThan(d0);
    const gold = w.gold;
    hit(w, moth, 1e9, 0, w.x, w.y, false);
    expect(w.om.moths).toBe(1);
    expect(w.gold - gold).toBeGreaterThanOrEqual(1000);
    expect(w.items.some((it) => it.k === "chest")).toBe(true);
  });

  it("lets a treasure moth fly off when its time runs out", () => {
    const w = newWorld("dusk", "bram", 0, 5);
    w.t = 269.9;
    w.nextEvent = 270;
    w.eventN = 1;
    quiet(w, 0.2, (x) => (x.inv = 1));
    const kills = w.kills;
    quiet(w, 21, (x) => {
      x.inv = 1;
      for (const e of x.enemies) if (e.rich !== undefined) e.x = e.y = 0;
    });
    expect(w.enemies.some((e) => e.rich !== undefined)).toBe(false);
    expect(w.kills).toBe(kills);
    expect(w.om.moths).toBe(0);
  });

  it("keeps the moth in play whatever the size of the screen, until it gets far away", () => {
    const w = newWorld("dusk", "bram", 0, 5);
    w.viewR = 150;
    w.t = 269.9;
    w.nextEvent = 270;
    w.eventN = 1;
    quiet(w, 3, (x) => (x.inv = 1));
    expect(w.enemies.some((e) => e.rich !== undefined && e.hp > 0)).toBe(true);
    quiet(w, 17, (x) => (x.inv = 1));
    expect(w.enemies.some((e) => e.rich !== undefined)).toBe(false);
    expect(w.om.moths).toBe(0);
  });

  it("rains embers that hurt the keeper and the shadows inside the circles", () => {
    const w = newWorld("dusk", "bram", 0, 5);
    w.t = 569.9;
    w.nextEvent = 570;
    w.eventN = 3;
    w.nextBoss = 9999;
    w.om.nextShrine = 9999;
    quiet(w, 0.2);
    expect(w.om.rain).toBeGreaterThan(0);
    // The first ember aims at the keeper.
    const f = w.om.falls[0]!;
    expect(Math.hypot(f.x - w.x, f.y - w.y)).toBeLessThan(1);
    const target = spawn(w, "brute", f.x + 5, f.y, true);
    target.ax = undefined;
    const hp = w.hp;
    const ehp = target.hp;
    for (let i = 0; i < 40; i++) {
      w.enemies = w.enemies.filter((e) => e === target);
      target.x = f.x + 5;
      target.y = f.y;
      step(w, DT, 0, 0);
      if (!w.om.falls.includes(f)) break;
    }
    expect(w.hp).toBeLessThan(hp);
    expect(target.hp).toBeLessThan(ehp);
  });

  it("weaves the omen events between the old three", () => {
    const w = newWorld("dusk", "bram", 0, 5);
    const texts: string[] = [];
    for (let i = 0; i < 6; i++) {
      w.t = w.nextEvent - 0.01;
      w.ev = [];
      quiet(w, 0.05, (x) => (x.inv = 1));
      const e = w.ev.find((x) => x.t === "event");
      texts.push(e && e.t === "event" ? e.text.split(/[!:]/)[0]! : "?");
    }
    expect(texts).toEqual(["Bat swarm incoming", "A treasure moth", "Surrounded", "Ember rain", "Wisp swarm incoming", "Elite pack"]);
  });
});
