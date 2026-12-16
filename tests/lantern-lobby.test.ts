import { describe, expect, it } from "vitest";
import { todayKey } from "../src/games/core/rng";
import { placeBadges } from "../src/games/lantern-night/lobby-badges";
import { loadMeta } from "../src/games/lantern-night/meta";

describe("Lantern Night lobby badges", () => {
  it("counts today's open tasks and dots the calendar until today's lamp is lit", () => {
    const m = loadMeta();
    const b = placeBadges(m);
    expect(b.tasks).toBe(String(m.tasks.list.length + m.week.list.length));
    expect(b.calendar).toBe("");
    expect(b.trinkets).toBeUndefined();
  });

  it("drops a badge once its place has nothing waiting", () => {
    const m = loadMeta();
    placeBadges(m);
    for (const t of m.tasks.list) t.paid = true;
    expect(placeBadges(m).tasks).toBe(String(m.week.list.length));
    for (const t of m.week.list) t.paid = true;
    m.depth.cal = { day: todayKey(), lamps: 1 };
    const b = placeBadges(m);
    expect(b.tasks).toBeUndefined();
    expect(b.calendar).toBeUndefined();
  });
});
