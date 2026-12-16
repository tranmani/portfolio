import { describe, expect, it } from "vitest";
import { DAILY_TASKS, RELIC_LOOP, pearlScale, SHELLS, SWEEP_PEARLS, TASKS, bumpTasks, dailyNow, rollTasks, shellPay, shellReady, shellsInLoop, untilNewDay, untilTomorrow, validDaily } from "../src/games/merge-isle/daily";
import { catchGull, collectShell, fx, merge, newGame, tap, validGame } from "../src/games/merge-isle/rules";
import type { Game, TaskStat } from "../src/games/merge-isle/state";

const MON = Date.parse("2026-12-14T09:00:00Z");
const DAY = 86_400_000;

function fresh(now = MON): Game {
  const g = newGame("run", 7, now);
  fx.length = 0;
  return g;
}

/** Today's tasks forced to a known set, for tests that need one kind. */
function withTasks(g: Game, ids: TaskStat[]): void {
  const d = dailyNow(g);
  d.tasks = ids.map((id) => ({ id, prog: 0, paid: false }));
}

describe("merge isle tide calendar", () => {
  it("pays one shell a day, never two on the same day", () => {
    const g = fresh();
    expect(shellReady(g)).toBe(true);
    const p0 = g.pearls;
    const s = collectShell(g)!;
    expect(s.shell).toBe(1);
    expect(g.pearls).toBe(p0 + 2);
    expect(shellReady(g)).toBe(false);
    expect(collectShell(g)).toBeNull();
    g.seen += DAY;
    expect(shellReady(g)).toBe(true);
    expect(collectShell(g)!.shell).toBe(2);
  });
  it("counts days played, so a missed week costs nothing", () => {
    const g = fresh();
    collectShell(g);
    g.seen += 9 * DAY;
    expect(collectShell(g)!.shell).toBe(2);
    expect(g.daily!.shells).toBe(2);
  });
  it("a clock moved back never deals a second shell", () => {
    const g = fresh();
    collectShell(g);
    g.seen -= 3 * DAY;
    expect(shellReady(g)).toBe(false);
    expect(collectShell(g)).toBeNull();
  });
  it("Island Rush has no calendar", () => {
    const g = newGame("daily", 3, MON);
    expect(shellReady(g)).toBe(false);
    expect(collectShell(g)).toBeNull();
  });
  it("the seventh shell is the biggest and every fourth loop holds a relic", () => {
    const pearls = (n: number) => shellPay(n, 1).pay.pearls ?? 0;
    for (let n = 1; n < SHELLS; n++) expect(pearls(SHELLS)).toBeGreaterThanOrEqual(pearls(n));
    expect(shellPay(SHELLS, 1).pay.relic).toBeUndefined();
    expect(shellPay(SHELLS * RELIC_LOOP, 1).pay.relic).toBe(1);
    expect(shellPay(SHELLS * RELIC_LOOP + 1, 1).shell).toBe(1);
    expect(shellPay(3, 3).pay.pearls).toBe(9);
  });
  it("daily Pearls grow with the Pearls earned in all", () => {
    expect(pearlScale({ fame: 0 })).toBe(1);
    expect(pearlScale({ fame: 63 })).toBe(1);
    expect(pearlScale({ fame: 64 })).toBe(2);
    expect(pearlScale({ fame: 1000 })).toBe(5);
    expect(pearlScale({ fame: 100_000 })).toBe(23);
  });
  it("gift crates from a shell land on the island", () => {
    const g = fresh();
    g.daily = { day: "2026-12-13", shells: 1, tday: "", tasks: [], swept: false };
    const before = g.isle.plots.filter((n) => n > 0).length;
    const s = collectShell(g)!;
    expect(s.pay.crates).toBe(2);
    expect(g.isle.plots.filter((n) => n > 0).length + g.isle.queue.length + (g.gifts ?? 0)).toBe(before + 2);
  });
  it("shows the whole row on the day a loop is finished", () => {
    const g = fresh();
    for (let k = 0; k < SHELLS; k++) {
      collectShell(g);
      if (k < SHELLS - 1) g.seen += DAY;
    }
    expect(shellsInLoop(g)).toBe(SHELLS);
    g.seen += DAY;
    expect(shellsInLoop(g)).toBe(0);
  });
});

describe("merge isle daily tasks", () => {
  it("deals the same three different tasks to everyone on a date", () => {
    const a = rollTasks("2026-12-14");
    expect(a).toEqual(rollTasks("2026-12-14"));
    expect(a.length).toBe(DAILY_TASKS);
    expect(new Set(a.map((t) => t.id)).size).toBe(DAILY_TASKS);
    const days = Array.from({ length: 14 }, (_, k) => rollTasks(`2026-12-${String(k + 1).padStart(2, "0")}`).map((t) => t.id).join());
    expect(new Set(days).size).toBeGreaterThan(5);
  });
  it("counts down to the end of a later stored day after the clock moved back", () => {
    const seen = Date.UTC(2026, 11, 14, 22, 0);
    const daily = { day: "2026-12-15", shells: 1, tday: "2026-12-15", tasks: [], swept: false };
    expect(untilNewDay({ seen, daily: undefined })).toBe(2 * 3600_000);
    expect(untilNewDay({ seen, daily })).toBe(26 * 3600_000);
  });

  it("never deals the retired shop task, which a maxed shop could not finish", () => {
    for (let k = 0; k < 120; k++) {
      const day = new Date(Date.UTC(2026, 0, 1 + k)).toISOString().slice(0, 10);
      expect(rollTasks(day).some((t) => t.id === "shop")).toBe(false);
    }
  });

  it("new tasks come with a new UTC day, and a moved-back clock keeps today's", () => {
    const g = fresh();
    const today = dailyNow(g).tasks.map((t) => t.id);
    g.seen += DAY;
    const tomorrow = dailyNow(g);
    expect(tomorrow.tday).toBe("2026-12-15");
    g.seen -= 2 * DAY;
    expect(dailyNow(g).tday).toBe("2026-12-15");
    expect(today.length).toBe(DAILY_TASKS);
  });
  it("a task pays its Pearls once, the moment it is done", () => {
    const g = fresh();
    withTasks(g, ["tap", "merge", "gull"]);
    const p0 = g.pearls;
    const goal = TASKS.find((t) => t.id === "tap")!.n;
    for (let k = 0; k < goal - 1; k++) tap(g, g.isle.plots.findIndex((n) => n > 0));
    expect(g.pearls).toBe(p0);
    tap(g, g.isle.plots.findIndex((n) => n > 0));
    expect(g.pearls).toBe(p0 + 1);
    expect(fx.some((f) => f.k === "task" && f.id === "tap")).toBe(true);
    tap(g, g.isle.plots.findIndex((n) => n > 0));
    expect(g.pearls).toBe(p0 + 1);
  });
  it("finishing all three pays the bonus once", () => {
    const g = fresh();
    withTasks(g, ["gull", "merge", "tap"]);
    const d = dailyNow(g);
    d.tasks[1]!.prog = 1e9;
    d.tasks[1]!.paid = true;
    d.tasks[2]!.prog = 1e9;
    d.tasks[2]!.paid = true;
    const p0 = g.pearls;
    for (let k = 0; k < 2; k++) {
      g.isle.gull = 5;
      catchGull(g);
    }
    expect(g.pearls).toBe(p0 + 1 + SWEEP_PEARLS);
    expect(d.swept).toBe(true);
    expect(fx.filter((f) => f.k === "sweep").length).toBe(1);
  });
  it("player merges count, crew merges do not", () => {
    const g = fresh();
    withTasks(g, ["merge", "tap", "gull"]);
    const tents = g.isle.plots.flatMap((n, p) => (n === 1 ? [p] : []));
    expect(tents.length).toBeGreaterThanOrEqual(2);
    merge(g, tents[0]!, tents[1]!, true);
    expect(dailyNow(g).tasks[0]!.prog).toBe(0);
    g.isle.plots[tents[0]!] = 2;
    merge(g, tents[0]!, tents[1]!);
    expect(dailyNow(g).tasks[0]!.prog).toBe(1);
  });
  it("Island Rush does not count toward tasks", () => {
    const g = newGame("daily", 3, MON);
    expect(bumpTasks(g, "merge", 5)).toEqual([]);
    expect(g.daily).toBeUndefined();
    // A real Rush action: a tap and a caught gull leave no daily record behind.
    tap(g, g.isle.plots.findIndex((n) => n > 0));
    g.isle.gull = 5;
    catchGull(g);
    expect(g.daily).toBeUndefined();
  });
});

describe("merge isle daily saves", () => {
  it("accepts older saves and today's record, and rejects broken ones", () => {
    const g = fresh();
    expect(validGame(g)).toBe(true);
    collectShell(g);
    dailyNow(g);
    expect(validGame(JSON.parse(JSON.stringify(g)))).toBe(true);
    expect(validDaily(undefined)).toBe(true);
    expect(validDaily({ day: "yesterday", shells: 1, tday: "", tasks: [], swept: false })).toBe(false);
    expect(validDaily({ day: "", shells: -1, tday: "", tasks: [], swept: false })).toBe(false);
    expect(validDaily({ day: "", shells: 0, tday: "", tasks: [{ id: "nope" as TaskStat, prog: 0, paid: false }], swept: false })).toBe(false);
  });
  it("counts the time to the next UTC midnight", () => {
    expect(untilTomorrow(MON)).toBe(15 * 3_600_000);
  });
});
