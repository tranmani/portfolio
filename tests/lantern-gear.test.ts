import { describe, expect, it } from "vitest";
import { newWorld, statsOf } from "../src/games/lantern-night/sim";
import { K } from "../src/games/lantern-night/world";
import { stats } from "../src/games/lantern-night/content";
import { hurt } from "../src/games/lantern-night/combat";
import { newShadow, SHADOW_OPEN } from "../src/games/lantern-night/shadow";
import { coinGold, goldParts, runGold } from "../src/games/lantern-night/score";
import { runSkillCd } from "../src/games/lantern-night/skills";
import { skillCd, skillOf } from "../src/games/lantern-night/skill-data";
import { FORKS, forkBanish, forkGold, forkPicks, forkRerolls, forkStats, forkXp, pathKey } from "../src/games/lantern-night/workshop";
import { TRINKETS, trinketKey, tv, LOCKET, STUB, SUNPIN, PURSE, SHADOW_IDLE } from "../src/games/lantern-night/trinkets";
import { isUnlocked, loadout, nightsWon, slotsOpen, trinketRank, wornNow } from "../src/games/lantern-night/loadout";
import { DAILY, DAILY_N, WEEKLY, advance, cleanSet, isoWeek, rollDaily, rollWeekly, settle, untilReset, type RunFacts } from "../src/games/lantern-night/tasks";
import { MILE_WIN } from "../src/games/lantern-night/nights";
import { unlockFeats, type Meta } from "../src/games/lantern-night/meta";

/** A meta with nothing won, the shape loadMeta returns for a new player. */
function fresh(over: Partial<Meta> = {}): Meta {
  return {
    embers: 0,
    shop: {},
    forks: {},
    trk: {},
    worn: [],
    seenT: [],
    feats: [],
    dawns: {},
    miles: {},
    night1: false,
    depth: { shards: 0, stars: {}, chests: [], old: [], cal: { day: "", lamps: 0 }, season: { key: "", pts: 0 }, sflames: [], titles: [], worn: {} },
    ...over,
  } as Meta;
}

describe("Lantern Night workshop forks", () => {
  it("gives the base bonus for two ranks, then only the chosen path", () => {
    const base = stats("wren", {});
    const two = stats("wren", {}, { keen: 2 });
    expect(two.crit - base.crit).toBeCloseTo(0.04);
    // Rank 4 on path A (Deep cut): crit stays at the base two ranks, crit damage rises twice.
    const a = stats("wren", {}, { keen: 4 });
    expect(a.crit - base.crit).toBeCloseTo(0.04);
    expect(a.critDmg - base.critDmg).toBeCloseTo(0.5);
    // The same ranks on path B (Sure eye).
    const b = stats("wren", {}, { keen: 4, [pathKey("keen")]: 1 });
    expect(b.crit - base.crit).toBeCloseTo(0.04 + 0.06);
    expect(b.critDmg).toBeCloseTo(base.critDmg);
  });

  it("adds every row's effects where the run reads them", () => {
    const s = stats("wren", {});
    forkStats({ coat: 4, tallow: 4, [pathKey("tallow")]: 1, ledger: 4, [pathKey("ledger")]: 1 }, s);
    expect(s.armor).toBeGreaterThanOrEqual(2);
    expect(forkGold({ ledger: 4 })).toBeCloseTo(1 + 0.1 + 0.2);
    expect(forkGold({ ledger: 4, [pathKey("ledger")]: 1 })).toBeCloseTo(1.1);
    expect(forkXp({ study: 4, [pathKey("study")]: 1 })).toBeCloseTo(1 + 0.08 + 0.12);
    expect(forkPicks({ study: 4 })).toBe(2);
    expect(forkPicks({ study: 4, [pathKey("study")]: 1 })).toBe(0);
    expect(forkRerolls({ choice: 3 })).toBe(1);
    expect(forkBanish({ choice: 4, [pathKey("choice")]: 1 })).toBe(4);
    // Nonsense ranks never count past the row's four.
    expect(forkPicks({ study: 99 })).toBe(2);
    expect(forkGold({ ledger: -3 })).toBe(1);
  });

  it("opens a run with Head start picks, rerolls and banishes, but not Long Shadow's draft", () => {
    const shop = { study: 4, choice: 4 };
    const w = newWorld("dusk", "wren", 0, 1, shop, 7, 1, 1);
    expect(w.level).toBe(3);
    expect(w.pending).toBe(2);
    expect(w.rerolls).toBe(3 + 2);
    expect(w.banish).toBe(2 + 2);
    const s = newShadow("wren", 1, shop, 7, 1);
    expect(s.level).toBe(1 + SHADOW_OPEN);
    expect(s.pending).toBe(SHADOW_OPEN);
  });

  it("has an icon and two named paths for every row", () => {
    for (const f of FORKS) {
      expect(f.icon).toBe(`u-${f.id}`);
      expect(f.a.name).not.toBe(f.b.name);
    }
  });
});

describe("Lantern Night trinkets", () => {
  it("unlocks from achievements and Nights, and opens slots with dawns and Night 2", () => {
    const m = fresh();
    const open = TRINKETS.filter((t) => isUnlocked(m, t)).map((t) => t.id);
    expect(open.sort()).toEqual(["bead", "map", "thimble"]);
    expect(slotsOpen(m)).toBe(1);
    m.feats = ["dawn"];
    m.night1 = true;
    expect(trinketRank(m, "stub")).toBe(1);
    expect(slotsOpen(m)).toBe(2);
    expect(trinketRank(m, "sunpin")).toBe(0);
    m.miles = { "2:0": MILE_WIN };
    expect(nightsWon(m)).toBe(2);
    expect(trinketRank(m, "sunpin")).toBe(1);
    expect(slotsOpen(m)).toBe(3);
    // Winning Night 2 without Night 1 is not a run of wins.
    expect(nightsWon(fresh({ miles: { "2:0": MILE_WIN } }))).toBe(0);
  });

  it("wears only unlocked trinkets, one per open slot, into the loadout", () => {
    const m = fresh({ worn: ["thimble", "hook", "bead", "map"], trk: { thimble: 3, hook: 2 }, shop: { whet: 2, keen: 3 }, forks: { keen: "b" } });
    // The Hook is still locked, and only one slot is open.
    expect(wornNow(m)).toEqual(["thimble"]);
    const l = loadout(m);
    expect(l[trinketKey("thimble")]).toBe(3);
    expect(l[trinketKey("bead")]).toBeUndefined();
    expect(l.whet).toBe(2);
    expect(l[pathKey("keen")]).toBe(1);
    expect(tv(l, "thimble", [0, 1, 2, 3])).toBe(3);
  });

  it("starts the first weapon higher and banishes more with the Thimble and the Ink", () => {
    const w = newWorld("dusk", "wren", 0, 1, { [trinketKey("thimble")]: 2, [trinketKey("ink")]: 3 }, 7, 1, 1);
    expect(w.weapons.flare).toBe(3);
    expect(w.banish).toBe(2 + 3);
  });

  it("takes less damage when low with the Locket, and the Candle Stub saves once", () => {
    const shop = { [trinketKey("locket")]: 3, [trinketKey("stub")]: 2 };
    const w = newWorld("dusk", "bram", 0, 1, shop, 7, 1, 1);
    K.st = statsOf(w);
    const max = K.st.maxHp;
    w.hp = max * 0.2;
    const before = w.hp;
    hurt(w, 10, null);
    const plain = Math.max(1, 10 * 0.3, 10 - K.st.armor);
    expect(before - w.hp).toBeCloseTo(plain * (1 - LOCKET[3]));
    w.inv = 0;
    // Wind and the lamp are spent, so the Stub takes the killing blow.
    w.relics = [];
    w.windUsed = true;
    w.lampUsed = true;
    hurt(w, 9999, null);
    expect(w.dead).toBe(false);
    expect(w.stubUsed).toBe(true);
    expect(w.hp).toBeCloseTo(max * STUB[2]);
    w.inv = 0;
    hurt(w, 9999, null);
    expect(w.dead).toBe(true);
  });

  it("starts the skill ready and shortens it with the Sun Pin", () => {
    const shop = { [trinketKey("sunpin")]: 2 };
    const w = newWorld("dusk", "oren", 0, 1, shop, 7, 1, 1);
    expect(w.sk!.cd).toBe(0);
    const plain = newWorld("dusk", "oren", 0, 1, {}, 7, 1, 1);
    expect(plain.sk!.cd).toBeGreaterThan(0);
    expect(runSkillCd(w)).toBeCloseTo(skillCd(skillOf("oren"), 1) * (1 - SUNPIN[2]));
  });

  it("raises coins with the Purse and the whole run's gold with the Ledger", () => {
    const w = newWorld("dusk", "wren", 0, 1, { [trinketKey("purse")]: 1, ledger: 2 }, 7, 1, 1);
    w.coins = 10;
    expect(coinGold(w)).toBe(Math.floor(10 * (1 + PURSE[1])));
    const plain = newWorld("dusk", "wren", 0, 1, {}, 7, 1, 1);
    plain.coins = 10;
    expect(runGold(w)).toBe(Math.floor((runGold(plain) - 10 + coinGold(w)) * 1.1));
  });

  it("pays exact whole-percent gold, with no floating-point shortfall", () => {
    // 45 * 1.4 is 62.999... in floating point; the purse must still pay 63.
    const w = newWorld("dusk", "wren", 0, 1, { [trinketKey("purse")]: 2 }, 7, 1, 1);
    w.coins = 45;
    expect(coinGold(w)).toBe(63);
    for (let c = 0; c < 400; c++) {
      w.coins = c;
      expect(coinGold(w)).toBe(Math.floor((c * 140) / 100));
    }
  });

  it("counts the Candle Stub's save as a revive, so Steady hands is not earned", () => {
    const w = newWorld("dusk", "wren", 0, 1, {}, 7, 1, 1);
    w.dawn = true;
    const meta = { feats: [], dawns: {} } as unknown as Meta;
    expect(unlockFeats(meta, { ...w, stubUsed: true })).not.toContain("nowind");
    expect(unlockFeats({ feats: [], dawns: {} } as unknown as Meta, w)).toContain("nowind");
  });

  it("splits the run's gold into coins and the Ledger's share, adding up to the total", () => {
    const w = newWorld("dusk", "wren", 0, 1, { ledger: 4 }, 7, 1, 1);
    w.coins = 100;
    const g = goldParts(w);
    expect(g.coins).toBe(100);
    expect(g.ledger).toBeGreaterThan(0);
    expect(g.total).toBe(runGold(w));
    const plain = newWorld("dusk", "wren", 0, 1, {}, 7, 1, 1);
    plain.coins = 100;
    // What the Ledger adds is exactly the gap to the same run without it.
    expect(g.total - g.ledger).toBe(runGold(plain));
  });

  it("names only trinkets whose effect Long Shadow cannot trigger", () => {
    const shadow = newShadow("wren", 1, {}, 7, 1);
    // No gems, no coins, no props: the ring is the whole night.
    expect(shadow.coins).toBeUndefined();
    for (const id of Object.keys(SHADOW_IDLE)) expect(TRINKETS.some((t) => t.id === id)).toBe(true);
    expect(Object.keys(SHADOW_IDLE).sort()).toEqual(["bell", "lodestone", "map", "purse"]);
  });

  it("every trinket has a name and a text for every rank", () => {
    for (const t of TRINKETS) for (const r of [1, 2, 3]) expect(t.text(r).length).toBeGreaterThan(10);
  });
});

/** A run's facts with nothing in them. */
function facts(over: Partial<RunFacts> = {}): RunFacts {
  return { kills: 0, chests: 0, bosses: 0, time: 0, level: 0, awake: 0, casts: 0, coins: 0, shrines: 0, shadow: 0, dawn: 0, keeper: "wren", ...over };
}

describe("Lantern Night tasks", () => {
  it("names ISO weeks the way calendars do", () => {
    expect(isoWeek(new Date("2026-12-15T12:00:00Z"))).toBe("2026-W51");
    expect(isoWeek(new Date("2021-01-03T00:00:00Z"))).toBe("2020-W53");
    expect(isoWeek(new Date("2024-12-30T00:00:00Z"))).toBe("2025-W01");
    expect(isoWeek(new Date("2026-01-01T00:00:00Z"))).toBe("2026-W01");
  });

  it("rolls the same three different tasks for a day, and one for a week", () => {
    const a = rollDaily("2026-12-15");
    expect(a).toEqual(rollDaily("2026-12-15"));
    expect(a.list).toHaveLength(DAILY_N);
    expect(new Set(a.list.map((t) => t.id)).size).toBe(DAILY_N);
    for (const t of a.list) expect(DAILY.some((d) => d.id === t.id)).toBe(true);
    // Over a year every daily task comes up, and a keeper task always names its keeper.
    const seen = new Set<string>();
    for (let d = 0; d < 365; d++) {
      const day = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
      for (const t of rollDaily(day).list) {
        seen.add(t.id);
        expect(!!t.k).toBe(t.id === "keeper");
      }
    }
    expect(seen.size).toBe(DAILY.length);
    expect(rollWeekly("2026-W51").list).toHaveLength(1);
    expect(WEEKLY.some((w) => w.id === rollWeekly("2026-W51").list[0]!.id)).toBe(true);
  });

  it("adds sums across runs, keeps the best for best-run tasks, and pays once", () => {
    const set = { key: "x", list: [
      { id: "kills", prog: 0, paid: false },
      { id: "time", prog: 0, paid: false },
      { id: "keeper", k: "ivy" as const, prog: 0, paid: false },
    ] };
    expect(advance(set, facts({ kills: 700, time: 300 }))).toEqual([]);
    expect(set.list[0]!.prog).toBe(700);
    expect(set.list[1]!.prog).toBe(300);
    // A run with another keeper never counts toward a keeper task.
    expect(set.list[2]!.prog).toBe(0);
    const done = advance(set, facts({ kills: 600, time: 200, keeper: "ivy" }));
    expect(done.map((d) => d.gold)).toEqual([40]);
    expect(set.list[0]).toMatchObject({ prog: 1200, paid: true });
    expect(set.list[1]!.prog).toBe(300);
    expect(set.list[2]!.prog).toBe(200);
    expect(advance(set, facts({ kills: 5000, time: 600, keeper: "ivy" })).map((d) => d.gold)).toEqual([40, 50]);
    expect(advance(set, facts({ kills: 5000, time: 600, keeper: "ivy" }))).toEqual([]);
  });

  it("settles the day and the week together", () => {
    const day = { key: "d", list: [{ id: "bosses", prog: 1, paid: false }] };
    const week = { key: "w", list: [{ id: "w-bosses", prog: 14, paid: false }] };
    const r = settle(day, week, facts({ bosses: 1 }));
    expect(r.gold).toBe(50 + 300);
    expect(r.done).toHaveLength(2);
  });

  it("keeps progress only for the set its key rolls", () => {
    const set = rollDaily("2026-12-15");
    set.list[0]!.prog = 3;
    set.list[1]!.paid = true;
    const kept = cleanSet(JSON.parse(JSON.stringify(set)), "2026-12-15", rollDaily);
    expect(kept.list[0]!.prog).toBe(3);
    expect(kept.list[1]!.paid).toBe(true);
    // A new day, a changed task or broken numbers all start the day over.
    expect(cleanSet(set, "2026-12-16", rollDaily)).toEqual(rollDaily("2026-12-16"));
    const swapped = { ...set, list: [{ ...set.list[0]!, id: "nope" }, ...set.list.slice(1)] };
    expect(cleanSet(swapped, "2026-12-15", rollDaily)).toEqual(rollDaily("2026-12-15"));
    const broken = { ...set, list: [{ ...set.list[0]!, prog: Number.NaN }, ...set.list.slice(1)] };
    expect(cleanSet(broken, "2026-12-15", rollDaily)).toEqual(rollDaily("2026-12-15"));
    for (const bad of [null, 5, "x", [], { key: "2026-12-15" }]) expect(cleanSet(bad, "2026-12-15", rollDaily)).toEqual(rollDaily("2026-12-15"));
  });

  it("counts down to UTC midnight and to Monday", () => {
    expect(untilReset(new Date("2026-12-15T22:30:00Z"))).toBe("1 h 30 min");
    expect(untilReset(new Date("2026-12-15T23:59:30Z"))).toBe("1 min");
    // Tuesday 22:30 to Monday 00:00.
    expect(untilReset(new Date("2026-12-15T22:30:00Z"), true)).toBe("5 days 1 h");
    // Sunday evening: the week ends at midnight.
    expect(untilReset(new Date("2026-12-20T20:00:00Z"), true)).toBe("4 h 0 min");
  });
});

describe("Lantern Night meta, phase 7 fields", () => {
  it("loads forks, trinkets and tasks, dropping anything malformed", async () => {
    const box: Record<string, string> = {};
    const g = globalThis as { localStorage?: unknown };
    const had = g.localStorage;
    g.localStorage = { getItem: (k: string) => box[k] ?? null, setItem: (k: string, v: string) => void (box[k] = v), removeItem: (k: string) => void delete box[k] };
    try {
      const { loadMeta, storeMeta } = await import("../src/games/lantern-night/meta");
      const now = new Date("2026-12-15T10:00:00Z");
      const m = loadMeta(now);
      expect(m.forks).toEqual({});
      expect(m.worn).toEqual([]);
      expect(m.tasks).toEqual(rollDaily("2026-12-15"));
      expect(m.week).toEqual(rollWeekly("2026-W51"));
      storeMeta({
        ...m,
        forks: { keen: "b", coat: "c", nope: "a" } as unknown as Meta["forks"],
        trk: { thimble: 2, bead: 9, map: 1.5, nope: 2 } as Meta["trk"],
        worn: ["thimble", "thimble", "nope", "bead"] as Meta["worn"],
        seenT: "bad" as unknown as Meta["seenT"],
      });
      const back = loadMeta(now);
      expect(back.forks).toEqual({ keen: "b" });
      expect(back.trk).toEqual({ thimble: 2 });
      expect(back.worn).toEqual(["thimble", "bead"]);
      expect(back.seenT).toEqual([]);
      // The next day the daily tasks roll over; the week stays.
      const next = loadMeta(new Date("2026-12-16T10:00:00Z"));
      expect(next.tasks.key).toBe("2026-12-16");
      expect(next.week.key).toBe("2026-W51");
    } finally {
      g.localStorage = had;
    }
  });
});
