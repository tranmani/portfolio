import { KEEPERS } from "../src/games/lantern-night/content";
import { RULES_NOW } from "../src/games/lantern-night/rules";
import { playNight } from "./lantern-bot";

// The first five minutes of a Survival Night (phone playtest, plan 7b): the level and the kills
// the bot has at each minute, averaged over every keeper and seed, with no workshop or gear.
// A run that died before a mark counts at the level and kills it died with.
// npx tsx tests/lantern-early-pace.ts [gen] [seeds] [night]
const gen = Number(process.argv[2] ?? RULES_NOW);
const seeds = Number(process.argv[3] ?? 4);
const night = Number(process.argv[4] ?? 1);

const marks = [1, 2, 3, 4, 5];
const level = marks.map(() => 0);
const kills = marks.map(() => 0);
let deaths = 0;
let runs = 0;
for (const k of KEEPERS) {
  for (let s = 1; s <= seeds; s++) {
    runs++;
    marks.forEach((m, i) => {
      const r = playNight(k.id, 0, s * 977, m, "dusk", gen, 1, night);
      level[i] += r.level;
      kills[i] += r.kills;
      if (i === marks.length - 1 && !r.alive && !r.won) deaths++;
    });
  }
}
console.log(`night ${night}, generation ${gen}, ${runs} runs, ${deaths} died before 5:00`);
marks.forEach((m, i) => console.log(`${m}:00  level ${(level[i]! / runs).toFixed(1)}  kills ${Math.round(kills[i]! / runs)}`));
