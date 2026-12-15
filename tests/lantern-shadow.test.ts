import { describe, expect, it } from "vitest";
import { ARSENAL_GEN } from "../src/games/lantern-night/content";
import { K, openChest, snapshot, statsOf, step, type World } from "../src/games/lantern-night/sim";
import { CHARMS, WEAPON_MAX, offerPool } from "../src/games/lantern-night/content";
import { runGold, runScore } from "../src/games/lantern-night/score";
import { unlockFeats, type Meta } from "../src/games/lantern-night/meta";
import { spawn } from "../src/games/lantern-night/spawn";
import { RACE_VIEW, draftBanned, raceView, withRng } from "../src/games/lantern-night/world";
import { SHADOW_CHESTS, SHADOW_EVERY, SHADOW_MOON, SHADOW_OPEN, SHADOW_PICKS, SHADOW_RAGE, SHADOW_TIME, newShadow, shadowDraftFill, shadowGold } from "../src/games/lantern-night/shadow";

/** A Long Shadow whose keeper cannot die, stepped like the browser loop with every owed pick taken as a no-op. */
function shadow(): World {
  const w = newShadow("wren", 7, {}, ARSENAL_GEN, 1);
  w.viewR = RACE_VIEW;
  w.view = raceView();
  return w;
}

function hold(w: World): void {
  w.hp = 1e9;
}

function run(w: World, until: number, onStep?: (w: World) => void): void {
  while (!w.over && !w.dead && w.t < until) {
    hold(w);
    step(w, 1 / 30, 0, 0);
    onStep?.(w);
  }
}

const boss = (w: World) => w.enemies.find((e) => e.boss)!;

describe("Long Shadow", () => {
  it("starts in a raised ring with the Eclipse, the opening picks and no props or coins", () => {
    const w = shadow();
    expect(w.mode).toBe("shadow");
    expect(w.moon).toBe(SHADOW_MOON);
    expect(w.arena).toBeTruthy();
    expect(boss(w).k).toBe("eclipse");
    expect(w.pending).toBe(SHADOW_OPEN);
    expect(w.level).toBe(1 + SHADOW_OPEN);
    expect(w.props).toBeUndefined();
    expect(w.coins).toBeUndefined();
    expect(w.dmg).toBe(0);
  });

  it("scores damage to the boss without lowering its health", () => {
    const w = shadow();
    const e = boss(w);
    run(w, 20);
    expect(w.dmg).toBeGreaterThan(0);
    expect(e.hp).toBe(e.max);
    expect(w.enemies.includes(e)).toBe(true);
  });

  it("hands out every pick on the clock and ends at three minutes", () => {
    const w = shadow();
    let picks = w.pending;
    let ups = 0;
    let timeup = 0;
    run(w, SHADOW_TIME + 5, (w) => {
      for (const ev of w.ev) {
        if (ev.t === "level") ups++;
        if (ev.t === "timeup") timeup++;
      }
      picks += w.ev.filter((ev) => ev.t === "level").length;
      w.ev = [];
    });
    expect(w.over).toBe(true);
    expect(w.t).toBe(SHADOW_TIME);
    expect(timeup).toBe(1);
    expect(picks).toBe(SHADOW_PICKS);
    expect(ups).toBe(SHADOW_PICKS - SHADOW_OPEN);
    expect(w.level).toBe(1 + SHADOW_PICKS);
    expect(shadowDraftFill(w)).toBe(1);
    // Nothing moves once the time is up.
    const t = w.t;
    step(w, 1 / 30, 1, 0);
    expect(w.t).toBe(t);
  });

  it("fills the draft bar toward the next pick", () => {
    const w = shadow();
    expect(shadowDraftFill(w)).toBe(0);
    run(w, SHADOW_EVERY / 2);
    expect(shadowDraftFill(w)).toBeGreaterThan(0.4);
    expect(shadowDraftFill(w)).toBeLessThan(0.6);
  });

  it("sheds a big chest at each mark and enrages halfway", () => {
    const w = shadow();
    // Shed chests on the ground, plus any the keeper has already opened.
    const chests = () => w.items.filter((it) => it.k === "chest" && it.big).length + w.chests;
    run(w, SHADOW_CHESTS[0]! - 0.1);
    expect(chests()).toBe(0);
    run(w, SHADOW_CHESTS[0]! + 0.1);
    expect(chests()).toBe(1);
    // It lands across the ring from the keeper, not at its feet.
    const c = w.items.find((it) => it.k === "chest")!;
    expect(Math.hypot(c.x - w.x, c.y - w.y)).toBeGreaterThan(60);
    expect(boss(w).ph).not.toBe(2);
    run(w, SHADOW_RAGE + 0.1);
    expect(boss(w).ph).toBe(2);
    run(w, SHADOW_CHESTS[1]! + 0.1);
    expect(chests()).toBe(2);
    expect(w.shed).toBe(2);
  });

  it("spawns no crowd, and the boss's summons drop no XP", () => {
    const w = shadow();
    const s = withRng(w, () => spawn(w, "shade", w.x + 30, w.y));
    s.hp = 0.01;
    let kills = 0;
    run(w, 40, (w) => {
      kills = w.kills;
      w.ev = [];
    });
    expect(kills).toBeGreaterThan(0);
    expect(w.gems.length).toBe(0);
    // Only the Eclipse and its shades ever stand in the ring.
    expect(w.enemies.every((e) => e.boss || e.k === "shade")).toBe(true);
  });

  it("survives a save and resumes on the same clock", () => {
    const w = shadow();
    run(w, 70);
    const back = JSON.parse(JSON.stringify(snapshot(w))) as World;
    expect(back.mode).toBe("shadow");
    expect(back.dmg).toBe(w.dmg);
    expect(back.draft).toBe(w.draft);
    expect(back.shed).toBe(w.shed);
    run(w, 75);
    run(back, 75);
    expect(back.dmg).toBe(w.dmg);
    expect(back.level).toBe(w.level);
  });

  it("pays gold by the damage dealt", () => {
    expect(shadowGold(0)).toBe(1);
    expect(shadowGold(24000)).toBe(30);
  });
  it("scores damage everywhere it is shown, and a maxed chest heals instead of paying score", () => {
    const w = shadow();
    w.dmg = 24000.7;
    w.gold = 99999;
    w.coins = 2;
    expect(runScore(w)).toBe(24000);
    expect(runGold(w)).toBe(shadowGold(24000) + 2);
    for (const big of [false, true]) {
      w.weapons = { flare: WEAPON_MAX };
      w.charms = {};
      w.awake = ["flare"];
      w.gold = 0;
      w.hp = 1;
      w.ev = [];
      K.st = statsOf(w);
      withRng(w, () => openChest(w, big));
      const e = w.ev.find((x) => x.t === "chest");
      if (!e || e.t !== "chest") throw new Error("no chest event");
      expect(w.gold).toBe(0);
      expect(e.prizes.some((p) => p.k === "gold")).toBe(false);
      expect(e.text).not.toMatch(/Score/);
      expect(w.hp).toBe(K.st.maxHp);
    }
  });
  it("keeps everything in flight across a save, the Eclipse's orbs included", () => {
    const w = shadow();
    w.weapons = { arrows: 3, flare: 2 };
    run(w, 200, (x) => x.shots.some((o) => o.k === "orb") && x.shots.some((o) => o.k !== "orb") && (x.over = true));
    w.over = undefined;
    expect(w.shots.some((o) => o.k === "orb")).toBe(true);
    const back = JSON.parse(JSON.stringify(snapshot(w))) as World;
    expect(back.shots).toHaveLength(w.shots.length);
    expect(back.rings).toHaveLength(w.rings.length);
    // Played on without the cheat heal, both copies take the same hits and deal the same damage.
    w.hp = back.hp = 5000;
    for (let i = 0; i < 300; i++) {
      step(w, 1 / 30, 0, 0);
      step(back, 1 / 30, 0, 0);
    }
    expect(back.hp).toBe(w.hp);
    expect(back.dmg).toBe(w.dmg);
  });

  it("heals a chest to the cap its own Warm Heart rank raised", () => {
    const w = shadow();
    w.weapons = { flare: WEAPON_MAX };
    // One Warm Heart rank left, so a boss chest ranks it up and has slots to spare.
    w.charms = { heart: CHARMS.find((c) => c.id === "heart")!.max - 1 };
    w.awake = ["flare"];
    w.hp = 1;
    w.ev = [];
    K.st = statsOf(w);
    const before = K.st.maxHp;
    withRng(w, () => openChest(w, true));
    const e = w.ev.find((x) => x.t === "chest");
    if (!e || e.t !== "chest") throw new Error("no chest event");
    expect(e.prizes.some((p) => p.k === "heal")).toBe(true);
    expect(statsOf(w).maxHp).toBeGreaterThan(before);
    expect(w.hp).toBe(statsOf(w).maxHp);
  });

  it("drops no magnets, and a flawless three minutes earns No Hit", () => {
    const w = shadow();
    run(w, SHADOW_TIME + 1);
    expect(w.items.some((i) => i.k === "magnet")).toBe(false);
    w.firstHurt = -1;
    expect(unlockFeats({ feats: [], dawns: {} } as unknown as Meta, w)).toContain("untouched");
  });
  it("keeps a Falling Star on its way across a save", () => {
    const w = shadow();
    w.strikes.push({ x: 0, y: -100, t: 0.4, r: 40, dmg: 30 });
    const back = JSON.parse(JSON.stringify(snapshot(w))) as World;
    expect(back.strikes).toHaveLength(1);
    w.mode = "dusk";
    expect(snapshot(w).strikes).toHaveLength(0);
  });

  it("offers Moth Lure only at rank 1, in drafts and chests", () => {
    const w = shadow();
    expect(draftBanned(w)).not.toContain("moth");
    w.charms = { moth: 1 };
    const ids = offerPool(w.weapons, w.charms, w.awake, w.limit, draftBanned(w), w.gen).map((o) => (o.t === "charm" ? o.id : ""));
    expect(ids).not.toContain("moth");
    w.weapons = { flare: WEAPON_MAX };
    w.awake = ["flare"];
    w.ev = [];
    K.st = statsOf(w);
    withRng(w, () => openChest(w, true));
    expect(w.charms.moth).toBe(1);
  });
});
