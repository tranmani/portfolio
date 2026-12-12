import { Rand } from "../core/rng";
import { FAUNA, HAND, SUN, WATER_LIFE, biomeDef, cardDef, targets, type CardId, type Terrain, type WonderId } from "./content";
import { shapeFor } from "./planet";
import type { Card, Fx, Piece, Voyage, World } from "./state";

/**
 * The rules of one world: where a card may go, what each tile yields, and what
 * happens at the end of a season. Pure functions over a Voyage, so the bot and
 * the tests play exactly the game the page plays.
 */

/** Effects for the view to show; never saved. */
export const fxQueue: Fx[] = [];
const fx = (k: Fx["k"], cell = -1, v = 0) => fxQueue.push({ k, cell, v });

export const has = (v: Voyage, id: WonderId): boolean => v.wonders.includes(id);

export function rand<T>(v: Voyage, fn: (r: Rand) => T): T {
  const r = new Rand(v.rng);
  const out = fn(r);
  v.rng = r.s;
  return out;
}

export const nbOf = (w: World): number[][] => shapeFor(w.seed, w.n).nb;

const isLand = (t: Terrain) => t !== "water";
const alive = (w: World, j: number, ...ids: CardId[]) => {
  const q = w.life[j];
  return !!q && !q.blight && ids.includes(q.id);
};
const touchesWater = (w: World, i: number, nb: number[][]) => nb[i]!.some((j) => w.terrain[j] === "water");

/** True when the card can be played on tile i. Cards that need no tile take i = -1. */
export function canPlay(v: Voyage, card: Card, i: number): boolean {
  const w = v.world;
  if (!w) return false;
  if (!targets(card.id)) return i < 0;
  if (i < 0 || i >= w.n) return false;
  const t = w.terrain[i]!;
  const p = w.life[i];
  const on = (...ids: CardId[]) => !!p && !p.blight && ids.includes(p.id);
  const nb = nbOf(w);
  switch (card.id) {
    case "lichen":
      return !p && (t === "rock" || t === "ice" || t === "ash");
    case "algae":
    case "shoal":
      return !p && t === "water";
    case "dunegrass":
      return !p && t === "sand";
    case "moss":
      return on("lichen");
    case "kelp":
      return on("algae");
    case "meadow":
      return on("dunegrass", "moss");
    case "tree":
      return v.gardener === "ivo" ? on("meadow", "moss", "lichen") : on("meadow", "moss");
    case "blossom":
      return on("meadow");
    case "coral":
      return on("kelp");
    case "cactus":
      return on("dunegrass");
    case "fern":
      return on("moss") && touchesWater(w, i, nb);
    case "hive":
    case "burrow":
      return !p && isLand(t);
    case "nest":
      return !p && isLand(t) && nb[i]!.some((j) => alive(w, j, "tree"));
    case "spring":
      return !p && (t === "sand" || t === "rock" || t === "ash");
    case "thaw":
      return !p && t === "ice";
    case "ashfall":
      return !p && (t === "rock" || t === "sand");
    case "compost":
      return !!p;
    default:
      return false;
  }
}

/** Every tile the card can go on. */
export function spots(v: Voyage, card: Card): number[] {
  const w = v.world;
  if (!w || !targets(card.id)) return [];
  const out: number[] = [];
  for (let i = 0; i < w.n; i++) if (canPlay(v, card, i)) out.push(i);
  return out;
}

export function costOf(v: Voyage, card: Card): number {
  const d = cardDef(card.id);
  let c = card.plus ? d.costPlus : d.cost;
  if (card.id === "tree") {
    if (has(v, "acorn")) c -= 1;
    if (v.gardener === "ivo" && !v.treeUsed) c -= 2;
  }
  if (d.kind === "pioneer" && has(v, "seedbank") && !v.pioneerUsed) c = 0;
  return Math.max(0, c);
}

/** Life tile i gives at the end of a season, as things stand. */
export function yieldAt(v: Voyage, w: World, i: number, nb = nbOf(w)): number {
  const p = w.life[i];
  if (!p || p.blight) return 0;
  const adj = nb[i]!;
  const cnt = (...ids: CardId[]) => adj.reduce((s, j) => s + (alive(w, j, ...ids) ? 1 : 0), 0);
  const plus = p.plus ? 1 : 0;
  let y = 0;
  switch (p.id) {
    case "lichen":
      y = 1 + plus + (w.terrain[i] === "ice" && has(v, "glacier") ? 2 : 0);
      break;
    case "algae":
      y = 1 + plus + cnt("algae", "kelp", "coral", "shoal");
      break;
    case "dunegrass":
      y = 1 + plus + adj.reduce((s, j) => s + (w.terrain[j] === "water" ? 1 : 0), 0) + (v.gardener === "sabi" ? 2 : 0);
      break;
    case "moss":
      y = 2 + plus + cnt("moss") + (has(v, "stone") ? 2 : 0);
      break;
    case "kelp":
      y = 3 + plus;
      break;
    case "meadow":
      y = 2 + plus + cnt("meadow");
      break;
    case "tree":
      y = 3 + (v.gardener === "ivo" ? 2 : 0) + cnt("tree") + adj.reduce((s, j) => s + (alive(w, j, "hive") && w.life[j]!.plus ? 1 : 0), 0);
      break;
    case "blossom":
      y = 2 + plus + 3 * cnt("hive") + (has(v, "queen") ? 2 : 0);
      break;
    case "coral":
      y = 3 + plus + 2 * cnt("coral");
      break;
    case "cactus":
      y = (touchesWater(w, i, nb) ? 2 + plus : 6 + plus * 2) + (v.gardener === "sabi" ? 2 : 0);
      break;
    case "fern":
      y = 5 + plus * 2;
      break;
    case "hive":
      y = 1;
      break;
    case "burrow":
      y = plus + cnt("meadow");
      break;
    case "nest":
      y = cnt("tree");
      break;
    case "shoal":
      y = plus + cnt("kelp", "coral");
      break;
    default:
      y = 0;
  }
  if (WATER_LIFE.has(p.id) && has(v, "can")) y += 1;
  if (v.gardener === "marlo" && (p.id === "algae" || p.id === "kelp")) y += 1;
  if (w.terrain[i] === "ash" && !FAUNA.has(p.id)) y += 1;
  y -= adj.reduce((s, j) => s + (w.life[j]?.blight ? 1 : 0), 0);
  return Math.max(0, y);
}

/** Sizes of groups of touching Trees. */
export function forests(w: World, nb = nbOf(w)): number[] {
  const seen = new Uint8Array(w.n);
  const out: number[] = [];
  for (let i = 0; i < w.n; i++) {
    if (seen[i] || !alive(w, i, "tree")) continue;
    let size = 0;
    const st = [i];
    seen[i] = 1;
    while (st.length) {
      const c = st.pop()!;
      size++;
      for (const j of nb[c]!) {
        if (!seen[j] && alive(w, j, "tree")) {
          seen[j] = 1;
          st.push(j);
        }
      }
    }
    out.push(size);
  }
  return out;
}

/** Life the world would gather if the season ended now, before Wonders that scale it. */
export function seasonYield(v: Voyage, w = v.world!): { tiles: number[]; total: number } {
  const nb = nbOf(w);
  const tiles = w.life.map((_, i) => yieldAt(v, w, i, nb));
  let total = tiles.reduce((a, b) => a + b, 0);
  if (has(v, "roots")) total += 6 * forests(w, nb).filter((s) => s >= 4).length;
  if (has(v, "chime")) total += 3 * v.sun;
  if (has(v, "firefly")) total = Math.round(total * 1.1);
  return { tiles, total };
}

/** Change in the season's yield if the card went on tile i: the number shown over each tile while a card is picked. */
export function gainIf(v: Voyage, card: Card, i: number): number {
  const w = v.world!;
  const before = seasonYield(v, w).total;
  const keep = { terrain: w.terrain.slice(), life: w.life.slice(), sun: v.sun };
  v.sun -= costOf(v, card);
  place(v, w, card, i, true);
  const after = seasonYield(v, w).total;
  w.terrain = keep.terrain;
  w.life = keep.life;
  v.sun = keep.sun;
  return after - before;
}

/** Puts a card's effect on the board. `dry` skips life, draws and fx, for previews. */
function place(v: Voyage, w: World, card: Card, i: number, dry = false): void {
  const d = cardDef(card.id);
  const nb = nbOf(w);
  const setT = (j: number, t: Terrain) => {
    w.terrain[j] = t;
    if (!dry) fx("terrain", j);
  };
  switch (card.id) {
    case "spring":
      setT(i, "water");
      return;
    case "thaw":
      setT(i, "water");
      for (const j of nb[i]!) if (w.terrain[j] === "ice" && !w.life[j]) setT(j, "water");
      return;
    case "ashfall":
      setT(i, "ash");
      if (card.plus) for (const j of nb[i]!) if ((w.terrain[j] === "rock" || w.terrain[j] === "sand") && !w.life[j]) setT(j, "ash");
      return;
    case "compost":
      w.life[i] = null;
      if (!dry) {
        fx("clear", i);
        gain(v, card.plus ? 10 : 5, i);
        if (card.plus) drawCards(v, 1);
      }
      return;
    default: {
      const grows = d.kind === "grower" || d.kind === "climax";
      w.life[i] = { id: card.id, plus: card.plus, blight: false } satisfies Piece;
      if (!dry) fx(grows ? "grow" : "plant", i);
    }
  }
}

/** Life gained outside the season tally (Compost, meteors with the Star Net). */
function gain(v: Voyage, n: number, cell = -1): void {
  const w = v.world!;
  w.total += n;
  v.score += Math.round(n * scoreMult(v));
  fx("life", cell, n);
}

export const scoreMult = (v: Voyage): number => 1 + 0.1 * v.bloomLv;

// ---- The bag ----

export function drawCards(v: Voyage, k: number): void {
  for (let n = 0; n < k; n++) {
    if (!v.draw.length) {
      if (!v.discard.length) return;
      v.draw = rand(v, (r) => r.shuffle(v.discard.slice()));
      v.discard = [];
    }
    v.hand.push(v.draw.pop()!);
    fx("draw");
  }
}

export function handSize(v: Voyage): number {
  return HAND + (has(v, "pouch") ? 1 : 0) + (v.obs.pockets ?? 0) - (v.bloomLv >= 7 ? 1 : 0);
}

function sunFor(v: Voyage, season: number): number {
  let s = SUN + (v.gardener === "sabi" && season > 1 ? 1 : 0);
  if (season === 1) s += (has(v, "sundial") ? 1 : 0) + (v.obs.dawn ?? 0);
  return s;
}

/** Deals the first hand of a world. */
export function openSeason(v: Voyage): void {
  const w = v.world!;
  v.sun = sunFor(v, w.season);
  v.treeUsed = false;
  v.pioneerUsed = false;
  w.startTotal = w.total;
  if (w.season === 1 && has(v, "press")) {
    v.bag.push({ id: "blossom", plus: false, temp: true });
    v.hand.push(v.bag.length - 1);
  }
  drawCards(v, handSize(v));
}

/** Plays hand card h on tile i (-1 for cards that need no tile). Returns false if it cannot be played. */
export function play(v: Voyage, h: number, i: number): boolean {
  const w = v.world;
  if (!w || w.bloomed || w.failed || v.step !== "world") return false;
  const idx = v.hand[h];
  if (idx === undefined) return false;
  const card = v.bag[idx]!;
  const cost = costOf(v, card);
  if (cost > v.sun || !canPlay(v, card, i)) return false;
  v.sun -= cost;
  const d = cardDef(card.id);
  if (card.id === "tree") v.treeUsed = true;
  if (d.kind === "pioneer" && has(v, "seedbank")) v.pioneerUsed = true;
  v.hand.splice(h, 1);
  // Cards that draw or give sun wait out the season, so a reshuffle cannot hand them straight back.
  if (card.id === "sprout" || card.id === "sunflare" || (card.id === "compost" && card.plus)) (v.held ??= []).push(idx);
  else v.discard.push(idx);
  switch (card.id) {
    case "sprout":
      drawCards(v, card.plus ? 3 : 2);
      break;
    case "sunflare":
      v.sun += card.plus ? 2 : 1;
      break;
    case "seedwind":
      sow(v, card.plus ? 5 : 3);
      break;
    default:
      place(v, w, card, i);
  }
  track(v);
  return true;
}

/** Seed Wind: the matching pioneer on random bare tiles. */
function sow(v: Voyage, k: number): void {
  const w = v.world!;
  const bare = [...Array(w.n).keys()].filter((i) => !w.life[i]);
  rand(v, (r) => r.shuffle(bare));
  for (const i of bare.slice(0, k)) {
    const t = w.terrain[i]!;
    const id: CardId = t === "water" ? "algae" : t === "sand" ? "dunegrass" : "lichen";
    w.life[i] = { id, plus: false, blight: false };
    fx("sow", i);
  }
}

/** Updates the voyage's best moments from the board. */
export function track(v: Voyage): void {
  const w = v.world;
  if (!w) return;
  const nb = nbOf(w);
  const b = v.best;
  b.forest = Math.max(b.forest, ...forests(w, nb), 0);
  b.water = Math.max(b.water, w.life.filter((p, i) => p && !p.blight && w.terrain[i] === "water").length);
  let reef = 0;
  for (let i = 0; i < w.n; i++) {
    if (alive(w, i, "coral")) reef = Math.max(reef, 1 + nb[i]!.filter((j) => alive(w, j, "coral")).length);
    if (alive(w, i, "blossom")) b.blossom = Math.max(b.blossom, yieldAt(v, w, i, nb));
  }
  b.reef = Math.max(b.reef, reef);
}

// ---- Hazards ----

/** Seasons between meteors on this world; 0 for none. */
export function meteorEvery(v: Voyage, w: World): number {
  let m = 0;
  if (w.wild === "comet") m = 1;
  else if (w.wild === "frost") m = 3;
  else if (w.biome === "ember") m = 3;
  else if (v.gardener === "nyx") m = 3;
  else if (v.bloomLv >= 2) m = 4;
  if (m > 1 && v.bloomLv >= 9) m -= 1;
  return m;
}

export function frostEvery(v: Voyage, w: World): number {
  const f = w.wild === "frost" ? 2 : w.biome === "glacier" ? 3 : 0;
  return f > 2 && v.bloomLv >= 9 ? f - 1 : f;
}

export function droughtEvery(v: Voyage, w: World): number {
  if (v.gardener === "sabi" || w.biome !== "dune" || w.wild) return 0;
  return biomeDef("dune").every - (v.bloomLv >= 9 ? 1 : 0);
}

export function blightEvery(w: World): number {
  return w.wild === "blight" ? 2 : 3;
}

function kill(w: World, i: number, cause: Fx["k"]): void {
  if (w.life[i]) fx("clear", i);
  w.life[i] = null;
  fx(cause, i);
}

function hazards(v: Voyage, r: Rand): void {
  const w = v.world!;
  const nb = nbOf(w);
  const s = w.season;

  // Meteors in flight move a season closer; the ones at 0 land.
  for (const m of w.meteors) m.in--;
  for (const m of w.meteors.filter((x) => x.in <= 0)) {
    const i = m.cell;
    const shield = has(v, "net");
    if (!shield && w.life[i]) kill(w, i, "impact");
    else fx("impact", i);
    if (!w.life[i]) w.terrain[i] = w.terrain[i] === "ice" || w.terrain[i] === "water" ? "water" : "ash";
    w.shards += 2 + (v.obs.magnet ?? 0) * 3 + (v.gardener === "nyx" ? 2 : 0);
    if (shield) gain(v, 15, i);
    if (v.gardener === "nyx") gain(v, 12, i);
    v.best.comets++;
  }
  w.meteors = w.meteors.filter((x) => x.in > 0);

  const me = meteorEvery(v, w);
  // A new meteor lands two seasons on; one that could not land before the world ends is never sighted.
  if (me && s % me === 0 && s + 2 <= w.seasons) {
    // Meteors favour living tiles: they are drawn to warmth.
    const free = [...Array(w.n).keys()].filter((i) => !w.meteors.some((m) => m.cell === i));
    const pick = r.weighted(free.map((i) => [i, w.life[i] ? 3 : 1] as const));
    w.meteors.push({ cell: pick, in: 2 });
    fx("warn", pick);
  }

  const fe = frostEvery(v, w);
  if (fe && s % fe === 0) {
    const edge = [...Array(w.n).keys()].filter((i) => w.terrain[i] !== "ice" && nb[i]!.some((j) => w.terrain[j] === "ice"));
    if (edge.length) {
      const i = r.pick(edge);
      if (w.life[i] && w.life[i]!.id !== "lichen") kill(w, i, "frost");
      else fx("frost", i);
      w.terrain[i] = "ice";
    }
  }

  const de = droughtEvery(v, w);
  if (de && s % de === 0) {
    const edge = [...Array(w.n).keys()].filter((i) => w.terrain[i] === "water" && nb[i]!.some((j) => w.terrain[j] === "sand"));
    if (edge.length) {
      const i = r.pick(edge);
      if (w.life[i]) kill(w, i, "drought");
      else fx("drought", i);
      w.terrain[i] = "sand";
    }
  }

  // Blight wakes at Bloom 5, then spreads from a blighted tile to a living neighbour.
  const lit = (i: number) => !!w.life[i] && !w.life[i]!.blight;
  if (v.bloomLv >= 5 && s === 4 && !w.life.some((p) => p?.blight)) {
    const live = [...Array(w.n).keys()].filter(lit);
    if (live.length) {
      const i = r.pick(live);
      w.life[i]!.blight = true;
      fx("blight", i);
    }
  }
  if (!has(v, "lantern") && s % blightEvery(w) === 0) {
    const src = [...Array(w.n).keys()].filter((i) => w.life[i]?.blight && nb[i]!.some(lit));
    if (src.length) {
      const from = r.pick(src);
      const to = r.pick(nb[from]!.filter(lit));
      w.life[to]!.blight = true;
      fx("blight", to);
    }
  }

  if (has(v, "totem") && s % 3 === 0) {
    const dry = [...Array(w.n).keys()].filter((i) => w.terrain[i] === "sand" && !w.life[i] && nb[i]!.some((j) => w.terrain[j] === "water"));
    if (dry.length) {
      const i = r.pick(dry);
      w.terrain[i] = "water";
      fx("terrain", i);
    }
  }
}

/** Nests sow Lichen on a touching bare tile each season. */
function nests(v: Voyage, r: Rand): void {
  const w = v.world!;
  const nb = nbOf(w);
  for (let i = 0; i < w.n; i++) {
    if (!alive(w, i, "nest")) continue;
    const bare = nb[i]!.filter((j) => !w.life[j] && (w.terrain[j] === "rock" || w.terrain[j] === "ice" || w.terrain[j] === "ash"));
    if (!bare.length) continue;
    const j = r.pick(bare);
    w.life[j] = { id: "lichen", plus: false, blight: false };
    fx("sow", j);
  }
}

/**
 * Ends the season: every tile yields, hazards strike, then the world blooms,
 * fails, or deals the next hand.
 */
export function endSeason(v: Voyage): void {
  const w = v.world;
  if (!w || w.bloomed || w.failed || v.step !== "world") return;
  const { tiles, total } = seasonYield(v, w);
  tiles.forEach((y, i) => {
    if (y > 0) fx("yield", i, y);
  });
  const start = w.startTotal ?? w.total;
  w.total += total;
  v.score += Math.round(total * scoreMult(v));

  rand(v, (r) => {
    nests(v, r);
    hazards(v, r);
  });
  // The season's Life includes Compost plays and meteor gains, not only the tiles' yield.
  const season = w.total - start;
  w.gained.push(season);
  v.best.season = Math.max(v.best.season, season);
  track(v);

  v.discard.push(...v.hand, ...(v.held ?? []));
  v.hand = [];
  v.held = [];
  dropTemp(v);

  if (w.total >= w.target) {
    w.bloomed = true;
    fx("bloom");
    return;
  }
  if (w.season >= w.seasons) {
    w.failed = true;
    fx("fail");
    return;
  }
  w.season++;
  openSeason(v);
}

/** Removes Pressed Flower's temporary cards once they are discarded, keeping bag indices valid. */
export function dropTemp(v: Voyage): void {
  const gone = new Set<number>();
  v.bag.forEach((c, i) => {
    if (c.temp && !v.hand.includes(i)) gone.add(i);
  });
  if (!gone.size) return;
  const map = new Map<number, number>();
  const bag: Card[] = [];
  v.bag.forEach((c, i) => {
    if (gone.has(i)) return;
    map.set(i, bag.length);
    bag.push(c);
  });
  const re = (xs: number[]) => xs.filter((i) => !gone.has(i)).map((i) => map.get(i)!);
  v.bag = bag;
  v.draw = re(v.draw);
  v.hand = re(v.hand);
  v.discard = re(v.discard);
  if (v.held) v.held = re(v.held);
}

/** Seasons left after this one. */
export const seasonsLeft = (w: World): number => Math.max(0, w.seasons - w.season);

export function lifeCount(w: World): number {
  return w.life.filter((p) => p && !p.blight).length;
}
