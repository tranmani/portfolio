import { describe, expect, it } from "vitest";
import { newWorld } from "../src/games/lantern-night/sim";
import { weaponNow } from "../src/games/lantern-night/world";
import {
  ENEMIES,
  TOUGH_GEN,
  toughHp,
} from "../src/games/lantern-night/content";
import { RULES_NOW } from "../src/games/lantern-night/rules";
import { TOUGH_SLOT_GEN, saveSlots } from "../src/games/lantern-night/run-tabs";
import { spawn } from "../src/games/lantern-night/spawn";
import {
  BEAM_SOFT,
  beamCapNote,
  beamPace,
  beamReach,
  fireArsenal,
  stepBeams,
} from "../src/games/lantern-night/arsenal";
import { treasureMoth } from "../src/games/lantern-night/omens";
import { buildGrid } from "../src/games/lantern-night/grid";

describe("Lantern Night rules generation 13", () => {
  it("is the newest generation, and its runs save to slots older pages never read", () => {
    expect(RULES_NOW).toBe(TOUGH_GEN);
    expect(TOUGH_SLOT_GEN).toBe(TOUGH_GEN);
    const { all, of } = saveSlots("lantern-night");
    expect(of("dusk", 1, 13)).toBe("save-g13:lantern-night");
    expect(of("dusk", 4, 13)).toBe("save-g13-late:lantern-night");
    expect(of("endless", 1, 13)).toBe("save-g13:lantern-night");
    expect(of("dusk", 1, 12)).toBe("save-g12:lantern-night");
    expect(all).toContain("save-g13:lantern-night");
    expect(all).toContain("save-g13-late:lantern-night");
    expect(new Set(all).size).toBe(all.length);
  });

  it("gives shadows 40% more health at the start, fading to 25% by minute 6", () => {
    expect(toughHp(0)).toBeCloseTo(1.4);
    expect(toughHp(180)).toBeCloseTo(1.325);
    expect(toughHp(360)).toBeCloseTo(1.25);
    expect(toughHp(1200)).toBeCloseTo(1.25);
  });

  it("spawns tougher shadows than generation 12, and bosses as tough as before", () => {
    const hp = (gen: number, k: "shade" | "moth") => {
      const w = newWorld("dusk", "wren", 0, 5, {}, gen);
      return spawn(w, k, w.x + 100, w.y).max;
    };
    expect(hp(13, "shade")).toBeCloseTo(
      hp(12, "shade") * toughHp(newWorld("dusk", "wren", 0, 5, {}, 13).t),
    );
    expect(hp(13, "shade")).toBeGreaterThan(ENEMIES.shade.hp * 1.35);
    expect(hp(13, "moth")).toBe(hp(12, "moth"));
  });

  it("keeps a big-Area Moon Cross short enough to see past, and its volleys from stacking", () => {
    expect(beamReach(170)).toBe(170);
    expect(beamReach(BEAM_SOFT)).toBe(BEAM_SOFT);
    expect(beamReach(BEAM_SOFT + 300)).toBe(BEAM_SOFT + 75);
    const fire = (gen: number) => {
      const w = newWorld("dusk", "wren", 0, 5, {}, gen);
      w.weapons = { beam: 8 };
      w.awake = ["beam"];
      w.charms = { glass: 5, clock: 5 };
      const s = weaponNow(w, "beam");
      fireArsenal(w, "beam", s, true);
      return { s, beams: w.beams ?? [] };
    };
    const old = fire(12);
    const now = fire(13);
    expect(old.beams[0]!.len).toBeCloseTo(old.s.area);
    expect(old.beams[0]!.life).toBeGreaterThan(old.s.cd);
    expect(now.beams.length).toBe(old.beams.length);
    expect(now.beams[0]!.len).toBeCloseTo(beamReach(now.s.area));
    expect(now.beams[0]!.len).toBeLessThan(old.beams[0]!.len);
    for (const b of now.beams) expect(b.life).toBeLessThanOrEqual(now.s.cd);
  });

  it("never lets a shorter cooldown lower a Moonbeam's damage per second", () => {
    // Count the ticks the real beam step fires, as the simulation runs it.
    const ticks = (life: number) => {
      const w = newWorld("dusk", "wren", 0, 5, {}, 13);
      const [, every] = beamPace(life, 1);
      buildGrid(w);
      w.beams = [{ a: 0, len: 10, wd: 2, dmg: 1, life, tick: 0, every }];
      let n = 0;
      for (let i = 0; i < 600 && w.beams?.length; i++) {
        const before = w.beams[0]!.tick;
        stepBeams(w, 1 / 60);
        if ((w.beams[0]?.tick ?? before) > before) n++;
      }
      return n;
    };
    let last = 0;
    for (let cd = 2; cd >= 0.4; cd -= 0.01) {
      const life = Math.min(1.5, cd);
      const [dmg] = beamPace(life, 10);
      const n = ticks(life);
      expect(n).toBe(Math.max(1, Math.round(life / 0.2 + 0.5)));
      const dps = (dmg * n) / cd;
      expect(dps).toBeGreaterThanOrEqual(last - 1e-9);
      last = dps;
    }
  });

  it("tells a Moonbeam card what a capped Length or Duration really adds", () => {
    const run = (
      gen: number,
      level: number,
      charms: Record<string, number>,
    ) => {
      const w = newWorld("dusk", "wren", 0, 5, {}, gen);
      w.weapons = { beam: level - 1 };
      w.charms = charms;
      return beamCapNote(w, { t: "weapon", id: "beam", level });
    };
    // Level 3 adds Duration; with a short cooldown a beam ends at the next volley instead.
    expect(run(13, 3, { clock: 5, oil: 5 })).toContain("next volley");
    expect(run(12, 3, { clock: 5, oil: 5 })).toBe("");
    // A big Area pushes the reach past the soft cap.
    expect(run(13, 8, { glass: 5 })).toContain("Past the length cap");
    expect(run(13, 2, {})).toBe("");
  });

  it("gives a treasure moth the tougher health too", () => {
    const moth = (gen: number) => {
      const w = newWorld("dusk", "wren", 0, 5, {}, gen);
      w.t = 60;
      treasureMoth(w);
      return w.enemies[w.enemies.length - 1]!.max;
    };
    expect(moth(13) / moth(12)).toBeCloseTo(toughHp(60));
  });
});
