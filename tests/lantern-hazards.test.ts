import { describe, expect, it } from "vitest";
import { DAWN, WORKS, moonMods, type Levels } from "../src/games/lantern-night/content";
import { ASH, FADE, TOLL, lightFade, tollMods } from "../src/games/lantern-night/hazard-rules";
import { stepHazards } from "../src/games/lantern-night/hazards";
import { stepWarns } from "../src/games/lantern-night/bosses";
import { spawn } from "../src/games/lantern-night/spawn";
import { NIGHTS, RACE_NIGHTS, nightDef } from "../src/games/lantern-night/nights";
import { weeklyDraw } from "../src/games/lantern-night/weekly";
import { lightRadius, newWorld, type World } from "../src/games/lantern-night/sim";
import { unlockFeats, type Meta } from "../src/games/lantern-night/meta";
import { playNight } from "./lantern-bot";

/** A fresh world on a Night with nothing in it but the keeper. */
function fresh(night: number, moon = 0): World {
  const w = newWorld("dusk", "bram", moon, 11, {}, 8, 1, night);
  w.viewR = 420;
  w.enemies = [];
  w.warns = [];
  w.ev = [];
  return w;
}

describe("Lantern Night hazards", () => {
  it("gives each new Night its own rule and leaves the first three alone", () => {
    expect(NIGHTS.map((d) => d.hazard)).toEqual([undefined, undefined, undefined, "ash", "toll", "fade"]);
    for (const n of [1, 2, 3]) {
      const w = fresh(n);
      w.t = 200;
      stepHazards(w, 1 / 60);
      expect(w.warns).toEqual([]);
      expect(w.toll).toBeUndefined();
      expect(lightFade(w)).toBe(0);
    }
  });

  it("drops ash near the keeper from 0:45, marked before it lands", () => {
    const w = fresh(4, 3);
    w.t = ASH.first - 1;
    stepHazards(w, 1 / 60);
    expect(w.warns).toHaveLength(0);
    w.t = ASH.first;
    stepHazards(w, 1 / 60);
    expect(w.warns).toHaveLength(1);
    const wn = w.warns![0]!;
    expect(wn).toMatchObject({ k: "circle", r: ASH.r, t: ASH.tele, src: -1, burn: true });
    const d = Math.hypot(wn.x - w.x, wn.y - w.y);
    expect(d).toBeGreaterThanOrEqual(ASH.near - 0.01);
    expect(d).toBeLessThanOrEqual(ASH.far + 0.01);
    // The damage grows towards the dawn and follows the moon and the Night.
    const late = ASH.first / DAWN;
    expect(wn.dmg).toBeCloseTo((ASH.dmg0 + (ASH.dmg1 - ASH.dmg0) * late) * moonMods(3).dmg * nightDef(4).dmg, 6);
    // The next fall waits its turn, and comes sooner as the night goes on.
    const early = w.hzAt! - w.t;
    expect(early).toBeGreaterThan(ASH.fast);
    w.t = DAWN;
    w.hzAt = DAWN;
    stepHazards(w, 1 / 60);
    expect(w.hzAt! - w.t).toBeCloseTo(ASH.fast, 6);
  });

  it("burns the shadows under the ash, hurts a keeper standing in it, and spares bosses", () => {
    const w = fresh(4);
    w.t = ASH.first;
    stepHazards(w, 1 / 60);
    const wn = w.warns![0]!;
    const shade = spawn(w, "shade", wn.x, wn.y);
    const far = spawn(w, "shade", wn.x + 300, wn.y);
    const boss = spawn(w, "cinder", wn.x + 4, wn.y + 4);
    const hp0 = shade.hp;
    const bossHp = boss.hp;
    // The keeper steps into the mark.
    w.x = wn.x;
    w.y = wn.y;
    w.inv = 0;
    const keeper = w.hp;
    stepWarns(w, ASH.tele + 0.01);
    expect(w.ev.some((e) => e.t === "ash")).toBe(true);
    if (shade.hp > 0) expect(hp0 - shade.hp).toBeCloseTo(shade.max * ASH.burn, 3);
    else expect(shade.max * ASH.burn).toBeGreaterThanOrEqual(hp0 - 1e-6);
    expect(far.hp).toBe(far.max);
    expect(boss.hp).toBe(bossHp);
    expect(w.hp).toBeLessThan(keeper);
  });

  it("keeps the ash inside a boss ring, and slows it during the fight", () => {
    const w = fresh(4);
    w.arena = { x: 0, y: 0, r: 160, t: 1, b: 0 };
    w.x = 150;
    w.y = 0;
    for (let i = 0; i < 40; i++) {
      w.t = ASH.first + i * 10;
      w.hzAt = w.t;
      stepHazards(w, 1 / 60);
    }
    for (const wn of w.warns!) expect(Math.hypot(wn.x, wn.y)).toBeLessThanOrEqual(160);
    w.t = ASH.first;
    w.hzAt = w.t;
    stepHazards(w, 1 / 60);
    expect(w.hzAt - w.t).toBeCloseTo(ASH.slow * ASH.duel - (ASH.slow - ASH.fast) * (ASH.first / DAWN) * ASH.duel, 6);
  });

  it("tolls the bell every 75 seconds from 1:00, and the shadows rush in while it rings", () => {
    const w = fresh(5);
    w.t = TOLL.first - 0.5;
    stepHazards(w, 1 / 60);
    expect(w.toll ?? 0).toBe(0);
    expect(tollMods(w)).toEqual({ rate: 1, cap: 1 });
    w.t = TOLL.first;
    stepHazards(w, 1 / 60);
    expect(w.toll).toBe(TOLL.len);
    expect(w.ev.some((e) => e.t === "toll")).toBe(true);
    expect(tollMods(w)).toEqual({ rate: TOLL.rush, cap: TOLL.cap });
    expect(w.hzAt).toBe(TOLL.first + TOLL.every);
    // It rings for eight seconds, then falls quiet.
    for (let i = 0; i < TOLL.len * 60 + 2; i++) {
      w.t += 1 / 60;
      stepHazards(w, 1 / 60);
    }
    expect(w.toll).toBe(0);
    expect(tollMods(w).rate).toBe(1);
  });

  it("stops the bell for a boss fight and saves the next toll for after it", () => {
    const w = fresh(5);
    w.t = TOLL.first;
    stepHazards(w, 1 / 60);
    expect(w.toll).toBe(TOLL.len);
    w.arena = { x: 0, y: 0, r: 160, t: 1, b: 0 };
    w.t = TOLL.first + 1;
    stepHazards(w, 1 / 60);
    expect(w.toll).toBe(0);
    // The fight runs past the next toll's time: it does not ring inside the ring.
    w.t = TOLL.first + TOLL.every + 30;
    stepHazards(w, 1 / 60);
    expect(w.toll).toBe(0);
    expect(w.hzAt).toBeGreaterThan(w.t);
    // When the ring falls, the bell rings on the next step.
    w.arena = undefined;
    w.t += 1 / 60;
    stepHazards(w, 1 / 60);
    expect(w.toll).toBe(TOLL.len);
  });

  it("dims the Dark Throne as the night goes on, and each boss felled gives some light back", () => {
    const w = fresh(6);
    expect(lightFade(w)).toBe(0);
    const full = lightRadius(w);
    const run = (s: number) => {
      for (let i = 0; i < s * 60; i++) stepHazards(w, 1 / 60);
    };
    run(DAWN / 2);
    expect(lightFade(w)).toBeCloseTo(FADE.perSec * DAWN / 2, 4);
    expect(lightRadius(w)).toBeCloseTo(full * (1 - lightFade(w)), 6);
    run(DAWN);
    expect(lightFade(w)).toBe(FADE.max);
    // A boss felled at the darkest still gives light back.
    w.bosses = 1;
    // At once, before the next step: the last boss's kill can end the run on the same frame.
    expect(lightFade(w)).toBeCloseTo(FADE.max - FADE.perBoss, 4);
    run(1 / 60);
    expect(lightFade(w)).toBeCloseTo(FADE.max - FADE.perBoss, 4);
    // Early in the night a kill gives back what there is, and no more.
    const v = fresh(6);
    for (let i = 0; i < 20 * 60; i++) stepHazards(v, 1 / 60);
    v.bosses = 1;
    stepHazards(v, 1 / 60);
    expect(lightFade(v)).toBe(0);
    expect(lightFade(fresh(3))).toBe(0);
  });
});

describe("Lantern Night races and the late Nights", () => {
  it("keeps the Daily and the Weekly on Nights 1 to 3", () => {
    expect(RACE_NIGHTS).toBe(3);
    expect(NIGHTS.length).toBe(6);
    const seen = new Set<number>();
    for (const y of [2026, 2027, 2028]) for (let n = 1; n <= 52; n++) seen.add(weeklyDraw(`${y}-W${String(n).padStart(2, "0")}`).night);
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });

  it("gives the Last dawn achievement for winning Night 6 only", () => {
    const meta = () => ({ feats: [], dawns: {} }) as unknown as Meta;
    const w = fresh(6);
    w.dawn = true;
    expect(unlockFeats(meta(), w)).toContain("throne");
    expect(unlockFeats(meta(), { ...w, dawn: false })).not.toContain("throne");
    expect(unlockFeats(meta(), { ...fresh(3), dawn: true })).not.toContain("throne");
  });

  it("lets a keeper with the workshop upgrades get through the first boss of Nights 4 to 6", () => {
    const shop: Levels = Object.fromEntries(WORKS.map((x) => [x.id, x.max]));
    for (const n of [4, 5, 6]) {
      const r = playNight("bram", 0, 977, 7, "dusk", 8, 1, n, shop);
      expect(r.alive || r.won).toBe(true);
      expect(r.kills).toBeGreaterThan(400);
      // The first boss comes at 5:00; seven minutes leaves two to fell it.
      expect(r.bosses).toBeGreaterThanOrEqual(1);
    }
  });
});
