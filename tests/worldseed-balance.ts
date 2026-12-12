/** Balance report: npx tsx tests/worldseed-balance.ts [runs] */
import { ALL_VAULT, playVoyage } from "./worldseed-bot";
import { GARDENERS } from "../src/games/worldseed/content";

const runs = Number(process.argv[2] ?? 30);
const cases: [string, Parameters<typeof playVoyage>[1]][] = [
  ["wren b0 fresh", { gardener: "wren", maxWorlds: 9 }],
  ["wren b0 vault", { gardener: "wren", vault: ALL_VAULT, maxWorlds: 9 }],
  ...GARDENERS.slice(1).map((g) => [`${g.id} b0 vault`, { gardener: g.id, vault: ALL_VAULT, maxWorlds: 9 }] as [string, Parameters<typeof playVoyage>[1]]),
  ["wren b5 vault+obs", { gardener: "wren", bloomLv: 5, vault: ALL_VAULT, obs: { savings: 3, dawn: 1, pockets: 1, luck: 2, summer: 1 }, maxWorlds: 9 }],
  ["wren b10 vault+obs", { gardener: "wren", bloomLv: 10, vault: ALL_VAULT, obs: { savings: 3, dawn: 1, pockets: 1, luck: 2, summer: 1, greenhouse: 1 }, maxWorlds: 9 }],
  ["endless vault+obs", { gardener: "wren", vault: ALL_VAULT, obs: { savings: 3, dawn: 1, pockets: 1 }, maxWorlds: 30 }],
];
for (const [name, o] of cases) {
  const res = Array.from({ length: runs }, (_, i) => playVoyage(1000 + i * 7919, o));
  const hist = new Array(31).fill(0);
  for (const r of res) hist[Math.min(30, r.bloomed)]++;
  const avg = res.reduce((s, r) => s + r.bloomed, 0) / runs;
  const lastMargin = res.map((r) => r.margin[r.margin.length - 1]!).filter((x) => x < 1);
  const seasons = res.flatMap((r) => r.seasonsUsed);
  console.log(
    `${name.padEnd(20)} avg ${avg.toFixed(2)} win9 ${res.filter((r) => r.bloomed >= 9).length}/${runs} score ${Math.round(res.reduce((s, r) => s + r.score, 0) / runs)} ` +
      `lossMargin ${(lastMargin.reduce((a, b) => a + b, 0) / Math.max(1, lastMargin.length)).toFixed(2)} seasonsUsed ${(seasons.reduce((a, b) => a + b, 0) / Math.max(1, seasons.length)).toFixed(1)} hist ${hist.slice(0, 13).join(",")}`,
  );
}
