import { describe, expect, it } from "vitest";
import { newWorld, snapshot, statsOf, step, type World } from "../src/games/lantern-night/sim";
import { hurt } from "../src/games/lantern-night/combat";
import { spawn } from "../src/games/lantern-night/spawn";
import { skillReady } from "../src/games/lantern-night/skills";
import { shoot } from "../src/games/lantern-night/weapons";
import { CALL, GROW, SKILLS, SKILL_MAX, SUN, VAULT, WARD, newSkill, skillCd, skillLevel, skillOf, skillPow, winsToNext } from "../src/games/lantern-night/skill-data";
import { KEEPERS } from "../src/games/lantern-night/content";

const DT = 1 / 60;

/** A generation 5 night with the skill ready to cast. */
function ready(keeper: World["keeper"], lv = 1): World {
  const w = newWorld("dusk", keeper, 0, 99, {}, 5, lv);
  w.sk!.cd = 0;
  return w;
}

function cast(w: World, mx = 0, my = 0): void {
  w.sk!.want = true;
  step(w, DT, mx, my);
}

function run(w: World, seconds: number, mx = 0, my = 0): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) step(w, DT, mx, my);
}

describe("Lantern skill levels", () => {
  it("levels up with wins and stops at the top", () => {
    expect([0, 1, 2, 3, 5, 6, 9, 10, 40].map(skillLevel)).toEqual([1, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect([0, 1, 2, 3, 6, 10].map(winsToNext)).toEqual([1, 2, 1, 3, 4, 0]);
    expect(skillLevel(1e9)).toBe(SKILL_MAX);
  });

  it("gets stronger and faster with each level", () => {
    const d = SKILLS.sunburst;
    for (let l = 2; l <= SKILL_MAX; l++) {
      expect(skillPow(l)).toBeGreaterThan(skillPow(l - 1));
      expect(skillCd(d, l)).toBeLessThan(skillCd(d, l - 1));
    }
    // Levels outside the range are clamped, so a bad save cannot make a free skill.
    expect(skillCd(d, 99)).toBe(skillCd(d, SKILL_MAX));
    expect(skillCd(d, -3)).toBe(d.cd);
  });

  it("gives every keeper one skill with text at every level", () => {
    for (const k of KEEPERS) {
      const s = skillOf(k.id);
      expect(s.keeper).toBe(k.id);
      for (let l = 1; l <= SKILL_MAX; l++) expect(s.text(l)).toMatch(/\.$/);
    }
  });

  it("is absent before generation 5 and starts half charged", () => {
    expect(newWorld("dusk", "wren", 0, 1, {}, 4).sk).toBeUndefined();
    const w = newWorld("dusk", "wren", 0, 1, {}, 5, 3);
    expect(w.sk!.lv).toBe(3);
    expect(w.sk!.cd).toBeCloseTo(skillCd(SKILLS.sunburst, 3) / 2);
    expect(newSkill("wren", 77).lv).toBe(SKILL_MAX);
    expect(newSkill("wren", Number.NaN).lv).toBe(1);
  });
});

describe("Lantern skill casts", () => {
  it("ignores a press while cooling down, and ticks back to ready", () => {
    const w = newWorld("dusk", "wren", 0, 99, {}, 5);
    expect(skillReady(w)).toBe(false);
    cast(w);
    expect(w.sk!.n).toBe(0);
    expect(w.sk!.want).toBe(false);
    run(w, w.sk!.cd + 0.05);
    expect(skillReady(w)).toBe(true);
  });

  it("Sunburst hits and throws back nearby shadows, then widens the light", () => {
    const w = ready("wren");
    step(w, DT, 0, 0);
    const e = spawn(w, "shade", 80, 0);
    const hp = e.hp;
    const area = statsOf(w).area;
    cast(w);
    expect(w.sk!.n).toBe(1);
    expect(w.sk!.cd).toBeCloseTo(skillCd(SKILLS.sunburst, 1));
    expect(w.rings.some((r) => r.k === "skill" && r.dmg > 0)).toBe(true);
    expect(statsOf(w).area).toBeCloseTo(area * SUN.area);
    run(w, 0.3);
    expect(e.hp < hp || e.hp <= 0).toBe(true);
    if (e.hp > 0) expect(e.x).toBeGreaterThan(80);
    run(w, SUN.buff + 0.2);
    expect(statsOf(w).area).toBeCloseTo(area);
  });

  it("Vault leaps the keeper forward untouchable and looses arrows on landing", () => {
    const w = ready("oren", 2);
    step(w, DT, 1, 0);
    const x0 = w.x;
    const shots = w.shots.length;
    cast(w, 0, 0);
    expect(w.sk!.dash).toBeGreaterThan(0);
    const hp = w.hp;
    hurt(w, 40, null);
    expect(w.hp).toBe(hp);
    run(w, VAULT.time + DT);
    expect(w.x - x0).toBeGreaterThan(VAULT.dist * 0.95);
    expect(w.x - x0).toBeLessThan(VAULT.dist * 1.1);
    expect(w.shots.filter((s) => s.k === "arrow").length).toBeGreaterThanOrEqual(shots + VAULT.arrows + 2);
    // Still safe a moment after landing, then the cover ends.
    run(w, VAULT.safe);
    hurt(w, 40, null);
    expect(w.hp).toBeLessThan(hp);
  });

  it("Vault cannot leave a boss arena", () => {
    const w = ready("oren");
    step(w, DT, 1, 0);
    w.arena = { x: 0, y: 0, r: 200, t: 0, b: 0 };
    w.x = 120;
    w.y = 0;
    cast(w);
    run(w, VAULT.time + 0.1);
    expect(Math.hypot(w.x, w.y)).toBeLessThanOrEqual(200);
  });

  it("Bell Ward blocks every hit for its time and pushes shadows away", () => {
    const w = ready("bram");
    step(w, DT, 0, 0);
    const e = spawn(w, "shade", 40, 0);
    cast(w);
    const hp = w.hp;
    for (let i = 0; i < 5; i++) {
      hurt(w, 30, null);
      step(w, DT, 0, 0);
    }
    expect(w.hp).toBeGreaterThanOrEqual(hp);
    run(w, 0.3);
    if (e.hp > 0) expect(e.x).toBeGreaterThan(40);
    run(w, WARD.time * skillPow(1));
    expect(w.sk!.safe).toBe(0);
    hurt(w, 30, null);
    expect(w.hp).toBeLessThan(hp);
  });

  it("Bell Ward's wave never reaches past its stated range", () => {
    const w = ready("bram");
    step(w, DT, 0, 0);
    const reach = WARD.r * statsOf(w).area;
    // Held in place, one shadow just inside the reach and one just past it.
    const inside = spawn(w, "shade", 0, 0);
    inside.x = w.x - (reach + inside.r - 3);
    inside.y = w.y;
    const outside = spawn(w, "shade", 0, 0);
    outside.x = w.x + reach + outside.r + 3;
    outside.y = w.y;
    inside.root = outside.root = 10;
    const hp = [inside.hp, outside.hp];
    cast(w);
    run(w, 0.5);
    expect(inside.hp).toBeLessThan(hp[0]!);
    expect(outside.hp).toBe(hp[1]);
  });

  it("Overgrowth heals and roots the shadows around the keeper", () => {
    const w = ready("ivy");
    step(w, DT, 0, 0);
    const max = statsOf(w).maxHp;
    w.hp = max * 0.3;
    const e = spawn(w, "brute", 150, 0);
    e.hp = e.max = 1e6;
    cast(w);
    // Within one frame of regeneration.
    expect(w.hp).toBeCloseTo(max * (0.3 + GROW.heal), 1);
    expect(e.root).toBeCloseTo(GROW.root - DT, 1);
    const x = e.x;
    run(w, GROW.root * 0.8);
    expect(Math.abs(e.x - x)).toBeLessThan(6);
    run(w, GROW.root);
    expect(e.x).toBeLessThan(x - 10);
  });

  it("Firefly Call pulls every crystal, sends out fireflies and speeds the keeper", () => {
    const w = ready("sable", 3);
    step(w, DT, 0, 0);
    w.gems.push({ x: 900, y: 0, v: 1, pull: false }, { x: -700, y: 400, v: 3, pull: false });
    const speed = statsOf(w).speed;
    const flies = w.shots.filter((s) => s.k === "fly").length;
    cast(w);
    expect(w.gems.every((g) => g.pull)).toBe(true);
    expect(w.shots.filter((s) => s.k === "fly").length).toBeGreaterThanOrEqual(flies + CALL.flies + 6);
    expect(statsOf(w).speed).toBeCloseTo(speed * CALL.speed);
  });

  it("keeps a damaging wave through a save, and Firefly Call's swarm on a crowded field", () => {
    const w = ready("wren");
    step(w, DT, 0, 0);
    cast(w);
    const saved = JSON.parse(JSON.stringify(snapshot(w))) as World;
    expect(saved.rings.filter((r) => r.k === "skill").length).toBe(1);
    // The Vault's landing arrows stay too; the keeper's own auto-fire does not.
    const o = ready("oren");
    step(o, DT, 1, 0);
    cast(o, 1, 0);
    run(o, VAULT.time + DT, 1, 0);
    const kept = JSON.parse(JSON.stringify(snapshot(o))) as World;
    expect(kept.shots.length).toBeGreaterThanOrEqual(VAULT.arrows + 1);
    expect(kept.shots.every((x) => x.skill)).toBe(true);
    const s = ready("sable");
    step(s, DT, 0, 0);
    for (let i = 0; i < 420; i++) shoot(s, "arrow", 0, 0, 0, 99, 0, 1, 5000, 5000);
    const before = s.shots.length;
    cast(s);
    expect(s.shots.filter((x) => x.k === "fly").length).toBeGreaterThanOrEqual(CALL.flies);
    expect(s.shots.length).toBeGreaterThan(before - 5);
  });

  it("keeps the night's rolls the same through a reload, however many particles were up", () => {
    const a = ready("bram");
    step(a, DT, 0, 0);
    // A save drops the particles: a full buffer on one side, none on the other.
    while (a.fx.length < 260) a.fx.push({ x: 0, y: 0, vx: 0, vy: 0, life: 9, color: "#fff", size: 1 });
    const b = JSON.parse(JSON.stringify(snapshot(a))) as World;
    expect(b.fx.length).toBe(0);
    cast(a);
    cast(b);
    expect(b.fx.length).toBeGreaterThan(0);
    expect(b.rs).toBe(a.rs);
  });

  it("finishes a Vault leap after a save in the middle of it", () => {
    const a = ready("oren");
    step(a, DT, 0, 1);
    cast(a, 0, 0);
    run(a, 0.05);
    const left = a.sk!.dash;
    expect(left).toBeGreaterThan(0);
    const b = JSON.parse(JSON.stringify(snapshot(a))) as World;
    const c = JSON.parse(JSON.stringify(snapshot(a))) as World;
    const y = b.y;
    // Standing still: every step of the move after the reload is the leap's.
    run(b, left + DT);
    expect(b.sk!.dash).toBe(0);
    expect(b.y - y).toBeCloseTo((VAULT.dist / VAULT.time) * left, 0);
    expect(b.shots.filter((x) => x.skill && x.k === "arrow").length).toBe(VAULT.arrows + 1);
    // And the reloaded night plays on the same from both copies.
    run(b, 2, 0.3, 1);
    run(c, left + DT);
    run(c, 2, 0.3, 1);
    expect(JSON.stringify(b)).toBe(JSON.stringify(c));
  });
});
