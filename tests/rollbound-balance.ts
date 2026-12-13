import { KITS } from "../src/games/rollbound/content";
import { playRun } from "./rollbound-bot";

// Balance report: npx vite-node tests/rollbound-balance.ts [peril] [seeds]
// Compares the bot's win rate and depth under rules 2 and rules 3.
const peril = Number(process.argv[2] ?? 0);
const seeds = Number(process.argv[3] ?? 40);
for (const rules of [2, 3]) {
  for (const k of KITS) {
    let won = 0;
    let acts = 0;
    let bounties = 0;
    for (let s = 1; s <= seeds; s++) {
      const r = playRun(s * 7919, peril, k.id, 4000, rules);
      if (r.phase === "won") won++;
      acts += r.act;
      bounties += r.bounties ?? 0;
    }
    console.log(`rules ${rules} ${k.id.padEnd(10)} won ${won}/${seeds}  avg act ${(acts / seeds).toFixed(2)}  bounties ${(bounties / seeds).toFixed(2)}`);
  }
}
