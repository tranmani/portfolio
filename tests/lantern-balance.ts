import { KEEPERS } from "../src/games/lantern-night/content";
import { playNight } from "./lantern-bot";

// Balance report: npx vite-node tests/lantern-balance.ts [moon] [seeds] [dusk|endless] [minutes] [gen] [skill level]
const moon = Number(process.argv[2] ?? 0);
const seeds = Number(process.argv[3] ?? 3);
const mode = (process.argv[4] ?? "dusk") as "dusk" | "endless";
const minutes = Number(process.argv[5] ?? 15);
const gen = Number(process.argv[6] ?? 2);
const skillLv = Number(process.argv[7] ?? 1);
const night = Number(process.argv[8] ?? 1);
for (const k of KEEPERS) {
  const rows = [];
  for (let s = 1; s <= seeds; s++) rows.push(playNight(k.id, moon, s * 977, minutes, mode, gen, skillLv, night));
  const wins = rows.filter((r) => r.won).length;
  const alive = rows.filter((r) => r.alive).length;
  const t = rows.map((r) => `${Math.floor(r.t / 60)}:${String(r.t % 60).padStart(2, "0")}${r.won ? "W" : r.alive ? "T" : ""} L${r.level} a${r.awake} b${r.bonds} r${r.relics}${r.casts ? ` s${r.casts}` : ""}`).join("  ");
  console.log(`${k.id.padEnd(6)} ${mode} moon ${moon} wins ${wins}/${seeds} alive ${alive}  ${t}`);
}
