import type { Depth } from "./depth";
import type { Meta } from "./meta";
import type { World } from "./world";
import { lampFact, lightLamp } from "./calendar";
import { todayKey } from "../core/rng";
import { payBossShards } from "./stages";
import { gainSeason, runPoints, seasonFact, seasonGold } from "./season";

/** A run's rewards kept in the depth record (gap plan section 8): today's lamp, season points and boss shards. */
export interface DepthPay {
  /** Gold the lamp and the season tiers paid. */
  gold: number;
  /** Where that gold came from, for the results' gold line. */
  parts: string[];
  /** True when nothing was paid. */
  none: boolean;
  /** Takes every reward back when storage is full, so the next run pays it again. */
  undo: () => void;
  /** The results lines; kept false when the rewards were taken back. */
  facts: (kept: boolean) => [string, string][];
}

/**
 * Pays a finished run's depth rewards. Changes memory only. tasks: how many tasks the run
 * finished. day: the UTC date the run's tasks were settled on, so the lamp, the season and
 * the tasks all count the same day even when midnight falls during the run's end.
 */
export function payDepth(meta: Meta, ww: World, seconds: number, tasks: number, day = todayKey()): DepthPay {
  const before = JSON.stringify(meta.depth);
  const lamp = lightLamp(meta, seconds, day);
  const won = !!(ww.mode === "shadow" ? ww.over : ww.dawn);
  const season = gainSeason(meta, runPoints(seconds, ww.mode === "weekly", won, tasks), day);
  // Boss shards are paid last, so their line names the balance after every payout.
  const held = meta.depth.shards;
  const shards = payBossShards(meta, ww);
  const boss = meta.depth.shards - held;
  const sg = seasonGold(season);
  const gold = (lamp?.gold ?? 0) + sg;
  return {
    gold,
    parts: [lamp ? `${lamp.gold} from the calendar` : "", sg ? `${sg} from the season` : ""].filter(Boolean),
    none: !lamp && !season && !shards,
    undo: () => {
      meta.depth = JSON.parse(before) as Depth;
      meta.embers -= gold;
    },
    facts: (kept) =>
      [
        lampFact(lamp, kept),
        seasonFact(season, kept),
        shards && !kept ? (["Shards", `${boss} earned but not saved: your browser storage is full. Free some space so the next run's shards are kept.`] as [string, string]) : shards,
      ].filter((f): f is [string, string] => !!f),
  };
}
