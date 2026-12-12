/** Balance report: npx tsx tests/merge-isle-balance.ts [islands] */
import { PERKS, islandDef } from "../src/games/merge-isle/content";
import { buyPerk, newGame, sail, sailPearls } from "../src/games/merge-isle/rules";
import { playIsle } from "./merge-isle-bot";

const islands = Number(process.argv[2] ?? 8);
for (const taps of [0, 0.5, 2]) {
  const g = newGame("run", 99);
  const rows: string[] = [];
  for (let k = 0; k < islands; k++) {
    const t = playIsle(g, { taps, limit: 6 * 3600 });
    const name = islandDef(g.isle.idx).name;
    const pearls = sailPearls(g);
    if (!sail(g)) {
      rows.push(`${name} not reached in ${(t / 60).toFixed(1)}m`);
      break;
    }
    for (;;) {
      const open = PERKS.filter((p) => g.perks[p.id] < p.max).sort((a, b) => a.cost(g.perks[a.id]) - b.cost(g.perks[b.id]));
      if (!open.length || !buyPerk(g, open[0]!.id)) break;
    }
    rows.push(`${name} ${(t / 60).toFixed(1)}m +${pearls}`);
  }
  console.log(`taps ${taps}: ${rows.join(" | ")}`);
}
