import { describe, expect, it } from "vitest";
import { tierText } from "../src/games/merge-isle/endgame";
import { AWAY_SHARE, BOOST_SECONDS, CLOUD_SECONDS, awayShare, catchGull, crateEvery, fx, incomeMult, newGame, orderCoins, sailPearls, validGame } from "../src/games/merge-isle/rules";
import type { Game } from "../src/games/merge-isle/state";
import {
  CURIO_COUNT,
  CURIO_MAX,
  CURIOS,
  LENGTHS,
  PER_SET,
  SURE_NEW,
  boatHome,
  canSail,
  curioMult,
  setDone,
  setOwned,
  startVoyage,
  unload,
  validVoyage,
  voyageLeft,
} from "../src/games/merge-isle/voyage";

const T0 = Date.parse("2026-12-16T09:00:00Z");
const MIN = 60_000;

function fresh(idx = 0): Game {
  const g = newGame("run", 11, T0);
  g.isle.idx = idx;
  fx.length = 0;
  return g;
}

/** Gives every curio of a set one copy. */
function fillSet(g: Game, set: number): void {
  g.curios = Array.from({ length: CURIO_COUNT }, (_, k) => g.curios?.[k] ?? 0);
  for (let r = 0; r < PER_SET; r++) g.curios[set * PER_SET + r] = Math.max(1, g.curios[set * PER_SET + r]!);
}

describe("merge isle voyages", () => {
  it("sails only to islands reached, one voyage at a time", () => {
    const g = fresh(2);
    expect(canSail(g, 3)).toBe(false);
    expect(startVoyage(g, 3, 0, T0)).toBe(false);
    expect(startVoyage(g, 2, 0, T0)).toBe(true);
    expect(canSail(g, 1)).toBe(false);
    expect(startVoyage(g, 1, 0, T0)).toBe(false);
  });

  it("keeps sailing on the wall clock and docks at the end", () => {
    const g = fresh();
    startVoyage(g, 0, 1, T0);
    expect(boatHome(g, T0 + 239 * MIN)).toBe(false);
    expect(unload(g, T0 + 239 * MIN)).toBeNull();
    expect(voyageLeft(g.voyage!, T0 + 200 * MIN)).toBe(40 * MIN);
    expect(boatHome(g, T0 + 240 * MIN)).toBe(true);
  });

  it("keeps the boat at sea when the clock is moved back", () => {
    const g = fresh();
    startVoyage(g, 0, 0, T0);
    expect(boatHome(g, T0 - 1000 * MIN)).toBe(false);
    expect(voyageLeft(g.voyage!, T0 - 1000 * MIN)).toBe(30 * MIN);
  });

  it("brings home as many curios as the length promises, from the right set", () => {
    for (let len = 0; len < LENGTHS.length; len++) {
      const g = fresh(5);
      startVoyage(g, 4, len, T0);
      const p0 = g.pearls;
      const haul = unload(g, T0 + LENGTHS[len]!.min * MIN)!;
      expect(haul.got).toHaveLength(LENGTHS[len]!.curios);
      expect(haul.got.every((x) => CURIOS[x.n]!.set === 4)).toBe(true);
      expect(g.pearls - p0).toBe(haul.pearls);
      expect(haul.pearls).toBeGreaterThanOrEqual(LENGTHS[len]!.pearls);
      expect(g.voyage).toBeUndefined();
      expect(g.voyages).toBe(1);
    }
  });

  it("the longest voyage always brings a curio the set is missing", () => {
    const g = fresh();
    // Own four of the Meadow set, all but the rarest.
    g.curios = Array.from({ length: CURIO_COUNT }, () => 0);
    for (let r = 0; r < PER_SET - 1; r++) g.curios[r] = 1;
    startVoyage(g, 0, SURE_NEW, T0);
    const haul = unload(g, T0 + LENGTHS[SURE_NEW]!.min * MIN)!;
    expect(haul.got[0]).toMatchObject({ n: PER_SET - 1, fresh: true });
    expect(setDone(g, 0)).toBe(true);
  });

  it("levels curios up to five, then pays Pearls for copies", () => {
    const g = fresh();
    g.curios = Array.from({ length: CURIO_COUNT }, (_, k) => (k < PER_SET ? CURIO_MAX : 0));
    startVoyage(g, 0, 2, T0);
    const haul = unload(g, T0 + 720 * MIN)!;
    expect(haul.got.every((x) => x.spare && x.lv === CURIO_MAX)).toBe(true);
    expect(haul.share).toBeGreaterThan(0);
    expect(haul.pearls).toBe(LENGTHS[2].pearls + LENGTHS[2].curios);
    expect(g.curios.every((n) => n <= CURIO_MAX)).toBe(true);
  });

  it("is the same haul for the same seed", () => {
    const a = fresh();
    const b = fresh();
    startVoyage(a, 0, 2, T0);
    startVoyage(b, 0, 2, T0);
    expect(unload(a, T0 + 720 * MIN)).toEqual(unload(b, T0 + 720 * MIN));
  });

  it("Island Rush has no boat", () => {
    const g = newGame("daily", 3, T0);
    expect(canSail(g, 0)).toBe(false);
    expect(startVoyage(g, 0, 0, T0)).toBe(false);
  });
});

describe("merge isle curio bonuses", () => {
  it("adds 1% income per curio level", () => {
    const g = fresh();
    const base = incomeMult(g);
    g.curios = Array.from({ length: CURIO_COUNT }, () => 0);
    g.curios[0] = 3;
    g.curios[7] = 2;
    expect(curioMult(g)).toBeCloseTo(1.05);
    expect(incomeMult(g)).toBeCloseTo(base * 1.05);
  });

  it("gives each full set its own bonus", () => {
    const g = fresh(5);
    const crate = crateEvery(g);
    const sailP = (g.isle.best = 99, sailPearls(g));
    const order = orderCoins(g, 5);
    expect(awayShare(g)).toBe(AWAY_SHARE);
    for (let s = 0; s < 6; s++) fillSet(g, s);
    const lv = 30 * 0.01;
    expect(curioMult(g)).toBeCloseTo((1 + lv) * 1.1);
    expect(crateEvery(g)).toBeCloseTo(crate * 0.95);
    expect(awayShare(g)).toBeCloseTo(AWAY_SHARE + 0.1);
    expect(sailPearls(g)).toBe(sailP + 1);
    expect(orderCoins(g, 5)).toBeCloseTo(order * (1 + lv) * 1.1 * 1.25);
    g.isle.gull = 5;
    catchGull(g);
    expect(g.isle.boost).toBe(BOOST_SECONDS + CLOUD_SECONDS);
  });

  it("counts a set only when all five are found", () => {
    const g = fresh();
    g.curios = Array.from({ length: CURIO_COUNT }, (_, k) => (k < 4 ? 5 : 0));
    expect(setOwned(g, 0)).toBe(4);
    expect(setDone(g, 0)).toBe(false);
  });
});

describe("merge isle voyage saves", () => {
  it("accepts older saves and a voyage under way, and rejects broken ones", () => {
    const g = fresh();
    expect(validGame(g)).toBe(true);
    startVoyage(g, 0, 1, T0);
    g.curios = Array.from({ length: CURIO_COUNT }, () => 1);
    expect(validGame(g)).toBe(true);
    expect(validVoyage({ voyage: null as unknown as undefined })).toBe(false);
    expect(validVoyage({ voyage: { set: 9, len: 0, start: 0, end: 1 } })).toBe(false);
    expect(validVoyage({ voyage: { set: 0, len: 7, start: 0, end: 1 } })).toBe(false);
    expect(validVoyage({ voyage: { set: 0, len: 0, start: 5, end: 5 } })).toBe(false);
    expect(validVoyage({ curios: [6] })).toBe(false);
    expect(validVoyage({ curios: [1.5] })).toBe(false);
    expect(validVoyage({ voyages: -1 })).toBe(false);
  });
});

describe("merge isle reward text", () => {
  it("names both rewards of a Golden Shell gift", () => {
    expect(tierText({ at: 0, pearls: 6, relic: 1 })).toMatch(/\+6 Pearls and a Golden Shell/);
    expect(tierText({ at: 0, crates: 2 })).toBe("2 gift crates");
  });
});
