import { KEEPERS, WORKS, type Levels } from "../src/games/lantern-night/content";
import { FORKS, FORK_MAX } from "../src/games/lantern-night/workshop";
import { trinketKey, type TrinketId } from "../src/games/lantern-night/trinkets";
import { playNight } from "./lantern-bot";

// How hard each Night is with the gear a player has on reaching it (phase 8d). Plays the same
// seeds with no gear, the workshop maxed, and everything maxed (forks on path A and three
// rank-3 trinkets), on the current rules (generation 8). Survival has no deadline, so each run
// gets 20:30 to win (20 minutes, plus the 30 seconds the bot gives any Survival run past the
// dawn), and a run still going then is counted apart, neither win nor death.
// npx tsx tests/lantern-night-balance.ts [moon] [seeds] [nights, comma separated]
const moon = Number(process.argv[2] ?? 0);
const seeds = Number(process.argv[3] ?? 2);
const nights = (process.argv[4] ?? "3,4,5,6").split(",").map(Number);

const old: Levels = Object.fromEntries(WORKS.map((w) => [w.id, w.max]));
const full: Levels = { ...old };
for (const f of FORKS) full[f.id] = FORK_MAX;
for (const t of ["stub", "locket", "bell"] as TrinketId[]) full[trinketKey(t)] = 3;
const rows: [string, Levels][] = [["none", {}], ["workshop", old], ["all gear", full]];

for (const night of nights) {
  for (const [name, shop] of rows) {
    let wins = 0;
    let runs = 0;
    let open = 0;
    let t = 0;
    const deaths: number[] = [];
    for (const k of KEEPERS) {
      for (let s = 1; s <= seeds; s++) {
        const r = playNight(k.id, moon, s * 977, 20, "dusk", 8, 1, night, shop);
        runs++;
        t += r.t;
        if (r.won) wins++;
        else if (r.alive) open++;
        else deaths.push(Math.round(r.t));
      }
    }
    console.log(`night ${night} ${name.padEnd(9)} moon ${moon}: wins ${wins}/${runs}, unfinished ${open}, average ${Math.round(t / runs)} s, deaths at ${deaths.sort((a, b) => a - b).join(" ") || "none"}`);
  }
}
