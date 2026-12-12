/**
 * A greedy Worldseed player for tests and balance runs: it plays the card and
 * tile that add the most to this season's Life, takes the reward that does the
 * same, and buys what it can afford. Not clever, so a full voyage it can win is
 * a voyage a person can win.
 */
import { CARDS, type CardId, type GardenerId, type ObsId } from "../src/games/worldseed/content";
import { canPlay, costOf, endSeason, gainIf, play, spots } from "../src/games/worldseed/rules";
import type { Voyage } from "../src/games/worldseed/state";
import { buy, goEndless, leaveShop, newVoyage, pickRoute, settle, skipTool, skipWonder, takeCard, takeWonder, forge, trim, MIN_BAG } from "../src/games/worldseed/voyage";

/** Value of putting a card on the board beyond this season: growers open better cards later. */
const FUTURE: Partial<Record<CardId, number>> = { lichen: 1.5, algae: 1.5, dunegrass: 1.5, moss: 1.5, meadow: 1.5, kelp: 0.5, spring: 2, thaw: 2, ashfall: 1 };

function bestPlay(v: Voyage): { h: number; i: number; score: number } | null {
  let best: { h: number; i: number; score: number } | null = null;
  v.hand.forEach((idx, h) => {
    const c = v.bag[idx]!;
    const cost = costOf(v, c);
    if (cost > v.sun) return;
    const per = (gain: number) => (gain + (FUTURE[c.id] ?? 0) * v.world!.seasons / 10) / Math.max(1, cost);
    if (c.id === "sprout" || c.id === "sunflare" || c.id === "seedwind") {
      if (!canPlay(v, c, -1)) return;
      const s = c.id === "seedwind" ? 4 : 2.5;
      if (!best || s > best.score) best = { h, i: -1, score: s };
      return;
    }
    if (c.id === "compost") {
      const w = v.world!;
      const sick = spots(v, c).find((i) => w.life[i]?.blight);
      const s = sick !== undefined ? 6 : 0.1;
      if (sick !== undefined && (!best || s > best.score)) best = { h, i: sick, score: s };
      return;
    }
    for (const i of spots(v, c)) {
      const s = per(gainIf(v, c, i));
      if (!best || s > best.score) best = { h, i, score: s };
    }
  });
  return best;
}

const PRIORITY: CardId[] = ["tree", "coral", "fern", "cactus", "blossom", "hive", "kelp", "meadow", "moss", "sunflare", "seedwind", "nest", "sprout", "burrow", "shoal"];
const rank = (id: CardId) => {
  const k = PRIORITY.indexOf(id);
  return k < 0 ? 99 : k;
};

/** Plays the between-worlds steps. */
function between(v: Voyage, endless: boolean): void {
  for (let guard = 0; guard < 50; guard++) {
    const o = v.offer;
    switch (v.step) {
      case "greenhouse":
      case "wonder":
        if (o?.wonders.length) takeWonder(v, 0);
        else skipWonder(v);
        break;
      case "reward": {
        const order = o!.cards.map((c, i) => [i, rank(c.id) - (c.plus ? 0.5 : 0)] as const).sort((a, b) => a[1] - b[1]);
        takeCard(v, order[0]![0]);
        break;
      }
      case "shop": {
        let bought = true;
        while (bought) {
          bought = false;
          const items = o!.shop.map((s, i) => [s, i] as const).filter(([s]) => !s.sold && s.price <= v.dust && s.kind !== "trim");
          const pick = items.find(([s]) => s.kind === "wonder") ?? items.find(([s]) => s.kind === "forge") ?? items.find(([s]) => s.kind === "card" && rank(s.card!.id) < 8);
          if (pick && buy(v, pick[1])) {
            bought = true;
            if ((v.step as string) === "forge") doForge(v);
          }
        }
        leaveShop(v);
        break;
      }
      case "forge":
        doForge(v);
        break;
      case "trim": {
        const k = v.bag.findIndex((c) => c.id === "lichen");
        if (k >= 0 && v.bag.length > MIN_BAG) trim(v, k);
        else skipTool(v);
        break;
      }
      case "route":
        pickRoute(v, 0);
        break;
      case "won":
        if (endless) goEndless(v);
        return;
      default:
        return;
    }
  }
}

function doForge(v: Voyage): void {
  const order = v.bag.map((c, i) => [i, c] as const).filter(([, c]) => !c.plus).sort((a, b) => rank(a[1].id) - rank(b[1].id));
  if (order.length) forge(v, order[0]![0]);
  else skipTool(v);
}

export interface BotResult {
  bloomed: number;
  score: number;
  won: boolean;
  /** Fraction of target reached on the world that was lost. */
  margin: number[];
  seasonsUsed: number[];
}

export function playVoyage(seed: number, o: { gardener?: GardenerId; bloomLv?: number; obs?: Partial<Record<ObsId, number>>; vault?: CardId[]; mode?: string; maxWorlds?: number } = {}): BotResult {
  const v = newVoyage({ mode: o.mode ?? "run", seed, gardener: o.gardener ?? "wren", bloomLv: o.bloomLv ?? 0, obs: o.obs ?? {}, vault: o.vault ?? [] });
  const margin: number[] = [];
  const seasonsUsed: number[] = [];
  const maxWorlds = o.maxWorlds ?? 12;
  for (let guard = 0; guard < 4000; guard++) {
    if (v.step === "world") {
      const w = v.world!;
      if (w.bloomed || w.failed) {
        margin.push(w.total / w.target);
        if (w.bloomed) seasonsUsed.push(w.season);
        settle(v);
        if ((v.step as string) === "lost") break;
        if (v.stage >= maxWorlds) break;
        continue;
      }
      const p = bestPlay(v);
      if (!p || p.score <= 0 || !play(v, p.h, p.i)) endSeason(v);
    } else if (v.step === "lost" || (v.step === "won" && o.maxWorlds === undefined)) break;
    else between(v, true);
    if (v.bloomed >= maxWorlds) break;
  }
  return { bloomed: v.bloomed, score: v.score, won: v.bloomed >= (v.mode === "daily" ? 3 : 9), margin, seasonsUsed };
}

export const ALL_VAULT: CardId[] = CARDS.filter((c) => c.vault > 0).map((c) => c.id);
