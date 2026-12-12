/**
 * What each class starts a run with. newRun builds a plain Wanderer-shaped run
 * and hands it here; talents from the Soul Shard tree are applied after this.
 */
import type { Run } from "./logic";

export function setupKit(r: Run): void {
  const d = r.dice;
  switch (r.kit) {
    case "wanderer":
      r.potions.push("heal");
      break;
    case "smith":
      r.max = 55;
      r.gold = 30;
      d[0]![0] = { n: 6 };
      d[1]![0] = { n: 6 };
      break;
    case "mystic":
      r.max = 50;
      d[0]![0] = { n: 1, mod: "wild" };
      d[1]![0] = { n: 1, mod: "wild" };
      d[2]![5] = { n: 6, mod: "rune" };
      break;
    case "knight":
      r.max = 70;
      r.crit = 0;
      for (let i = 0; i < 3; i++) d[i]![1] = { n: 2, mod: "shield" };
      r.charms.push("bulwark");
      break;
    case "gambler":
      r.max = 45;
      r.gold = 0;
      r.charms.push("spare");
      d[0]![5] = { n: 6, mod: "crit" };
      break;
    case "alchemist":
      // A full potion belt and two Fire faces; frail and short on gold.
      r.max = 50;
      r.gold = 20;
      r.potions.push("flask", "iron", "heal");
      d[0]![2] = { n: 3, mod: "fire" };
      d[1]![3] = { n: 4, mod: "fire" };
      break;
    case "cleric":
      // Sustain and control: Heal faces, an Ice face and Frostbite.
      r.max = 60;
      r.crit = 0;
      d[0]![1] = { n: 2, mod: "heal" };
      d[1]![3] = { n: 4, mod: "heal" };
      d[2]![4] = { n: 5, mod: "ice" };
      r.charms.push("frost");
      break;
    case "reaver":
      // Big HP pool that hits harder as it drains; one fewer reroll every turn (see baseRerolls).
      r.max = 64;
      r.charms.push("berserk");
      break;
  }
}
