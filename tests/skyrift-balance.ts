import { SHIPS } from "../src/games/skyrift/content";
import { playRun } from "./skyrift-bot";

// Balance report: npx vite-node tests/skyrift-balance.ts [diff] [seeds] [lastSector]
const diff = Number(process.argv[2] ?? 0);
const seeds = Number(process.argv[3] ?? 3);
const last = Number(process.argv[4] ?? 16);
for (const s of SHIPS) {
  const rows = [];
  for (let i = 1; i <= seeds; i++) rows.push(playRun(s.id, diff, i * 7919, last));
  const wins = rows.filter((r) => r.won).length;
  const t = rows.map((r) => `S${r.sector}${r.won ? "W" : ""} hp${r.hp} k${r.kills} g${r.grazes} h${r.hits}/${r.taken} e${r.evolved} b[${r.bossT.join(",")}]`).join("  ");
  console.log(`${s.id.padEnd(8)} diff ${diff} wins ${wins}/${seeds}  ${t}`);
}
