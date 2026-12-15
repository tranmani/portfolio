import { describe, expect, it } from "vitest";
import { ARENA_LEAD, ARENA_POSTS, ARENA_R, BOSSES, PATTERNS, bossGone, stepArena, stepWarns } from "../src/games/lantern-night/bosses";
import { flashPowder } from "../src/games/lantern-night/combat";
import { spawn } from "../src/games/lantern-night/spawn";
import { bossAlive, newWorld, statsOf, step, type Enemy, type World } from "../src/games/lantern-night/sim";

const DT = 1 / 60;

/** Steps with the keeper kept alive and the level-ups skipped. Returns every event seen. */
function run(w: World, seconds: number, mx = 0, my = 0): string[] {
  const seen: string[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    step(w, DT, mx, my);
    for (const e of w.ev) seen.push(e.t);
    w.ev = [];
    w.pending = 0;
    w.relicOffer = [];
    if (w.hp < 50) w.hp = 50;
  }
  return seen;
}

/** A gen-3 night stopped just as its first boss steps in. */
function atBoss(seed = 7): { w: World; boss: Enemy } {
  const w = newWorld("dusk", "wren", 0, seed, {}, 3);
  w.viewR = 420;
  w.t = w.nextBoss - ARENA_LEAD - 1;
  run(w, ARENA_LEAD + 1.05);
  const boss = bossAlive(w);
  if (!boss) throw new Error("no boss");
  return { w, boss };
}

describe("Lantern Night bosses (rules generation 3)", () => {
  it("raises the arena five seconds before the boss, and the boss steps in inside it", () => {
    const w = newWorld("dusk", "wren", 0, 3, {}, 3);
    w.viewR = 420;
    w.t = w.nextBoss - ARENA_LEAD - 0.5;
    run(w, 0.4);
    expect(w.arena).toBeUndefined();
    const ev = run(w, 0.2);
    expect(ev).toContain("arena");
    const a = w.arena!;
    expect(a.r).toBe(ARENA_R);
    expect(Math.hypot(a.x - w.x, a.y - w.y)).toBeLessThan(5);
    expect(bossAlive(w)).toBeNull();
    run(w, ARENA_LEAD);
    const boss = bossAlive(w)!;
    expect(boss.k).toBe("moth");
    expect(Math.hypot(boss.x - a.x, boss.y - a.y)).toBeLessThanOrEqual(a.r);
  });

  it("keeps the keeper in the ring without hurting them", () => {
    const { w, boss } = atBoss();
    const a = w.arena!;
    // The boss stays (the arena falls with it) but cannot hurt anyone.
    boss.dmg = 0;
    let far = 0;
    for (let i = 0; i < 240; i++) {
      w.inv = 0;
      w.hp = 100;
      w.enemies = [boss];
      w.shots = [];
      w.warns = [];
      run(w, DT, 1, 0);
      far = Math.max(far, Math.hypot(w.x - a.x, w.y - a.y));
      expect(w.hp).toBe(100);
    }
    expect(far).toBeLessThanOrEqual(a.r);
    expect(far).toBeGreaterThan(a.r - 20);
  });

  it("hurts the keeper only inside a warning, and only when it lands", () => {
    const w = newWorld("dusk", "wren", 0, 11, {}, 3);
    run(w, DT);
    w.hp = 100;
    w.inv = 0;
    w.warns = [{ k: "circle", x: w.x + 150, y: w.y, a: 0, len: 0, r: 40, t: 0.01, max: 1, dmg: 30, live: 0, src: -1 }];
    stepWarns(w, 0.02);
    expect(w.hp).toBe(100);
    expect(w.warns).toEqual([]);
    w.warns = [{ k: "circle", x: w.x + 10, y: w.y, a: 0, len: 0, r: 40, t: 0.5, max: 1, dmg: 30, live: 0, src: -1 }];
    stepWarns(w, 0.1);
    expect(w.hp).toBe(100);
    stepWarns(w, 0.5);
    expect(w.hp).toBeLessThan(100);
    // A beam's line: the keeper beside it is safe, the keeper on it is hit.
    w.hp = 100;
    w.inv = 0;
    w.warns = [{ k: "line", x: w.x - 100, y: w.y + 40, a: 0, len: 300, r: 13, t: 0.01, max: 1, dmg: 30, live: 0.5, src: -1 }];
    stepWarns(w, 0.02);
    expect(w.hp).toBe(100);
    w.warns[0]!.y = w.y;
    stepWarns(w, 0.02);
    expect(w.hp).toBeLessThan(100);
  });

  it("lets out the boss's shadows where a summon warning lands", () => {
    const w = newWorld("dusk", "wren", 0, 11, {}, 3);
    run(w, DT);
    w.enemies = [];
    w.warns = [{ k: "circle", x: w.x + 80, y: w.y, a: 0, len: 0, r: 22, t: 0.01, max: 1, dmg: 0, live: 0, src: -1, sp: "wisp" }];
    stepWarns(w, 0.02);
    expect(w.enemies.map((e) => e.k)).toEqual(["wisp"]);
  });

  it("warns before every attack, and enrages below half health", () => {
    const { w, boss } = atBoss();
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 30 && bossAlive(w); i++) {
      if (boss.atk) seen.add(boss.atk.p);
      // Every attack in its warning stage has a warning on the ground (the summon's circles included).
      if (boss.atk && boss.atk.s === 0 && boss.atk.t > 0.05) expect(w.warns?.some((x) => x.src === boss.id)).toBe(true);
      run(w, DT, 0, 0);
      if (i === 60 * 15) boss.hp = boss.max * 0.45;
    }
    expect(boss.ph).toBe(2);
    for (const p of BOSSES.moth!.p1) expect(seen.has(p)).toBe(true);
  });

  it("gives an enraged Leap its full warning, and draws a Charge lane as wide as its hit", () => {
    const { w, boss } = atBoss();
    boss.k = "warden";
    boss.max = 1e9;
    boss.hp = 4e8;
    boss.ph = 2;
    boss.atk = undefined;
    let leaps = 0;
    for (let i = 0; i < 60 * 40; i++) {
      for (const x of w.warns ?? []) {
        // Each warning once, on the step it appears (stepWarns has already counted it down once).
        if (x.src !== boss.id || x.t < x.max - DT * 1.5) continue;
        if (x.k === "circle" && x.dmg > 0 && x.r === 72) {
          leaps++;
          expect(x.max).toBeGreaterThanOrEqual(PATTERNS.leap.tele - 1e-9);
        }
      }
      run(w, DT);
    }
    expect(leaps).toBeGreaterThan(2);
    // The Moth Queen charges: the red lane covers every point the charge can touch.
    const m = atBoss();
    let dashes = 0;
    for (let i = 0; i < 60 * 30; i++) {
      for (const x of m.w.warns ?? []) {
        if (x.src === m.boss.id && x.k === "line" && x.dmg === 0 && x.len > 200) {
          dashes++;
          expect(x.r).toBeGreaterThanOrEqual(m.boss.r + 10);
        }
      }
      run(m.w, DT);
    }
    expect(dashes).toBeGreaterThan(0);
  });

  it("a landing Leap hits with its own damage, not its contact damage", () => {
    const { w, boss } = atBoss();
    boss.k = "warden";
    boss.atk = undefined;
    let landed = 0;
    for (let i = 0; i < 60 * 40 && landed < 2; i++) {
      w.enemies = w.enemies.filter((e) => e === boss);
      w.shots = [];
      const lw = (w.warns ?? []).find((x) => x.src === boss.id && x.k === "circle" && x.dmg > 0 && x.r === 72);
      if (lw && lw.t <= DT * 1.5) {
        // The keeper stands in the middle of the circle as the boss comes down.
        w.x = lw.x;
        w.y = lw.y;
        w.inv = 0;
        const hp = (w.hp = statsOf(w).maxHp);
        step(w, DT, 0, 0);
        w.ev = [];
        expect(hp - w.hp).toBeCloseTo(boss.dmg * PATTERNS.leap.dmg, 5);
        landed++;
        continue;
      }
      run(w, DT);
    }
    expect(landed).toBe(2);
  });

  it("keeps a repeated attack and its warnings on one deadline", () => {
    const { w, boss } = atBoss();
    boss.k = "warden";
    boss.max = 1e9;
    boss.hp = 4e8;
    boss.ph = 2;
    boss.atk = undefined;
    let repeats = 0;
    for (let i = 0; i < 60 * 40; i++) {
      w.hp = 1e6;
      run(w, DT);
      const at = boss.atk as Enemy["atk"];
      if (!at || at.s !== 0 || at.p === "rain" || at.t <= 0) continue;
      if (at.n < (at.p === "leap" ? 3 : 2)) repeats++;
      for (const x of w.warns ?? []) if (x.src === boss.id && x.t > 0) expect(x.t).toBeCloseTo(at.t, 9);
    }
    expect(repeats).toBeGreaterThan(0);
  });

  it("a boss killed by a revive burst during its own warning leaves no warnings behind", () => {
    const { w, boss } = atBoss();
    w.enemies = [boss];
    w.relics.push("lamp");
    w.lampUsed = false;
    w.hp = 1;
    w.inv = 0;
    boss.hp = 1;
    boss.x = w.x + 40;
    boss.y = w.y;
    // One warning lands on the keeper now; the boss's next one is still pending.
    w.warns = [
      { k: "circle", x: w.x, y: w.y, a: 0, len: 0, r: 40, t: DT / 2, max: 1, dmg: 50, live: 0, src: boss.id },
      { k: "circle", x: w.x, y: w.y, a: 0, len: 0, r: 40, t: 2, max: 2, dmg: 50, live: 0, src: boss.id },
    ];
    stepWarns(w, DT);
    // Revived (the moon's second wind or the lamp), and the burst killed the boss.
    expect(w.dead).toBe(false);
    expect(w.windUsed || w.lampUsed).toBe(true);
    expect(boss.hp).toBeLessThanOrEqual(0);
    expect(w.warns ?? []).toEqual([]);
  });

  it("clears a dead boss's warnings and orbs, and the arena pays out", () => {
    const { w, boss } = atBoss();
    run(w, 6);
    w.warns = [...(w.warns ?? []), { k: "circle", x: w.x, y: w.y, a: 0, len: 0, r: 40, t: 5, max: 5, dmg: 30, live: 0, src: boss.id }];
    expect(w.warns.length).toBeGreaterThan(0);
    // A boss can die inside stepShots, which keeps walking the list it started with.
    const before = w.shots;
    bossGone(w, boss);
    expect(w.warns.filter((x) => x.src === boss.id)).toEqual([]);
    expect(w.shots.some((s) => s.k === "orb")).toBe(false);
    for (const s of before) if (s.k === "orb") expect([s.dmg, s.life]).toEqual([0, 0]);
    const gems = w.gems.length;
    boss.hp = 0;
    w.enemies = w.enemies.filter((e) => e !== boss);
    const ev = run(w, DT);
    expect(ev).toContain("arena");
    expect(w.arena).toBeUndefined();
    expect(w.gems.length).toBeGreaterThan(gems);
  });

  it("Flash Powder clears the common shadows and orbs, and only dents a boss", () => {
    const { w, boss } = atBoss();
    for (let i = 0; i < 20; i++) spawn(w, "shade", w.x + 30 + i * 5, w.y);
    const hp = boss.hp;
    flashPowder(w);
    run(w, DT);
    expect(w.enemies.filter((e) => !e.boss && !e.elite && e.hp > 0 && Math.hypot(e.x - w.x, e.y - w.y) < 200).length).toBe(0);
    expect(boss.hp).toBeLessThan(hp);
    expect(boss.hp).toBeGreaterThan(hp - boss.max * 0.1);
  });

  it("the arena's payout lands at the posts even when the ground is full of gems", () => {
    const { w, boss } = atBoss();
    const a = w.arena!;
    w.gems = Array.from({ length: 320 }, (_, i) => ({ x: a.x + 3000 + i, y: a.y, v: 1, pull: false }));
    const total = w.gems.reduce((n, g) => n + g.v, 0);
    boss.hp = 0;
    w.enemies = w.enemies.filter((e) => e !== boss);
    w.x = a.x;
    w.y = a.y;
    stepArena(w, DT, "warden");
    expect(w.arena).toBeUndefined();
    expect(w.gems.length).toBe(320);
    const posts = w.gems.filter((g) => Math.abs(Math.hypot(g.x - a.x, g.y - a.y) - a.r) < 1);
    expect(posts.length).toBe(ARENA_POSTS);
    // Nothing lost: the old gems' value moved into the posts' gems.
    expect(w.gems.reduce((n, g) => n + g.v, 0)).toBe(total + ARENA_POSTS * (4 + 4 * w.bosses));
  });

  it("Flash Powder clears the visible box, not the circle through its corners", () => {
    const { w } = atBoss();
    w.enemies = w.enemies.filter((e) => e.boss);
    // A tall phone screen: 150 across each side, 325 up and down.
    w.view = { hw: 150, hh: 325 };
    const side = spawn(w, "shade", w.x + 230, w.y);
    const below = spawn(w, "shade", w.x, w.y + 300);
    flashPowder(w);
    expect(side.hp).toBeGreaterThan(0);
    expect(below.hp).toBeLessThanOrEqual(0);
  });

  it("a Charge runs its set distance at any step size", () => {
    for (const dt of [1 / 60, 1 / 30, 1 / 24]) {
      const { w, boss } = atBoss();
      let start: [number, number] | null = null;
      let runs = 0;
      for (let i = 0; i < Math.round(30 / dt); i++) {
        w.hp = 1e6;
        const was = boss.atk ? { p: boss.atk.p, s: boss.atk.s } : null;
        step(w, dt, 0, 0);
        w.ev = [];
        w.pending = 0;
        w.relicOffer = [];
        const at = boss.atk as Enemy["atk"];
        if (was?.p === "dash" && was.s === 0 && at?.s === 1) start = [boss.x, boss.y];
        if (start && (!at || at.p !== "dash" || at.s !== 1)) {
          // Knockback and the arena wall can only shorten it.
          expect(Math.hypot(boss.x - start[0], boss.y - start[1])).toBeLessThanOrEqual(300 + 1e-6);
          start = null;
          runs++;
        }
      }
      expect(runs).toBeGreaterThan(0);
    }
  });

  it("holds the next shrine back while the arena stands", () => {
    const { w } = atBoss();
    const due = w.om.nextShrine;
    run(w, 2);
    expect(w.om.nextShrine).toBeCloseTo(due + 2, 6);
  });

  it("a shrine the arena wall shuts out keeps its time until the wall falls", () => {
    const { w } = atBoss();
    const a = w.arena!;
    const out = { x: a.x + a.r + 80, y: a.y, charge: 0, life: 10 };
    const near = { x: a.x + 60, y: a.y, charge: 0, life: 10 };
    w.om.shrines = [out, near];
    run(w, 1);
    expect(out.life).toBe(10);
    expect(near.life).toBeCloseTo(9, 6);
  });

  it("every boss has a title and real attacks", () => {
    for (const def of Object.values(BOSSES)) {
      expect(def!.title.length).toBeGreaterThan(3);
      for (const p of [...def!.p1, ...def!.p2]) expect(PATTERNS[p]).toBeDefined();
    }
  });

  it("an older save without the new fields still plays", () => {
    const w = newWorld("dusk", "wren", 0, 5, {}, 2);
    const text = JSON.stringify(w);
    expect(text).not.toContain("warns");
    expect(text).not.toContain("arena");
    const back = JSON.parse(text) as World;
    back.t = back.nextBoss - 1;
    run(back, 2);
    expect(back.arena).toBeUndefined();
    expect(bossAlive(back)).not.toBeNull();
  });
});
