import { CHARMS, KEEPERS, WEAPONS, lv } from "./content";
import type { World } from "./world";
import { SHADOW_TIME } from "./shadow";
import { edictNames } from "./weekly";
import { lanternText } from "./meta";
import { featFacts } from "./loadout";
import type { MileGain } from "./nights";

/** What the end of a run tells besides the fixed facts: its score, time, gold and the rewards it won. */
export interface EndBits {
  score: number;
  /** Seconds really played (Endless starts its clock at five minutes). */
  played: number;
  gold: [string, string];
  /** Lines on what the run won: tasks done, mastery. */
  won: [string, string][];
  lit: MileGain[];
}

/** The facts on the run-end panel, for Long Shadow or for every other mode. */
export function endFacts(ww: World, b: EndBits): [string, string][] {
  const keeper = KEEPERS.find((k) => k.id === ww.keeper)!;
  const build = [
    ...WEAPONS.filter((x) => lv(ww.weapons, x.id)).map((x) => `${ww.awake.includes(x.id) ? x.awake : x.name} ${lv(ww.weapons, x.id)}`),
    ...CHARMS.filter((x) => lv(ww.charms, x.id)).map((x) => `${x.name} ${lv(ww.charms, x.id)}`),
  ];
  const t = Math.floor(b.played);
  const clock = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
  const tail: [string, string][] = [...b.won, ...featFacts(ww.feats ?? []), ["Build", build.join(", ")]];
  if (ww.mode === "shadow")
    return [
      ["Hero", `${keeper.name}, ${keeper.title}`],
      ["Damage dealt", b.score.toLocaleString("en")],
      ["Damage per second", (b.played > 0 ? Math.round(b.score / b.played) : 0).toLocaleString("en")],
      ["Time", ww.over ? `${SHADOW_TIME / 60} min, the whole fight` : `${ww.dead ? "fell" : "left"} at ${clock}`],
      ["Picks", String(ww.level - 1 - ww.pending)],
      b.gold,
      ...tail,
    ];
  return [
    ["Hero", `${keeper.name}, ${keeper.title}`],
    ["Time survived", `${Math.floor(t / 60)} min ${t % 60} s`],
    ["Kills", ww.kills.toLocaleString("en")],
    ["Bosses", String(ww.bosses)],
    ["Level", String(ww.level)],
    ["Difficulty", String(ww.moon)],
    ...(ww.edicts?.length ? [["Edicts", edictNames(ww.edicts)] as [string, string]] : []),
    b.gold,
    ...(b.lit.length ? [["Lanterns lit", lanternText(b.lit)] as [string, string]] : []),
    ...tail,
  ];
}
