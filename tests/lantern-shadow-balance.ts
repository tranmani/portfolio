import { KEEPERS } from "../src/games/lantern-night/content";
import { playShadow } from "./lantern-bot";
import { shadowGold } from "../src/games/lantern-night/shadow";

// Long Shadow report: npx vite-node tests/lantern-shadow-balance.ts [seeds] [skill level]
const seeds = Number(process.argv[2] ?? 3);
const skillLv = Number(process.argv[3] ?? 1);
for (const k of KEEPERS) {
  const rows = [];
  for (let s = 1; s <= seeds; s++) rows.push(playShadow(k.id, s * 977, 7, skillLv));
  const out = rows.map((r) => `${r.dmg.toLocaleString("en")}${r.over ? "" : ` died ${r.t}s`} a${r.awake} g${shadowGold(r.dmg)}`).join("  ");
  console.log(`${k.id.padEnd(6)} ${out}`);
}
