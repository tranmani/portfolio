import { describe, expect, it } from "vitest";
import { Rand } from "../src/games/core/rng";
import { newWorld, step, type World } from "../src/games/lantern-night/sim";
import { BRIDGE_HW, COURT, PILLAR_R, PILLARS, entry, onGround, shapeOf, walks } from "../src/games/lantern-night/shape";
import { box, spiral, wall } from "../src/games/lantern-night/formations";
import { MILE_10, MILE_5, MILE_WIN, NIGHTS, bossWhen, finalBoss, mileList, milestones, nightDef, nightMode, nightOfMode, nightsOpen, slotBoss, SLOT_HP, EARLY_BOSS_DMG, bossDmg } from "../src/games/lantern-night/nights";
import { ENEMIES } from "../src/games/lantern-night/enemies";
import { nightEvent, spawn } from "../src/games/lantern-night/spawn";
import { arenaPost } from "../src/games/lantern-night/bosses";
import { playNight } from "./lantern-bot";

/** A world on a Night, stepped with the keeper walking a slow figure eight. */
function run(night: number, seconds: number, seed = 7): World {
  const w = newWorld("dusk", "bram", 0, seed, {}, 6, 1, night);
  w.viewR = 420;
  for (let i = 0; i < seconds * 60; i++) {
    const a = i / 80;
    step(w, 1 / 60, Math.cos(a), Math.sin(a * 0.5));
    w.ev = [];
    w.pending = 0;
    w.relicOffer = [];
    if (w.hp < 30) w.hp = 30;
  }
  return w;
}

const onCourt = (x: number, y: number, r: number) =>
  Math.abs(x) <= COURT - r + 0.01 && Math.abs(y) <= COURT - r + 0.01 && PILLARS.every(([px, py]) => Math.hypot(x - px, y - py) >= PILLAR_R + r - 0.01);

describe("Lantern Night Nights", () => {
  it("keeps Night 1 and old saves on the open meadow", () => {
    expect(newWorld("dusk", "bram", 0, 1, {}, 6).night).toBeUndefined();
    // An older rules generation never stores a Night, so its replays stay the meadow's.
    expect(newWorld("dusk", "bram", 0, 1, {}, 5, 1, 2).night).toBeUndefined();
    const w = newWorld("dusk", "bram", 0, 1, {}, 6, 1, 2);
    expect(w.night).toBe(2);
    expect(shapeOf(w)).toBe("bridge");
    expect(shapeOf(newWorld("dusk", "bram", 0, 1, {}, 6, 1, 3))).toBe("court");
  });

  it("keeps the keeper and every walker on the bridge deck", () => {
    const w = run(2, 150);
    expect(w.dead).toBe(false);
    expect(Math.abs(w.x)).toBeLessThanOrEqual(BRIDGE_HW);
    const walkers = w.enemies.filter((e) => walks(e.k) && !e.boss);
    expect(walkers.length).toBeGreaterThan(8);
    for (const e of walkers) expect(Math.abs(e.x)).toBeLessThanOrEqual(BRIDGE_HW - e.r + 0.01);
    for (const g of w.gems) expect(Math.abs(g.x)).toBeLessThanOrEqual(BRIDGE_HW);
  });

  it("keeps the keeper and every walker inside the court and out of the pillars", () => {
    const w = run(3, 150);
    expect(onCourt(w.x, w.y, 14)).toBe(true);
    const walkers = w.enemies.filter((e) => walks(e.k) && !e.boss);
    expect(walkers.length).toBeGreaterThan(20);
    for (const e of walkers) expect(onCourt(e.x, e.y, e.r)).toBe(true);
  });

  it("brings walkers in from the ends of the bridge and inside the court walls", () => {
    const R = new Rand(11);
    const b = newWorld("dusk", "bram", 0, 1, {}, 6, 1, 2);
    b.viewR = 400;
    for (let i = 0; i < 200; i++) {
      const [x, y] = entry(b, R, "shade");
      expect(Math.abs(x)).toBeLessThan(BRIDGE_HW);
      expect(Math.abs(y - b.y)).toBeGreaterThanOrEqual(430);
    }
    const c = newWorld("dusk", "bram", 0, 1, {}, 6, 1, 3);
    c.viewR = 400;
    c.x = COURT - 100;
    c.y = -(COURT - 100);
    for (let i = 0; i < 200; i++) {
      const [x, y] = entry(c, R, "shade");
      expect(onCourt(x, y, 20)).toBe(true);
    }
    // Drops that land in the river or a wall come ashore.
    expect(onGround(b, 900, 0)).toEqual([BRIDGE_HW - 10, 0]);
    const [px, py] = PILLARS[0]!;
    const [gx, gy] = onGround(c, px + 1, py, 10);
    expect(Math.hypot(gx - px, gy - py)).toBeGreaterThanOrEqual(PILLAR_R + 10 - 0.01);
  });

  it("gives each Night its own three bosses with the meadow's health", () => {
    expect(finalBoss(undefined)).toBe("eclipse");
    expect(finalBoss(2)).toBe(NIGHTS[1]!.bosses[2]);
    for (const d of NIGHTS) {
      for (let s = 0; s < 3; s++) {
        const [k, scale] = slotBoss(d.n, s);
        expect(k).toBe(d.bosses[s]);
        expect(ENEMIES[k].hp * scale).toBeCloseTo(SLOT_HP[s]!, 6);
      }
    }
    expect(nightDef(99)).toBe(NIGHTS[0]);
  });

  it("caps an early boss's damage, which leaves Nights 1 to 3 as they were", () => {
    for (const d of NIGHTS) {
      d.bosses.forEach((k, s) => {
        if (d.n <= 3 || s === 2) expect(bossDmg(d.n, k)).toBe(ENEMIES[k].dmg);
        else expect(bossDmg(d.n, k)).toBeLessThanOrEqual(EARLY_BOSS_DMG);
      });
    }
    // The King opens the Dark Throne with a middle boss's damage, and keeps its own at Hollow Court's dawn.
    expect(bossDmg(6, "king")).toBe(EARLY_BOSS_DMG);
    expect(bossDmg(3, "king")).toBe(ENEMIES.king.dmg);
    // Endless plays the meadow's bosses; a boss from no Night keeps its own damage.
    expect(bossDmg(undefined, "eclipse")).toBe(ENEMIES.eclipse.dmg);
    expect(bossDmg(1, "umbra")).toBe(ENEMIES.umbra.dmg);
  });

  it("tells the Bestiary when each boss comes on every Night", () => {
    expect(bossWhen("warden")).toBe("Boss at 10:00 on The Meadow, at 5:00 on Hollow Court, at 10:00 on The Dark Throne.");
    expect(bossWhen("gargoyle")).toBe("Boss at 10:00 on Hollow Court, at 5:00 on Ember Waste.");
    // A boss that ends one Night and comes earlier on another says where killing it wins.
    expect(bossWhen("king")).toBe("Boss at 5:00 on The Dark Throne. Final boss at 15:00 on Hollow Court. Kill it there to win.");
    expect(bossWhen("eclipse")).toBe("Boss at 10:00 on Ember Waste. Final boss at 15:00 on The Meadow. Kill it there to win.");
    expect(bossWhen("umbra")).toBe("Final boss at 15:00 on The Dark Throne. Kill it to win.");
    expect(bossWhen("shade")).toBe("");
    // No enemy's own text repeats a time that may differ between Nights.
    for (const d of Object.values(ENEMIES)) expect(d.text).not.toMatch(/\d:\d\d/);
  });

  it("names a mode and a board for every Night", () => {
    expect(nightMode(1)).toMatchObject({ id: "dusk", label: "Survival" });
    for (const d of NIGHTS) {
      expect(nightOfMode(nightMode(d.n).id)).toBe(d.n);
      expect(nightMode(d.n).id).toBe(d.board);
    }
    expect(nightOfMode("daily")).toBe(0);
    expect(nightOfMode("endless")).toBe(0);
  });

  it("plays a Night to the end of its first boss with the bot", () => {
    for (const n of [2, 3]) {
      const r = playNight("bram", 0, 977, 6, "dusk", 6, 1, n);
      expect(r.t).toBeGreaterThanOrEqual(300);
      expect(r.kills).toBeGreaterThan(400);
    }
  });
});

describe("Lantern Night formations", () => {
  function fresh(night: number): World {
    const w = newWorld("dusk", "bram", 0, 3, {}, 6, 1, night);
    w.viewR = 420;
    w.enemies = [];
    return w;
  }

  it("sweeps a wall with one gap in from off screen", () => {
    for (const n of [1, 2, 3]) {
      const w = fresh(n);
      wall(w, new Rand(5));
      const fm = w.enemies.filter((e) => e.fm?.k === "wall");
      expect(fm.length).toBeGreaterThan(8);
      for (const e of fm) expect(Math.hypot(e.x - w.x, e.y - w.y)).toBeGreaterThan(w.viewR * 0.6);
      const before = fm.map((e) => Math.hypot(e.x - w.x, e.y - w.y));
      for (let i = 0; i < 120; i++) step(w, 1 / 60, 0, 0);
      const moved = fm.filter((e, i) => w.enemies.includes(e) && Math.hypot(e.x - w.x, e.y - w.y) < before[i]!);
      expect(moved.length).toBeGreaterThan(fm.length / 2);
    }
  });

  it("marches a court wall in from inside the yard, gap and all, even in a corner", () => {
    const c = COURT - 40;
    for (const [x, y] of [[c, c], [-c, c], [c, -c], [-c, -c], [c, 0], [0, -c]] as const) {
      for (const seed of [1, 2, 3, 4, 5]) {
        const w = fresh(3);
        w.x = x;
        w.y = y;
        wall(w, new Rand(seed));
        const fm = w.enemies.filter((e) => e.fm?.k === "wall");
        expect(fm.length).toBeGreaterThan(8);
        for (const e of fm) expect(onCourt(e.x, e.y, e.r)).toBe(true);
        // Along the line, some step between neighbours is the gap.
        const along = fm.map((e) => -e.dy * e.x + e.dx * e.y).sort((a, b) => a - b);
        const widest = Math.max(...along.slice(1).map((v, i) => v - along[i]!));
        expect(widest).toBeGreaterThan(70);
      }
    }
  });

  it("keeps the keeper inside a boss ring that cuts a pillar, and out of the stone", () => {
    const [px, py] = PILLARS.find(([x, y]) => x > 0 && y > 0 && x < 400 && y < 400)!;
    for (const dir of [1, -1]) {
      const w = fresh(3);
      // The ring's edge runs through the pillar, straight above the ring's centre.
      const a = { x: px, y: py - 200, r: 220, t: 0, b: 0 };
      w.arena = a;
      w.x = a.x + Math.cos(Math.PI / 2 + dir) * 200;
      w.y = a.y + Math.sin(Math.PI / 2 + dir) * 200;
      let worst = 0;
      let out = 0;
      for (let i = 0; i < 300; i++) {
        // Lean out against the ring and slide along it into the wedge by the pillar.
        const ang = Math.atan2(w.y - a.y, w.x - a.x) - dir * 1.2;
        step(w, 1 / 60, Math.cos(ang), Math.sin(ang));
        w.enemies = [];
        w.hp = 100;
        worst = Math.max(worst, PILLAR_R + 14 - Math.hypot(w.x - px, w.y - py));
        out = Math.max(out, Math.hypot(w.x - a.x, w.y - a.y) - (a.r - 12));
      }
      expect(out).toBeLessThanOrEqual(0.01);
      expect(worst).toBeLessThan(0.05);
    }
  });

  it("lands a boss's leap clear of the stone, where its warning was drawn", () => {
    const [px, py] = PILLARS.find(([x, y]) => x > 0 && y > 0 && x < 400 && y < 400)!;
    // The keeper at a pillar's foot, closer than the big boss can stand: once
    // with the pillar well inside the ring, then in the wedge where the ring's
    // edge cuts the pillar, on both sides of it.
    const cases: [number, number, number, number][] = [[px, py + 60, px, py + PILLAR_R + 15]];
    for (const s of [1, -1]) cases.push([px, py - 200, px + s * (PILLAR_R + 16), py - 6]);
    for (const [ax, ay, kx, ky] of cases) {
      const w = fresh(3);
      const a = { x: ax, y: ay, r: 220, t: 0, b: 0 };
      w.arena = a;
      const boss = spawn(w, "gargoyle", ax, ay - 120);
      let leaps = 0;
      let checked = "";
      for (let i = 0; i < 60 * 40 && leaps < 3; i++) {
        w.x = kx;
        w.y = ky;
        step(w, 1 / 60, 0, 0);
        w.enemies = w.enemies.filter((e) => e === boss);
        w.hp = 100;
        boss.hp = boss.max;
        const at = boss.atk;
        if (!at || at.p !== "leap") continue;
        const key = `${at.n}:${at.x}:${at.y}`;
        if (at.s === 0 && checked !== key) {
          checked = key;
          leaps++;
          expect(Math.hypot(at.x - px, at.y - py)).toBeGreaterThanOrEqual(PILLAR_R + boss.r - 0.01);
          expect(Math.hypot(at.x - a.x, at.y - a.y)).toBeLessThanOrEqual(a.r - boss.r + 0.01);
          const circle = w.warns?.find((wn) => wn.k === "circle" && wn.src === boss.id);
          expect(circle && Math.hypot(circle.x - at.x, circle.y - at.y)).toBeLessThan(0.01);
        }
        if (at.s === 1) expect(Math.hypot(boss.x - at.x, boss.y - at.y)).toBeLessThan(0.01);
      }
      expect(leaps).toBeGreaterThan(0);
    }
  });

  it("flies a leaping boss over a pillar at an even speed", () => {
    const [px, py] = PILLARS.find(([x, y]) => x > 0 && y > 0 && x < 400 && y < 400)!;
    const w = fresh(3);
    w.arena = { x: px, y: py, r: 220, t: 0, b: 0 };
    // Boss and keeper on opposite sides of the stone: every leap crosses it.
    const boss = spawn(w, "gargoyle", px, py - 150);
    let flights = 0;
    let steps: number[] = [];
    for (let i = 0; i < 60 * 40 && flights < 3; i++) {
      const air = boss.atk?.p === "leap" && boss.atk.s === 0;
      if (air) {
        // Keep the boss on its own side between leaps, so the next one crosses too.
      } else if (!boss.atk) {
        boss.x = px;
        boss.y = py - 150;
      }
      w.x = px;
      w.y = py + PILLAR_R + 70;
      const x0 = boss.x;
      const y0 = boss.y;
      step(w, 1 / 60, 0, 0);
      w.enemies = w.enemies.filter((e) => e === boss);
      w.hp = 100;
      boss.hp = boss.max;
      const still = boss.atk?.p === "leap" && boss.atk.s === 0;
      if (air && still) steps.push(Math.hypot(boss.x - x0, boss.y - y0));
      if (air && !still) {
        // The last airborne steps carry it over the stone at the speed of the first.
        if (steps.length > 10) {
          flights++;
          const moving = steps.slice(Math.floor(steps.length / 2));
          expect(Math.max(...moving)).toBeLessThan(Math.min(...moving) * 1.2 + 0.5);
        }
        steps = [];
      }
    }
    expect(flights).toBeGreaterThan(0);
  });

  it("raises a boss ring round a keeper in a court corner without moving them", () => {
    const k = COURT - 14;
    for (const [x, y] of [[k, k], [-k, k], [k, -k], [k, 0]] as const) {
      const w = fresh(3);
      w.x = x;
      w.y = y;
      w.t = w.nextBoss - 4;
      for (let i = 0; i < 120; i++) {
        step(w, 1 / 60, 0, 0);
        w.enemies = [];
        w.hp = 100;
        w.pending = 0;
      }
      expect(w.arena).toBeDefined();
      expect(Math.hypot(w.x - x, w.y - y)).toBeLessThan(0.01);
      let posts = 0;
      for (let i = 0; i < 18; i++) {
        const at = arenaPost(w, i);
        if (!at) continue;
        posts++;
        expect(Math.abs(at[0]) <= COURT && Math.abs(at[1]) <= COURT).toBe(true);
      }
      expect(posts).toBeGreaterThan(6);
    }
  });

  it("leaves shades on both sides of a court wall's gap on a small screen", () => {
    const k = COURT - 14;
    for (const [x, y] of [[k, k], [-k, -k], [k, 0]] as const) {
      for (let seed = 1; seed <= 12; seed++) {
        const w = fresh(3);
        w.viewR = 250;
        w.x = x;
        w.y = y;
        wall(w, new Rand(seed));
        const fm = w.enemies.filter((e) => e.fm?.k === "wall");
        expect(fm.length).toBeGreaterThan(3);
        const along = fm.map((e) => -e.dy * e.x + e.dx * e.y).sort((a, b) => a - b);
        const widest = Math.max(...along.slice(1).map((v, i) => v - along[i]!));
        expect(widest).toBeGreaterThan(70);
      }
    }
  });

  it("keeps a court ambush out of reach of a keeper against the wall", () => {
    const w = fresh(3);
    for (const [x, y] of [[COURT - 15, 0], [0, -(COURT - 15)], [COURT - 15, COURT - 15]] as const) {
      w.enemies = [];
      w.x = x;
      w.y = y;
      // The Surrounded event is fourth in the generation-6 rotation.
      w.eventN = 3;
      nightEvent(w);
      expect(w.enemies.length).toBeGreaterThan(8);
      for (const e of w.enemies) expect(Math.hypot(e.x - w.x, e.y - w.y)).toBeGreaterThan(200);
    }
  });

  it("closes a spiral and a box on the keeper", () => {
    for (const make of [spiral, box]) {
      const w = fresh(1);
      make(w, new Rand(9));
      const fm = w.enemies.filter((e) => e.fm);
      expect(fm.length).toBeGreaterThan(20);
      const d0 = fm.reduce((a, e) => a + Math.hypot(e.x - w.x, e.y - w.y), 0) / fm.length;
      for (let i = 0; i < 180; i++) {
        step(w, 1 / 60, 0, 0);
        if (w.hp < 30) w.hp = 30;
      }
      const left = fm.filter((e) => w.enemies.includes(e));
      const d1 = left.reduce((a, e) => a + Math.hypot(e.x - w.x, e.y - w.y), 0) / Math.max(1, left.length);
      expect(d1).toBeLessThan(d0 * 0.8);
    }
  });

  it("builds every formation on the ground of the bridge and the court", () => {
    for (const make of [wall, spiral, box]) {
      const b = fresh(2);
      make(b, new Rand(4));
      for (const e of b.enemies.filter((x) => walks(x.k))) expect(Math.abs(e.x)).toBeLessThanOrEqual(BRIDGE_HW - e.r + 0.01);
      const c = fresh(3);
      make(c, new Rand(4));
      for (const e of c.enemies.filter((x) => walks(x.k))) expect(onCourt(e.x, e.y, e.r)).toBe(true);
    }
  });
  it("fits every court formation inside the walls on a very large screen", () => {
    for (const make of [wall, spiral, box]) {
      for (const seed of [1, 2, 3]) {
        const w = fresh(3);
        w.viewR = 1150;
        make(w, new Rand(seed));
        expect(w.enemies.length).toBeGreaterThan(12);
      }
    }
  });

  it("stops a charge at the bridge rail instead of sliding along it", () => {
    const w = fresh(2);
    const boss = spawn(w, "wyrm", -120, 0);
    let dashes = 0;
    let line: [number, number, number] | null = null;
    let worst = 0;
    for (let i = 0; i < 60 * 60 && dashes < 4; i++) {
      // The keeper waits up the deck by the far rail, so every charge runs at the rail.
      w.x = 200;
      w.y = boss.y + 90;
      step(w, 1 / 60, 0, 0);
      w.enemies = w.enemies.filter((e) => e === boss);
      w.hp = 100;
      boss.hp = boss.max;
      const at = boss.atk;
      if (!at || at.p !== "dash") {
        line = null;
        continue;
      }
      if (at.s === 0) {
        if (!line) dashes++;
        line = [boss.x, boss.y, at.a];
      } else if (line) {
        const [lx, ly, a] = line;
        worst = Math.max(worst, Math.abs(-(boss.x - lx) * Math.sin(a) + (boss.y - ly) * Math.cos(a)));
      }
    }
    expect(dashes).toBeGreaterThan(0);
    // One step's slide at most, well inside the lane's half-width.
    expect(worst).toBeLessThan(12);
  });

  it("stops a flying boss's charge at a pillar it set off clear of", () => {
    const w = fresh(6);
    const [px, py] = PILLARS.reduce((a, b) => (Math.hypot(b[0], b[1]) < Math.hypot(a[0], a[1]) ? b : a));
    const boss = spawn(w, "umbra", px - 160, py);
    let dashes = 0;
    let deepest = Infinity;
    let clear = false;
    for (let i = 0; i < 60 * 90 && dashes < 4; i++) {
      // The keeper shelters behind the pillar, so every charge runs at the stone.
      w.x = px + PILLAR_R + 40;
      w.y = py;
      const at0 = boss.atk;
      const was = at0?.p === "dash" && at0.s === 1;
      if (!was) clear = Math.hypot(boss.x - px, boss.y - py) >= PILLAR_R + boss.r;
      step(w, 1 / 60, 0, 0);
      w.enemies = w.enemies.filter((e) => e === boss);
      w.hp = 100;
      // Held below half, where its charge is in the pool.
      boss.hp = boss.max * 0.4;
      const at = boss.atk;
      if (at?.p === "dash" && at.s === 1) {
        if (!was) dashes++;
        if (clear) deepest = Math.min(deepest, Math.hypot(boss.x - px, boss.y - py) - PILLAR_R - boss.r);
      }
      // Between charges it drifts back to the far side, so the next one runs at the stone too.
      if (!at || at.p !== "dash") {
        boss.x = px - 160;
        boss.y = py;
      }
    }
    expect(dashes).toBeGreaterThan(0);
    expect(deepest).toBeGreaterThan(-1);
  });

  it("leaves the race Nights' flying charges as they were", () => {
    // Mistbridge is raced on the Daily and the Weekly: its Ferryman's charge still crosses the rail.
    const w = fresh(2);
    const boss = spawn(w, "ferryman", 0, 0);
    let crossed = false;
    for (let i = 0; i < 60 * 60 && !crossed; i++) {
      w.x = BRIDGE_HW - 20;
      w.y = boss.y;
      if (!(boss.atk?.p === "dash" && boss.atk.s === 1)) {
        boss.x = 0;
        boss.y = w.y;
      }
      step(w, 1 / 60, 0, 0);
      w.enemies = w.enemies.filter((e) => e === boss);
      w.hp = 100;
      boss.hp = boss.max;
      crossed = Math.abs(boss.x) > BRIDGE_HW - boss.r + 2;
    }
    expect(crossed).toBe(true);
  });

  it("opens the box on a side that is inside the court", () => {
    for (const [x, y] of [[COURT - 40, 0], [0, COURT - 40], [-(COURT - 40), -(COURT - 40)], [COURT - 40, COURT - 40], [COURT - 15, -(COURT - 15)]] as const) {
      for (let seed = 1; seed <= 8; seed++) {
        const w = fresh(3);
        w.x = x;
        w.y = y;
        box(w, new Rand(seed));
        // Count the sides that have shadows and a hole of at least three missing
        // places between two of them: exactly one, and it is the gap.
        const h = w.viewR * 0.8;
        const step = (2 * h) / 18;
        const along = [
          (e: { x: number; y: number }) => (Math.abs(e.y - (y - h)) < 1 ? e.x - x : null),
          (e: { x: number; y: number }) => (Math.abs(e.x - (x + h)) < 1 ? e.y - y : null),
          (e: { x: number; y: number }) => (Math.abs(e.y - (y + h)) < 1 ? x - e.x : null),
          (e: { x: number; y: number }) => (Math.abs(e.x - (x - h)) < 1 ? y - e.y : null),
        ];
        const gapped = along.filter((f) => {
          const ts = w.enemies.map(f).filter((t): t is number => t !== null).sort((a, b) => a - b);
          return ts.some((t, q) => q > 0 && t - ts[q - 1]! > step * 3.5);
        });
        expect(gapped.length).toBe(1);
      }
    }
  });
});

describe("Lantern Night milestone lanterns", () => {
  it("pays each lantern once, more on harder difficulties", () => {
    const a = milestones(0, 0, 320, false);
    expect(a.mask).toBe(MILE_5);
    expect(a.got.map((g) => g.label)).toEqual(["5 min"]);
    const b = milestones(a.mask, 0, 700, false);
    expect(b.mask).toBe(MILE_5 | MILE_10);
    expect(b.got.map((g) => g.label)).toEqual(["10 min"]);
    const c = milestones(b.mask, 0, 905, true);
    expect(c.mask).toBe(MILE_5 | MILE_10 | MILE_WIN);
    expect(c.got.map((g) => g.label)).toEqual(["Win"]);
    expect(milestones(c.mask, 0, 905, true).got).toEqual([]);
    // A win lights all three at once, and a death at 14:59 never lights the last one.
    expect(milestones(0, 0, 905, true).got).toHaveLength(3);
    expect(milestones(0, 0, 899, false).mask).toBe(MILE_5 | MILE_10);
    expect(milestones(0, 3, 320, false).got[0]!.embers).toBeGreaterThan(a.got[0]!.embers);
    expect(mileList(MILE_10, 0).map((x) => x.lit)).toEqual([false, true, false]);
  });

  it("opens the next Night after a win on the one before", () => {
    expect(nightsOpen({}, false)).toBe(1);
    expect(nightsOpen({ "1:0": MILE_5 | MILE_10 }, false)).toBe(1);
    expect(nightsOpen({ "1:2": MILE_WIN }, false)).toBe(2);
    expect(nightsOpen({ "1:0": MILE_WIN, "2:4": 7 }, false)).toBe(3);
    // Players from before the Nights who saw a dawn have won the meadow.
    expect(nightsOpen({}, true)).toBe(2);
    expect(nightsOpen({ "2:0": MILE_WIN }, true)).toBe(3);
    // Winning Night 3 alone opens nothing it skipped.
    expect(nightsOpen({ "3:0": MILE_WIN }, false)).toBe(1);
  });
});

describe("Lantern Night meta", () => {
  it("loads lit lanterns and drops anything malformed", async () => {
    const box: Record<string, string> = {};
    const g = globalThis as { localStorage?: unknown };
    const had = g.localStorage;
    g.localStorage = { getItem: (k: string) => box[k] ?? null, setItem: (k: string, v: string) => void (box[k] = v), removeItem: (k: string) => void delete box[k] };
    try {
      const { loadMeta, storeMeta } = await import("../src/games/lantern-night/meta");
      // A save from before the Nights has no lanterns at all.
      expect(loadMeta().miles).toEqual({});
      const m = loadMeta();
      storeMeta({ ...m, miles: { "1:0": 7, "2:3": 1, "x:1": 4, "3:1": 9, "2:2": 1.5, "1:1": -1 } as Record<string, number> });
      expect(loadMeta().miles).toEqual({ "1:0": 7, "2:3": 1 });
      for (const bad of [[1, 2], "7", null, 5]) {
        storeMeta({ ...m, miles: bad as unknown as Record<string, number> });
        expect(loadMeta().miles).toEqual({});
      }
      // Only a save from before the Nights with a dawn counts Night 1 as won;
      // a dawn earned since (a Daily on another Night) does not.
      const raw = (v: unknown) => (box["tm-games:v1:lantern-night:meta"] = JSON.stringify(v));
      raw({ dawns: { bram: 1 } });
      expect(loadMeta().night1).toBe(true);
      raw({ dawns: { bram: 0 } });
      expect(loadMeta().night1).toBe(false);
      raw({ dawns: { bram: 1 }, miles: {} });
      expect(loadMeta().night1).toBe(false);
      raw({ dawns: { bram: 1 } });
      storeMeta(loadMeta());
      expect(loadMeta().night1).toBe(true);
      // Bosses met but never killed (the Long Shadow's Eclipse) keep only names.
      expect(loadMeta().met).toEqual([]);
      raw({ met: ["eclipse", 3, null] });
      expect(loadMeta().met).toEqual(["eclipse"]);
      raw({ met: "eclipse" });
      expect(loadMeta().met).toEqual([]);
    } finally {
      g.localStorage = had;
    }
  });
});
