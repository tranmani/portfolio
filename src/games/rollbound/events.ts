/**
 * Rollbound's event rooms: what each choice does. Split from logic.ts; the
 * texts live in content.ts (SHRINES) and the buttons in panels.ts.
 */
import { Rand } from "../core/rng";
import { ACTS, CHARMS, HANDS, MAX_CHARMS, handById, type HandId } from "./content";
import { addSixth, loopOf, moveOn, pickCharm, startFight, withRng, type Pick, type Run } from "./logic";

/** The Dice Den's stake at this point of the run. */
export const denBet = (r: Run): number => Math.round((20 + 10 * (r.act % ACTS)) * (1 + loopOf(r)));

/** The best hand plain numbers make (Wild faces count as printed). */
export function handOf(ns: number[]): HandId {
  const count = [0, 0, 0, 0, 0, 0, 0];
  for (const n of ns) count[n]!++;
  const c = count.slice(1).sort((a, b) => b - a);
  const run = (from: number, len: number) => Array.from({ length: len }, (_, k) => from + k).every((v) => count[v]! > 0);
  const large = run(1, 5) || run(2, 5);
  const small = large || run(1, 4) || run(2, 4) || run(3, 4);
  const got: HandId[] = ["high"];
  if (c[0]! >= 2) got.push("pair");
  if (c[0]! >= 2 && c[1]! >= 2) got.push("two");
  if (c[0]! >= 3) got.push("three");
  if (small) got.push("small");
  if (c[0]! >= 3 && c[1]! >= 2) got.push("full");
  if (large) got.push("large");
  if (c[0]! >= 4) got.push("four");
  if (c[0]! >= 5) got.push("five");
  return got.reduce((a, b) => (HANDS.findIndex((h) => h.id === b) > HANDS.findIndex((h) => h.id === a) ? b : a));
}

/**
 * Payout for a Den throw, as a multiple of the stake: Two Pair or a Small
 * Straight pays it back, Three of a Kind doubles it, Full House or better
 * pays 3x. Plain dice lose a little on average; a forged set can beat the house.
 */
export function denPays(hand: HandId): number {
  const rank = HANDS.findIndex((h) => h.id === hand);
  if (rank >= HANDS.findIndex((h) => h.id === "full")) return 3;
  return hand === "three" ? 2 : hand === "two" || hand === "small" ? 1 : 0;
}

/** One throw at the Dice Den with the run's first five dice. Null if the stake is out of reach. */
function denThrow(r: Run): string | null {
  const bet = denBet(r);
  if (r.gold < bet) return null;
  const ns = withRng(r, (g: Rand) => r.dice.slice(0, 5).map((d) => d[g.int(0, d.length - 1)]!.n));
  const hand = handOf(ns);
  const won = bet * denPays(hand);
  r.gold += won - bet;
  const throwText = `You throw ${ns.join(" ")}: ${handById(hand).name}.`;
  if (won > bet) return `${throwText} +${won - bet} gold!`;
  if (won === bet) return `${throwText} You get your ${bet} gold back.`;
  return `${throwText} The host keeps your ${bet} gold.`;
}

/** Shrine choices. Returns a line saying what happened, or null if the choice is not possible. */
export function shrine(r: Run, yes: boolean, at?: Pick | HandId): string | null {
  if (r.phase !== "shrine") return null;
  let line = "You walk on.";
  if (yes) {
    const id = r.shrine;
    if (id === "altar") {
      const c = withRng(r, (g) => pickCharm(r, g, true));
      if (!c || r.hp <= 12 || r.charms.length >= MAX_CHARMS) return null;
      r.hp -= 12;
      r.charms.push(c);
      if (c === "sixth") addSixth(r);
      if (c === "glass") {
        r.max = Math.max(10, r.max - 10);
        r.hp = Math.min(r.hp, r.max);
      }
      line = `The hand closes. -12 HP, +${CHARMS.find((x) => x.id === c)!.name}.`;
    } else if (id === "fountain") {
      r.max += 8;
      r.hp = Math.min(r.max, r.hp + 8);
      line = "+8 max HP.";
    } else if (id === "forge") {
      const p = at as Pick | undefined;
      if (!p || !r.dice[p.die]?.[p.face] || r.hp <= 10) return null;
      r.hp -= 10;
      r.dice[p.die]![p.face]!.mod = "wild";
      line = "-10 HP. The face turns Wild.";
    } else if (id === "purse") {
      r.gold += 45;
      r.hunted = true;
      line = "+45 gold. Footsteps follow you: your next fight is an elite.";
    } else if (id === "den") {
      const out = denThrow(r);
      if (!out) return null;
      line = out;
    } else if (id === "duel") {
      r.shrine = null;
      startFight(r, "elite", true);
      return "The duelist draws. Win for gold and a relic.";
    } else if (id === "scribe") {
      const h = at as HandId | undefined;
      if (!h || r.gold < 30) return null;
      r.gold -= 30;
      r.tomes[h] = (r.tomes[h] ?? 0) + 2;
      line = `-30 gold. ${handById(h).name} +2 levels.`;
    }
  } else if (r.shrine === "fountain") {
    r.hp = Math.min(r.max, r.hp + Math.round(r.max * 0.5));
    line = "You drink and rest. +50% HP.";
  }
  moveOn(r);
  return line;
}
