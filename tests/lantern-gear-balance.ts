import { KEEPERS, WORKS, type Levels } from "../src/games/lantern-night/content";
import { FORKS, FORK_MAX, pathKey } from "../src/games/lantern-night/workshop";
import { trinketKey, type TrinketId } from "../src/games/lantern-night/trinkets";
import { isPal, palKey } from "../src/games/lantern-night/pals";
import { playNight, playShadow } from "./lantern-bot";

// How much the between-run gear adds (phase 7). Plays the same seeds with no gear, the old
// workshop maxed, and everything maxed: forks on path A or B and three rank-3 trinkets. With a
// companion named (phase 8), a last row adds it on top of everything.
// npx vite-node tests/lantern-gear-balance.ts [moon] [seeds] [night] [path a|b] [trinkets,comma,separated] [companion]
const moon = Number(process.argv[2] ?? 4);
const seeds = Number(process.argv[3] ?? 4);
const night = Number(process.argv[4] ?? 1);
const path = process.argv[5] === "b" ? "b" : "a";
const worn = (process.argv[6] ?? "stub,locket,bell").split(",") as TrinketId[];

const old: Levels = Object.fromEntries(WORKS.map((w) => [w.id, w.max]));
const full: Levels = { ...old };
for (const f of FORKS) {
  full[f.id] = FORK_MAX;
  if (path === "b") full[pathKey(f.id)] = 1;
}
for (const t of worn) full[trinketKey(t)] = 3;
const pal = process.argv[7];
const rows: [string, Levels][] = [["none", {}], ["workshop", old], ["all gear", full]];
if (isPal(pal)) rows.push([`+ ${pal}`, { ...full, [palKey(pal)]: 1 }]);

for (const [name, shop] of rows) {
  let wins = 0;
  let alive = 0;
  let runs = 0;
  let dmg = 0;
  let over = 0;
  for (const k of KEEPERS) {
    for (let s = 1; s <= seeds; s++) {
      const r = playNight(k.id, moon, s * 977, 15, "dusk", 7, 1, night, shop);
      runs++;
      if (r.won) wins++;
      if (r.alive) alive++;
      const sh = playShadow(k.id, s * 131, 7, 1, shop);
      dmg += sh.dmg;
      if (sh.over) over++;
    }
  }
  console.log(`${name.padEnd(9)} night ${night} moon ${moon}: wins ${wins}/${runs}, alive ${alive}; Long Shadow ${Math.round(dmg / runs).toLocaleString("en")} damage on average, ${over}/${runs} lasted`);
}
