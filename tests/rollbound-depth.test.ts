import { describe, expect, it } from "vitest";
import { BOSS_RAGE, SHRINES } from "../src/games/rollbound/content";
import { bountyGold, bountyHp, bountyLine, dealBounty } from "../src/games/rollbound/bounty";
import { denBet, denPays, handOf, shrine } from "../src/games/rollbound/events";
import { bestScore, dailyRules, enter, isChained, newRun, nextNodes, pickCharm, reroll, startFight, strike, toggleHold, withRng, type Ev, type Run } from "../src/games/rollbound/logic";
import { playRun } from "./rollbound-bot";

const setFaces = (r: Run, ns: number[]) => {
  r.dice = ns.map((n) => [{ n }, { n }, { n }, { n }, { n }, { n }]);
};

/** A boss fight in act 0 (the Warden) under the given rules. */
function bossRun(rules = 3, seed = 5): Run {
  const r = newRun(seed, "wanderer", 0, rules);
  r.hp = r.max = 500;
  startFight(r, "boss");
  return r;
}

/** One attack with a weak 1-2-3-5-6 hand against a foe that cannot die from it. */
function weakTurn(r: Run, setup?: (r: Run) => void): Ev[] {
  const foe = r.fight!.foe;
  foe.armor = 0;
  foe.moves = [{ kind: "buff", n: 0 }];
  foe.move = 0;
  setup?.(r);
  setFaces(r, [1, 2, 3, 5, 6]);
  const ev: Ev[] = [];
  expect(strike(r, ev)).toBe(true);
  return ev;
}

describe("rollbound boss rage", () => {
  it("enrages a boss at half HP with its new moves and a second chain", () => {
    const r = bossRun();
    const foe = r.fight!.foe;
    expect(foe.id).toBe("warden");
    foe.max = 5000;
    foe.hp = 2400;
    const ev = weakTurn(r);
    expect(ev.some((e) => e.t === "rage")).toBe(true);
    expect(foe.phase).toBe(2);
    expect(foe.moves).toEqual(BOSS_RAGE.warden);
    // Enraged chains hold the two highest dice: the 6 and the 5.
    const f = r.fight!;
    expect(isChained(f, 4)).toBe(true);
    expect(isChained(f, 3)).toBe(true);
    expect(toggleHold(r, 3)).toBe(false);
    expect(f.held[3]).toBe(true);
  });

  it("enrages a Hollow King that heals back above half HP on the same turn", () => {
    const r = bossRun();
    const ev = weakTurn(r, (x) => {
      const f = x.fight!.foe;
      f.rule = "hollow";
      f.max = 5000;
      // Any hit leaves it under half; its own heal and the 4% passive lift it back over.
      f.hp = 2501;
      f.moves = [{ kind: "heal", n: 100 }];
    });
    expect(r.fight!.foe.hp).toBeGreaterThan(2500);
    expect(ev.some((e) => e.t === "rage")).toBe(true);
    expect(r.fight!.foe.phase).toBe(2);
  });

  it("does not enrage above half HP, or under the older rules", () => {
    const r = bossRun();
    r.fight!.foe.max = 5000;
    r.fight!.foe.hp = 4000;
    expect(weakTurn(r).some((e) => e.t === "rage")).toBe(false);
    const old = bossRun(2);
    old.fight!.foe.max = 5000;
    old.fight!.foe.hp = 2000;
    expect(weakTurn(old).some((e) => e.t === "rage")).toBe(false);
    expect(old.fight!.foe.phase).toBeUndefined();
    expect(old.fight!.chain2 ?? -1).toBe(-1);
  });

  it("hardens each passive once enraged", () => {
    // Thorns: 4 HP per attack instead of 2.
    const thorn = (phase?: 2) => {
      const r = bossRun();
      const before = r.hp;
      weakTurn(r, (x) => {
        x.fight!.foe.rule = "thorny";
        x.fight!.foe.phase = phase;
        x.fight!.foe.max = x.fight!.foe.hp = 5000;
      });
      return before - r.hp;
    };
    expect(thorn(2) - thorn()).toBe(2);
    // Hollow: heals 6% a turn instead of 4%.
    const hollow = (phase?: 2) => {
      const r = bossRun();
      weakTurn(r, (x) => {
        const f = x.fight!.foe;
        f.id = "plain";
        f.rule = "hollow";
        f.phase = phase;
        f.max = 1000;
        f.hp = 400;
      });
      return r.fight!.foe.hp;
    };
    expect(hollow(2) - hollow()).toBe(20);
    // Tithe: 4 gold a turn instead of 2.
    const tithe = (phase?: 2) => {
      const r = bossRun();
      r.gold = 10;
      weakTurn(r, (x) => {
        x.fight!.foe.rule = "tithe";
        x.fight!.foe.phase = phase;
        x.fight!.foe.max = x.fight!.foe.hp = 5000;
      });
      return r.gold;
    };
    expect(tithe() - tithe(2)).toBe(2);
  });

  it("halves Three of a Kind against an enraged Mirror, and blanks the Skill Book in an enraged Fog", () => {
    const r = bossRun();
    const foe = r.fight!.foe;
    setFaces(r, [4, 4, 4, 1, 2]);
    foe.rule = "mirror";
    const calm = bestScore(r)!;
    foe.phase = 2;
    const mad = bestScore(r)!;
    expect(calm.hand).toBe("three");
    expect(mad.x).toBeCloseTo(calm.x * 0.5);
    foe.rule = "fog";
    r.tomes.three = 3;
    foe.phase = undefined;
    const fogCalm = bestScore(r)!;
    foe.phase = 2;
    const fogMad = bestScore(r)!;
    expect(fogMad.base).toBeLessThan(fogCalm.base);
    expect(fogMad.mult).toBeLessThan(fogCalm.mult);
  });
});

describe("rollbound bounties", () => {
  const fight = (id: string, n = 1, seed = 8) => {
    const r = newRun(seed, "wanderer", 0);
    enter(r, nextNodes(r)[0]!);
    expect(r.phase).toBe("fight");
    r.bounty = { id, n, got: 0, done: false };
    return r;
  };
  const win = (r: Run): Ev[] => {
    const foe = r.fight!.foe;
    foe.hp = 1;
    foe.armor = 0;
    foe.guard = 0;
    setFaces(r, [6, 6, 6, 2, 2]);
    const ev: Ev[] = [];
    strike(r, ev);
    expect(r.phase).toBe("reward");
    return ev;
  };

  it("deals a bounty under the new rules only", () => {
    expect(newRun(3, "wanderer", 0).bounty?.done).toBe(false);
    expect(newRun(3, "wanderer", 0, 2).bounty).toBeUndefined();
    const r = newRun(3, "wanderer", 0);
    for (let i = 0; i < 30; i++) {
      const last = r.bounty!.id;
      dealBounty(r);
      expect(r.bounty!.id).not.toBe(last);
    }
  });

  it("pays a Heavy Blow and a High Roller from the attack", () => {
    const r = fight("full");
    const gold = r.gold;
    const max = r.max;
    const ev = win(r);
    const paid = ev.find((e) => e.t === "bounty");
    expect(paid).toBeTruthy();
    expect(r.bounty!.done).toBe(true);
    expect(r.max).toBe(max + bountyHp(r));
    expect(r.gold).toBeGreaterThan(gold + bountyGold(r) - 1);
    const big = fight("big", 1);
    win(big);
    expect(big.bounty!.done).toBe(true);
    const far = fight("big", 99999);
    win(far);
    expect(far.bounty!.done).toBe(false);
    expect(far.bounty!.got).toBeGreaterThan(0);
  });

  it("counts Steady Hand, Swift End, Untouchable and Big Game at the win", () => {
    const still = fight("still");
    win(still);
    expect(still.bounty!.done).toBe(true);
    const rolled = fight("still");
    rolled.fight!.held = rolled.fight!.held.map(() => false);
    if (reroll(rolled, [])) {
      win(rolled);
      expect(rolled.bounty!.done).toBe(false);
    }
    const quick = fight("quick");
    win(quick);
    expect(quick.bounty!.done).toBe(true);
    const slow = fight("quick");
    slow.fight!.strikes = 2;
    win(slow);
    expect(slow.bounty!.done).toBe(false);
    const clean = fight("clean", 2);
    win(clean);
    expect(clean.bounty).toMatchObject({ got: 1, done: false });
    const elite = fight("elite");
    win(elite);
    expect(elite.bounty!.done).toBe(false);
    const e2 = newRun(8, "wanderer", 0);
    e2.bounty = { id: "elite", n: 1, got: 0, done: false };
    startFight(e2, "elite");
    win(e2);
    expect(e2.bounty!.done).toBe(true);
  });

  it("pays double gold and more HP with the Bounty Ledger, and says so", () => {
    const r = newRun(4, "wanderer", 0);
    const g = bountyGold(r);
    expect(bountyLine(r)).toContain(`${g} gold`);
    r.charms.push("ledger");
    expect(bountyGold(r)).toBe(g * 2);
    expect(bountyHp(r)).toBe(7);
  });
});

describe("rollbound events", () => {
  it("names the hand a throw makes", () => {
    expect(handOf([1, 1, 2, 2, 5])).toBe("two");
    expect(handOf([3, 3, 3, 1, 6])).toBe("three");
    expect(handOf([1, 2, 3, 4, 6])).toBe("small");
    expect(handOf([2, 3, 4, 5, 6])).toBe("large");
    expect(handOf([5, 5, 5, 2, 2])).toBe("full");
    expect(handOf([6, 6, 6, 6, 6])).toBe("five");
    expect(denPays("pair")).toBe(0);
    expect(denPays("small")).toBe(1);
    expect(denPays("three")).toBe(2);
    expect(denPays("five")).toBe(3);
  });

  it("bets at the Dice Den only with the stake in hand", () => {
    const r = newRun(6, "wanderer", 0);
    r.phase = "shrine";
    r.shrine = "den";
    r.gold = denBet(r) - 1;
    expect(shrine(r, true)).toBeNull();
    r.gold = 100;
    setFaces(r, [3, 3, 3, 1, 6]);
    const line = shrine(r, true)!;
    expect(line).toContain("Three of a Kind");
    expect(r.gold).toBe(100 + denBet(r));
    expect(r.phase).toBe("doors");
  });

  it("starts the Masked Duelist as an elite with a trait", () => {
    const r = newRun(6, "wanderer", 0);
    r.phase = "shrine";
    r.shrine = "duel";
    expect(shrine(r, true)).toBeTruthy();
    expect(r.phase).toBe("fight");
    expect(r.fight!.foe.elite).toBe(true);
    expect(r.fight!.foe.affix).toBeTruthy();
    expect(r.won).toBe("elite");
    // A duel settles a Lost Purse pursuit, as an elite from the map does.
    const h = newRun(6, "wanderer", 0);
    h.phase = "shrine";
    h.shrine = "duel";
    h.hunted = true;
    shrine(h, true);
    expect(h.hunted).toBe(false);
  });

  it("keeps the new events and relics out of older runs", () => {
    const old = newRun(2, "wanderer", 0, 2);
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const c = withRng(old, (g) => pickCharm(old, g, true));
      if (c) seen.add(c);
    }
    for (const id of ["hunter", "snake", "ledger"]) expect(seen.has(id)).toBe(false);
    expect(SHRINES.filter((s) => s.gen).map((s) => s.id).sort()).toEqual(["den", "duel"]);
  });
});

describe("rollbound new relics", () => {
  it("Snake Eyes adds Multiplier per scoring 1; Hunter's Mark hits bosses harder", () => {
    const r = bossRun();
    setFaces(r, [1, 1, 3, 4, 6]);
    const plain = bestScore(r)!;
    r.charms.push("snake");
    const snake = bestScore(r)!;
    expect(snake.mult).toBe(plain.mult + 2);
    r.charms.push("hunter");
    expect(bestScore(r)!.x).toBeCloseTo(snake.x * 1.25);
  });
});

describe("rollbound rules", () => {
  it("deals Dailies under the new rules from 2026-12-14", () => {
    expect(dailyRules("2026-12-13")).toBe(2);
    expect(dailyRules("2026-12-14")).toBe(3);
  });

  it("plays whole runs through under both rule sets", () => {
    for (let s = 1; s <= 8; s++) {
      for (const rules of [2, 3]) {
        const r = playRun(s * 131, 0, "wanderer", 4000, rules);
        expect(["won", "dead"]).toContain(r.phase);
      }
    }
  });
});
