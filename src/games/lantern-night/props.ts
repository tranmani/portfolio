import { onGround } from "./shape";
import { edictMods } from "./weekly";
import { K, R, fx, pickupReach, type Item, type Prop, type World } from "./world";
import { flashPowder } from "./combat";

/**
 * Generation 7: paper lanterns and shrine urns stand at the edge of the light,
 * and the keeper breaks one by walking into it for what it holds. Ember coins
 * fall from elites, bosses and props; they are meta gold, apart from the score.
 */

/** Seconds between props, at least and at most. */
const PROP_GAP = 25;
const PROP_GAP_MORE = 15;
/** Props standing at once. */
const PROP_MAX = 3;
/** How close the keeper must come to break a prop. */
export const PROP_R = 16;
/** Coins on the ground at once; past this a new drop joins an old stack. */
const COIN_CAP = 40;
/** How near an old stack must lie to take a new drop once the ground is full. */
const COIN_JOIN = 60;

type Loot = "heart" | "magnet" | "bomb" | "coin";

/** What each prop holds, as weights. A lantern leans to hearts and magnets, an urn to coins. */
const LOOT: Record<Prop["k"], [Loot, number][]> = {
  lantern: [
    ["heart", 30],
    ["magnet", 20],
    ["coin", 40],
    ["bomb", 10],
  ],
  urn: [
    ["coin", 50],
    ["bomb", 20],
    ["heart", 15],
    ["magnet", 15],
  ],
};

function pick(t: [Loot, number][]): Loot {
  let n = R.next() * t.reduce((a, [, v]) => a + v, 0);
  for (const [k, v] of t) {
    n -= v;
    if (n < 0) return k;
  }
  return t[t.length - 1]![0];
}

/** Drops a stack of `v` coins; with too many on the ground it joins the nearest old one. */
export function dropCoins(w: World, x: number, y: number, v: number): void {
  if (w.coins === undefined || v <= 0) return;
  [x, y] = onGround(w, x, y, 6);
  // A stack picked up this step is marked NaN until the item sweep; it is no home for new coins.
  const coins = w.items.filter((it) => it.k === "coin" && !Number.isNaN(it.x));
  if (coins.length >= COIN_CAP) {
    const d2 = (c: Item, px: number, py: number) => (c.x - px) ** 2 + (c.y - py) ** 2;
    let best = coins[0]!;
    for (const c of coins) if (d2(c, x, y) < d2(best, x, y)) best = c;
    // A stack close by takes the new coins. Otherwise the stack farthest from the
    // keeper moves here with its coins, so a fresh drop is never stranded offscreen.
    // When every stack is already flying to the keeper, the new coins ride the nearest one.
    if (d2(best, x, y) > COIN_JOIN * COIN_JOIN) {
      // A stack a Magnet is already pulling is left alone; it is on its way to the keeper.
      const idle = coins.filter((c) => !c.pull);
      if (idle.length) {
        best = idle[0]!;
        for (const c of idle) if (d2(c, w.x, w.y) > d2(best, w.x, w.y)) best = c;
        best.x = x;
        best.y = y;
      }
    }
    best.v = (best.v ?? 1) + v;
    best.big = best.v >= 3;
    return;
  }
  w.items.push({ x, y, k: "coin", big: v >= 3, v });
}

/** Coins an elite drops: one, sometimes two with Luck. A boss drops a handful. */
export function killCoins(w: World, x: number, y: number, elite: boolean, boss: boolean): void {
  if (w.coins === undefined) return;
  if (boss) dropCoins(w, x, y, 4 + Math.floor(R.next() * 3));
  else if (elite) dropCoins(w, x, y, R.chance(0.2 * K.st.luck) ? 2 : 1);
}

/** Props come and go at the edge of the light; walking into one breaks it. */
export function stepProps(w: World, lightR: number): void {
  const props = w.props;
  if (!props) return;
  if (w.t >= (w.nextProp ?? 0)) {
    w.nextProp = w.t + PROP_GAP + R.next() * PROP_GAP_MORE;
    if (props.length < PROP_MAX && !w.arena) {
      // A wall can pull an outward spot back to the keeper's feet (a court corner);
      // such a prop would break at once, so try another direction, and skip if none fits.
      for (let tries = 0; tries < 4; tries++) {
        const a = R.next() * Math.PI * 2;
        const d = lightR * (0.9 + R.next() * 0.2);
        const [x, y] = onGround(w, w.x + Math.cos(a) * d, w.y + Math.sin(a) * d, 12);
        if ((x - w.x) ** 2 + (y - w.y) ** 2 < (lightR * 0.5) ** 2) continue;
        props.push({ x, y, k: R.chance(0.6) ? "lantern" : "urn" });
        break;
      }
    }
  }
  // A prop left far behind is gone, so the three on the map are always ones the keeper can reach.
  const far = lightR * 3.5;
  for (let i = props.length - 1; i >= 0; i--) {
    const p = props[i]!;
    const d2 = (p.x - w.x) ** 2 + (p.y - w.y) ** 2;
    if (d2 > far * far) props.splice(i, 1);
    else if (d2 <= PROP_R * PROP_R) {
      props.splice(i, 1);
      breakProp(w, p);
    }
  }
}

function breakProp(w: World, p: Prop): void {
  fx(w, p.x, p.y, 10, p.k === "lantern" ? "#ffcf7a" : "#c9b48f", 110, 3);
  w.ev.push({ t: "prop", k: p.k });
  // Drought (a Weekly edict): props hold no hearts either.
  const loot = pick(edictMods(w).heart > 0 ? LOOT[p.k] : LOOT[p.k].filter(([k]) => k !== "heart"));
  if (loot === "coin") {
    const v = p.k === "urn" ? 3 + Math.floor(R.next() * 3) : 2 + Math.floor(R.next() * 2);
    // The stack bursts into a few piles a step away, for the keeper to sweep up.
    const piles = Math.min(3, v);
    for (let i = 0; i < piles; i++) {
      const a = R.next() * Math.PI * 2;
      dropCoins(w, p.x + Math.cos(a) * 14, p.y + Math.sin(a) * 14, Math.floor(v / piles) + (i < v % piles ? 1 : 0));
    }
  } else if (loot === "bomb") flashPowder(w);
  else {
    const it: Item = { x: p.x, y: p.y, k: loot, big: false };
    [it.x, it.y] = onGround(w, p.x, p.y, 6);
    w.items.push(it);
  }
}

/**
 * Coins drift to the keeper once inside the magnet's reach (or after a Magnet),
 * and count into the run's coins when they arrive.
 */
export function stepCoins(w: World, dt: number): void {
  if (w.coins === undefined) return;
  const mag = pickupReach(w);
  for (const it of w.items) {
    if (it.k !== "coin") continue;
    const dx = w.x - it.x;
    const dy = w.y - it.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < mag) it.pull = true;
    if (!it.pull) continue;
    const sp = 240 + Math.max(0, 400 - d);
    it.x += (dx / d) * Math.min(d, sp * dt);
    it.y += (dy / d) * Math.min(d, sp * dt);
    if (d < 12) {
      const v = it.v ?? 1;
      w.coins += v;
      w.ev.push({ t: "coin", v });
      it.x = Number.NaN;
    }
  }
}
