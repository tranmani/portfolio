import { KEEPERS } from "../src/games/lantern-night/content";
import { BOT, playNight, playShadow } from "./lantern-bot";

// What a constellation adds (phase 8c). Plays the same rules-generation-8 seeds twice: once
// keeping every offered pair apart, once fusing the first pair offered. Endless shows the late
// game, where fusions happen; a Night shows whether it tips wins.
// npx vite-node tests/lantern-star-balance.ts [moon] [seeds] [night] [endless minutes]
const moon = Number(process.argv[2] ?? 4);
const seeds = Number(process.argv[3] ?? 4);
const night = Number(process.argv[4] ?? 1);
const mins = Number(process.argv[5] ?? 30);

for (const star of [false, true]) {
  BOT.star = star;
  let wins = 0;
  let runs = 0;
  let fused = 0;
  let et = 0;
  let ek = 0;
  let efused = 0;
  let dmg = 0;
  for (const k of KEEPERS) {
    for (let s = 1; s <= seeds; s++) {
      const r = playNight(k.id, moon, s * 977, 15, "dusk", 8, 1, night);
      runs++;
      if (r.won) wins++;
      if (r.star) fused++;
      const e = playNight(k.id, moon, s * 613, mins, "endless", 8, 1, night);
      et += e.t;
      ek += e.kills;
      if (e.star) efused++;
      dmg += playShadow(k.id, s * 131, 8, 1).dmg;
    }
  }
  console.log(`${star ? "fuse " : "apart"} night ${night} moon ${moon}: wins ${wins}/${runs} (fused ${fused}); Endless ${Math.round(et / runs)}s, ${Math.round(ek / runs)} kills (fused ${efused}); Long Shadow ${Math.round(dmg / runs).toLocaleString("en")}`);
}
