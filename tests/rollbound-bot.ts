/**
 * A plain Rollbound player for the tests: holds the most common number,
 * rerolls the rest, and takes simple choices between fights. It is not
 * clever, so its win rate is a floor for how hard the game is.
 */
import { newRun, enter, isChained, nextNodes, strike, reroll, bestScore, faceOf, take, rest, skip, moveOn, canTake, usePotion, RULES, type Run, type Ev } from "../src/games/rollbound/logic";
import { shrine } from "../src/games/rollbound/events";

function fightTurn(r: Run): void {
  const f = r.fight!;
  while (f.rerolls > 0) {
    const s = bestScore(r)!;
    if (["full", "large", "four", "five"].includes(s.hand)) break;
    const n = r.dice.map((_, i) => faceOf(r, i).n);
    const count = [0, 0, 0, 0, 0, 0, 0];
    for (const v of n) count[v]!++;
    let keep = 6;
    for (let v = 6; v >= 1; v--) if (count[v]! > count[keep]!) keep = v;
    f.held = n.map((v, i) => isChained(f, i) || v === keep);
    if (!reroll(r, [])) break;
  }
  if (r.hp < r.max * 0.4) {
    const i = r.potions.indexOf("heal");
    if (i >= 0) usePotion(r, i, []);
  }
  const ev: Ev[] = [];
  strike(r, ev);
}

function spend(r: Run): void {
  const order = ["charm", "tome", "face", "hp", "potion", "heal"];
  const idx = r.offers.map((o, i) => i).sort((a, b) => order.indexOf(r.offers[a]!.kind) - order.indexOf(r.offers[b]!.kind));
  for (const i of idx) {
    const o = r.offers[i]!;
    if (o.kind === "forge" || !canTake(r, o)) continue;
    if (o.kind === "face" && ["wild", "rune", "crit", "shield"].includes(o.id) === false && r.phase === "shop") continue;
    const at = { die: i % r.dice.length, face: 0 };
    if (take(r, i, at) && r.phase !== "shop") return;
  }
}

/** Plays one run to the end. Endless is skipped: a win ends the run. */
export function playRun(seed: number, peril = 0, kit = "wanderer", limit = 4000, rules = RULES): Run {
  return playOn(newRun(seed, kit, peril, rules), limit);
}

/** Plays an existing run on to the end, the same way playRun does. */
export function playOn(r: Run, limit = 4000): Run {
  for (let step = 0; step < limit; step++) {
    if (r.phase === "dead" || r.phase === "won") break;
    if (r.phase === "doors") {
      const ids = nextNodes(r);
      const d = ids.map((i) => r.map[i]!.room);
      const pick = (r.hp < r.max * 0.5 && d.includes("rest")) ? "rest" : r.gold >= 60 && d.includes("shop") ? "shop" : d.includes("fight") ? "fight" : d[0]!;
      enter(r, ids[d.indexOf(pick)]!);
    } else if (r.phase === "fight") fightTurn(r);
    else if (r.phase === "reward") {
      spend(r);
      if (r.phase === "reward") skip(r);
    } else if (r.phase === "shop") {
      spend(r);
      moveOn(r);
    } else if (r.phase === "rest") rest(r, r.hp < r.max * 0.7 ? "heal" : "study", "three");
    else if (r.phase === "shrine") shrine(r, r.shrine === "fountain");
  }
  return r;
}

