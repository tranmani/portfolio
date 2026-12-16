import { CHARMS, WEAPONS, WEAPON_MAX, canAwaken, lv, weaponById, xpNeed } from "./content";
import { edictMods } from "./weekly";
import { onGround } from "./shape";
import { RELICS } from "./bonds";
import { xpBoost } from "./omens";
import { compact } from "../core/canvas";
import { aliveV } from "./grid";
import { K, R, pickupReach, statsOf, withRng, type Prize, type World } from "./world";
import { flashPowder } from "./combat";
import { stepCoins } from "./props";
import { BEAD, CHART, LODESTONE, MAP, tv } from "./trinkets";
import { forkXp } from "./workshop";
import { STAR_GEN, offerStars } from "./constellations";

/** What the night drops and the keeper picks up: XP, hearts, magnets, chests, coins and boss relics. */

/**
 * Drops an XP gem. With too many on the ground the value folds into an old gem,
 * unless `here` is set (a reward that must land where it is shown): then the old
 * gem's value moves into the new one instead, so no XP is lost either way.
 */
export function dropGem(w: World, x: number, y: number, v: number, here = false): void {
  [x, y] = onGround(w, x, y, 6);
  if (w.gems.length >= 320) {
    const i = Math.floor(R.next() * w.gems.length);
    const g = w.gems[i]!;
    if (!here) {
      g.v += v;
      return;
    }
    v += g.v;
    w.gems[i] = w.gems[w.gems.length - 1]!;
    w.gems.pop();
  }
  w.gems.push({ x, y, v, pull: false });
}

/**
 * Upgrades a chest holds from generation 4: an elite chest 1 to 3, a boss chest
 * 3 to 5, with Luck raising the odds of each extra one.
 */
function chestSize(big: boolean, luck: number): number {
  let n = big ? 3 : 1;
  if (R.chance((big ? 0.4 : 0.2) * luck)) {
    n++;
    if (R.chance((big ? 0.3 : 0.25) * luck)) n++;
  }
  return n;
}

/**
 * Opens a chest: an evolution when one is ready (always from a boss chest), then
 * random ranks for what the keeper already carries. Everything is decided here,
 * with the run's own random numbers, so the reveal on screen only shows it.
 */
export function openChest(w: World, big: boolean, boss = false): void {
  w.chests++;
  const g4 = w.gen >= 4;
  const luck = K.st.luck;
  const prizes: Prize[] = [];
  const ready = canAwaken(w.weapons, w.charms, w.awake);
  if (ready.length && (big || R.chance(0.25 * luck))) {
    const id = ready[Math.floor(R.next() * ready.length)]!;
    w.awake.push(id);
    w.ev.push({ t: "awake", id });
    prizes.push({ k: "awake", id });
    // Before generation 4 an evolution was the whole chest (and left the stats as they were).
    if (!g4) {
      w.ev.push({ t: "chest", text: `${weaponById(id).awake} evolved!`, big, prizes });
      return;
    }
  }
  // Generation 8: a boss chest offers to fuse a pair of evolved weapons (after this chest's own evolution).
  if (big) offerStars(w);
  // Star Chart: a chance of one more prize (generation 4 on, where chests hold several).
  const extra = g4 && tv(w.shop, "chart", CHART) > 0 && R.chance(tv(w.shop, "chart", CHART)) ? 1 : 0;
  const n = g4 ? chestSize(big, luck) - prizes.length + extra : big ? 3 : R.chance(0.15 * luck) ? 3 : 1;
  const names: string[] = [];
  // Long Shadow has no XP or coins, so a chest never spends a slot on Moth Lure past rank 1.
  const skip = w.mode === "shadow" ? ["moth"] : [];
  for (let i = 0; i < n; i++) {
    const opts: [string, "w" | "c"][] = [];
    for (const x of WEAPONS) if (lv(w.weapons, x.id) > 0 && lv(w.weapons, x.id) < WEAPON_MAX) opts.push([x.id, "w"]);
    for (const x of CHARMS) if (lv(w.charms, x.id) > 0 && lv(w.charms, x.id) < x.max && !skip.includes(x.id)) opts.push([x.id, "c"]);
    if (!opts.length) break;
    const [id, t] = opts[Math.floor(R.next() * opts.length)]!;
    if (t === "w") {
      w.weapons[id] = lv(w.weapons, id) + 1;
      names.push(WEAPONS.find((x) => x.id === id)!.name);
      prizes.push({ k: "weapon", id, level: w.weapons[id]! });
    } else {
      w.charms[id] = lv(w.charms, id) + 1;
      names.push(CHARMS.find((x) => x.id === id)!.name);
      prizes.push({ k: "charm", id, level: w.charms[id]! });
      if (id === "heart") w.hp += 20;
    }
  }
  let text: string;
  // Long Shadow scores only the damage dealt, so a chest there never pays score:
  // a slot with nothing left to rank up heals instead.
  const score = w.mode !== "shadow";
  if (!prizes.length && !score) {
    w.hp = statsOf(w).maxHp;
    prizes.push({ k: "heal" });
    text = "Chest: full HP";
  } else if (!prizes.length) {
    // Generation 4 pays every slot of a maxed build too (never less than before),
    // so taking the last rank before a boss chest never costs score.
    const v = g4 ? Math.max(800, 400 * n) : 800;
    w.gold += v;
    w.hp = K.st.maxHp;
    prizes.push({ k: "heal" }, { k: "gold", v });
    text = `Chest: +${v} Score, full HP`;
  } else {
    // A pack with nothing left to rank up still pays for every slot.
    const empty = n - names.length;
    if (g4 && empty > 0 && score) {
      w.gold += 400 * empty;
      prizes.push({ k: "gold", v: 400 * empty });
    } else if (g4 && empty > 0) {
      // Healed to the cap after this chest's own ranks, Warm Heart included.
      w.hp = statsOf(w).maxHp;
      prizes.push({ k: "heal" });
    }
    text = `Chest: ${[...prizes.flatMap((p) => (p.k === "awake" ? [`${weaponById(p.id).awake} evolved`] : [])), ...names].join(", ")}${names.length ? " up" : ""}`;
  }
  w.ev.push({ t: "chest", text, big, prizes });
  K.st = statsOf(w);
  // Generation 8: a boss's relic choice comes with its chest, after the constellation.
  if (boss && w.gen >= STAR_GEN) queueRelics(w);
}

/** A boss's relic choice: offered now, or after the one already on offer. */
export function queueRelics(w: World): void {
  if (w.relicOffer.length) w.relicDue++;
  else rollRelics(w);
}

/** Offers three relics the run does not have yet. */
export function rollRelics(w: World): void {
  const left = RELICS.map((r) => r.id as string).filter((id) => !w.relics.includes(id));
  if (!left.length) return;
  while (w.relicOffer.length < 3 && left.length) w.relicOffer.push(left.splice(Math.floor(R.next() * left.length), 1)[0]!);
  w.ev.push({ t: "relic" });
}

/** The player picks a relic: apply it, then open any choice still owed. */
export function takeRelic(w: World, id: string): void {
  if (!w.relicOffer.includes(id)) return;
  if (!w.relics.includes(id)) w.relics.push(id);
  w.relicOffer = [];
  if (id === "shell") w.hp += 40;
  if (w.relicDue > 0) {
    w.relicDue--;
    withRng(w, () => rollRelics(w));
  }
}

export function stepPickups(w: World, dt: number): void {
  const mag = pickupReach(w);
  const mag2 = mag * mag;
  let got = 0;
  for (const g of w.gems) {
    const dx = w.x - g.x;
    const dy = w.y - g.y;
    const d2 = dx * dx + dy * dy;
    if (!g.pull && d2 < mag2) g.pull = true;
    if (g.pull) {
      const d = Math.sqrt(d2) || 1;
      const sp = 260 + Math.max(0, 400 - d);
      g.x += (dx / d) * sp * dt;
      g.y += (dy / d) * sp * dt;
      if (d < 12) {
        got += g.v;
        g.v = 0;
      }
    }
  }
  if (got) {
    compact(w.gems, aliveV);
    w.xp += got * K.st.luck * xpBoost(w) * forkXp(w.shop) * (1 + tv(w.shop, "map", MAP)) * edictMods(w).xp;
    w.gold += got;
    while (w.xp >= xpNeed(w.level, w.gen)) {
      w.xp -= xpNeed(w.level, w.gen);
      w.level++;
      w.pending++;
      w.ev.push({ t: "level" });
    }
  }
  stepCoins(w, dt);
  for (const it of w.items) {
    // Coins drift in and count themselves (stepCoins).
    if (it.k === "coin") continue;
    const d2 = (it.x - w.x) ** 2 + (it.y - w.y) ** 2;
    if (d2 > 22 * 22) continue;
    if (it.k === "heart") {
      w.hp = Math.min(K.st.maxHp, w.hp + 30 + tv(w.shop, "bead", BEAD));
      w.ev.push({ t: "heart" });
    } else if (it.k === "magnet") {
      for (const g of w.gems) g.pull = true;
      for (const c of w.items) if (c.k === "coin") c.pull = true;
      // Lodestone: a magnet also heals.
      const heal = tv(w.shop, "lodestone", LODESTONE);
      if (heal > 0) {
        w.hp = Math.min(K.st.maxHp, w.hp + heal);
        w.ev.push({ t: "heart" });
      }
      w.ev.push({ t: "event", text: "Magnet: all XP collected" });
    } else if (it.k === "bomb") flashPowder(w);
    else openChest(w, it.big, !!it.boss);
    it.x = Number.NaN;
  }
  if (w.items.some((it) => Number.isNaN(it.x))) w.items = w.items.filter((it) => !Number.isNaN(it.x));
}
