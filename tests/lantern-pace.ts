import { offers, KEEPERS } from "../src/games/lantern-night/content";
import { newWorld, statsOf, step, takeRelic, withRng } from "../src/games/lantern-night/sim";
import { draftBanned } from "../src/games/lantern-night/world";
import { starSlots, takeStar } from "../src/games/lantern-night/constellations";
import { pick, takeOffer, steer, useSkill } from "./lantern-bot";

// How the first minutes of a Night pace, minute by minute: level, kills, shadows on the
// field, and the sparks left on the ground. Every keeper, 3 seeds, moon 0, no gear.
// The bot walks to its sparks when it is safe, so a human who kites leaves more behind.
// npx tsx tests/lantern-pace.ts [night] [rules generation] [minutes]
const night = Number(process.argv[2] ?? 1);
const gen = Number(process.argv[3] ?? 9);
const mins = Number(process.argv[4] ?? 6);

const rows: number[][][] = [];
for (const k of KEEPERS) {
  for (let s = 1; s <= 3; s++) {
    const w = newWorld("dusk", k.id, 0, s * 977, {}, gen, 1, night);
    w.viewR = 420;
    const out: number[][] = [];
    let next = 60;
    while (!w.dead && w.t - w.t0 < mins * 60) {
      if (w.starOffer?.length) takeStar(w, w.starOffer[0]!);
      while (w.relicOffer.length) takeRelic(w, w.relicOffer[0]!);
      while (w.pending > 0) {
        const list = withRng(w, (r) => offers(r, w.weapons, w.charms, statsOf(w).luck, w.awake, w.limit, draftBanned(w), w.gen, starSlots(w)));
        takeOffer(w, pick(w, list));
        w.pending--;
      }
      const [mx, my] = steer(w);
      useSkill(w);
      step(w, 1 / 60, mx, my);
      w.ev = [];
      if (w.t - w.t0 >= next) {
        out.push([w.level, w.kills, w.enemies.length, w.gems.reduce((a, g) => a + g.v, 0)]);
        next += 60;
      }
    }
    rows.push(out);
  }
}
for (let m = 0; m < mins; m++) {
  const r = rows.filter((x) => x[m]).map((x) => x[m]!);
  const avg = (i: number) => (r.reduce((a, x) => a + x[i]!, 0) / r.length).toFixed(1);
  console.log(`minute ${m + 1}: runs alive ${r.length}, level ${avg(0)}, kills ${avg(1)}, shadows ${avg(2)}, sparks on the ground ${avg(3)}`);
}
