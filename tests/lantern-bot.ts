import { DAWN, offers, type KeeperId, type Levels, type Offer, lv } from "../src/games/lantern-night/content";
import { newWorld, statsOf, step, takeRelic, withRng, type World } from "../src/games/lantern-night/sim";
import { skillReady } from "../src/games/lantern-night/skills";
import { newShadow } from "../src/games/lantern-night/shadow";
import { RACE_VIEW, draftBanned, raceView } from "../src/games/lantern-night/world";
import { starSlots, takeStar } from "../src/games/lantern-night/constellations";

/** How the bot answers a constellation offer: fuse the first pair offered, or keep them apart. */
export const BOT = { star: true };

/**
 * A plain bot for Lantern Night, used by the tests and by the balance report.
 * It kites away from the crowd, drifts toward XP when it is safe, and takes
 * level-up offers by a simple greedy rule. It is not a good player; it shows
 * whether a night can be won and how the numbers move between versions.
 */

export interface NightResult {
  t: number;
  /** A constellation was fused (rules generation 8). */
  star?: boolean;
  won: boolean;
  /** Still alive at the cutoff: not a win yet, not a loss either. */
  alive: boolean;
  level: number;
  kills: number;
  /** Bosses felled. */
  bosses: number;
  bonds: number;
  relics: number;
  awake: number;
  /** Lantern skill casts (generation 5). */
  casts: number;
}

export function pick(w: World, list: Offer[]): Offer {
  const score = (o: Offer): number => {
    if (o.t === "limit") return 4.5;
    if (o.t === "weapon") return o.level > 1 ? 4 + o.level * 0.1 : 3.5;
    if (o.t === "charm") return o.level > 1 ? 3 : 2.5;
    return o.t === "heal" && w.hp < statsOf(w).maxHp * 0.5 ? 6 : 0;
  };
  return list.reduce((a, b) => (score(b) > score(a) ? b : a));
}

export function takeOffer(w: World, o: Offer): void {
  if (o.t === "weapon") w.weapons[o.id] = Math.max(lv(w.weapons, o.id), o.level);
  else if (o.t === "charm") {
    w.charms[o.id] = Math.max(lv(w.charms, o.id), o.level);
    if (o.id === "heart") w.hp += 20;
  } else if (o.t === "limit") w.limit[o.id] = lv(w.limit, o.id) + 1;
  else if (o.t === "heal") w.hp = Math.min(statsOf(w).maxHp, w.hp + 40);
  else w.gold += 500;
}

export function steer(w: World): [number, number] {
  // Push away from anything close, weighted by how dangerous it is.
  let ax = 0;
  let ay = 0;
  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    const dx = w.x - e.x;
    const dy = w.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const reach = e.r + (e.boss ? 120 : 55);
    if (d > reach) continue;
    const k = ((reach - d) / reach) ** 2 * (e.boss ? 4 : e.elite ? 2 : 1);
    ax += (dx / d) * k;
    ay += (dy / d) * k;
  }
  for (const s of w.shots) {
    if (s.k !== "orb") continue;
    const dx = w.x - s.x;
    const dy = w.y - s.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 60) {
      ax += (dx / d) * 1.5 * (1 - d / 60);
      ay += (dy / d) * 1.5 * (1 - d / 60);
    }
  }
  // Step out of ember rain circles before they land.
  for (const f of w.om?.falls ?? []) {
    const dx = w.x - f.x;
    const dy = w.y - f.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < f.r + 12) {
      ax += (dx / d) * 2;
      ay += (dy / d) * 2;
    }
  }
  // Step out of a boss's warnings, as a player reads them (the summon circles are harmless).
  for (const wn of w.warns ?? []) {
    if (wn.sp) continue;
    let px: number;
    let py: number;
    let room: number;
    if (wn.k === "circle") {
      px = w.x - wn.x;
      py = w.y - wn.y;
      room = wn.r + 14 - Math.hypot(px, py);
    } else {
      const ux = Math.cos(wn.a);
      const uy = Math.sin(wn.a);
      const along = (w.x - wn.x) * ux + (w.y - wn.y) * uy;
      if (along < -14 || along > wn.len + 14) continue;
      const side = (w.x - wn.x) * -uy + (w.y - wn.y) * ux;
      px = -uy * (side || 1);
      py = ux * (side || 1);
      room = wn.r + 14 - Math.abs(side);
    }
    if (room <= 0) continue;
    const pl = Math.hypot(px, py) || 1;
    ax += (px / pl) * 3;
    ay += (py / pl) * 3;
  }
  // Inside a boss arena, stay off the ring so the boss cannot pin the keeper there.
  const ar = w.arena;
  if (ar) {
    const dx = ar.x - w.x;
    const dy = ar.y - w.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > ar.r - 60) {
      ax += (dx / d) * ((d - (ar.r - 60)) / 30);
      ay += (dy / d) * ((d - (ar.r - 60)) / 30);
    }
  }
  // Pull toward the nearest XP or item.
  let gx = 0;
  let gy = 0;
  let best = 300 * 300;
  for (const g of w.gems) {
    const d = (g.x - w.x) ** 2 + (g.y - w.y) ** 2;
    if (d < best) {
      best = d;
      gx = g.x - w.x;
      gy = g.y - w.y;
    }
  }
  // Items count as twice as close as gems, but the nearest one still wins.
  for (const it of w.items) {
    const d = (it.x - w.x) ** 2 + (it.y - w.y) ** 2;
    if (d < 500 * 500 && d / 4 < best) {
      best = d / 4;
      gx = it.x - w.x;
      gy = it.y - w.y;
    }
  }
  // A lantern shrine wins over loot while it lasts.
  for (const s of w.om?.shrines ?? []) {
    gx = s.x - w.x;
    gy = s.y - w.y;
  }
  const gl = Math.hypot(gx, gy) || 1;
  // Without anything to chase, walk a wide circle so the crowd trails behind.
  // In an arena the circle is around its middle, smaller than the ring.
  const cx = w.x - (ar?.x ?? 0);
  const cy = w.y - (ar?.y ?? 0);
  const ang = Math.atan2(cy, cx) + Math.PI / 2;
  const back = Math.hypot(cx, cy) > (ar ? 120 : 300) ? -0.5 : 0;
  const ox = Math.cos(ang) * 0.4 + (cx / (Math.hypot(cx, cy) || 1)) * back;
  const oy = Math.sin(ang) * 0.4 + (cy / (Math.hypot(cx, cy) || 1)) * back;
  const mx = ax * 3 + (gx / gl) * (gx || gy ? 0.8 : 0) + ox;
  const my = ay * 3 + (gy / gl) * (gx || gy ? 0.8 : 0) + oy;
  const l = Math.hypot(mx, my) || 1;
  return [mx / l, my / l];
}

/** Generation 5: casts the skill when a player would, in a crowd, at low HP, or near a boss. */
export function useSkill(w: World): void {
  if (!w.sk || !skillReady(w)) return;
  let close = 0;
  let boss = false;
  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    const d2 = (e.x - w.x) ** 2 + (e.y - w.y) ** 2;
    if (d2 < 110 * 110) close++;
    if (e.boss && d2 < 220 * 220) boss = true;
  }
  const low = w.hp < statsOf(w).maxHp * (w.keeper === "ivy" ? 0.6 : 0.5);
  const crowd = close >= (w.keeper === "oren" ? 6 : 8);
  const loot = w.keeper === "sable" && w.gems.length >= 25;
  if (crowd || low || boss || loot) w.sk.want = true;
}

export function playNight(keeper: KeeperId, moon: number, seed: number, minutes = 15, mode: "dusk" | "endless" = "dusk", gen = 2, skillLv = 1, night = 1, shop: Levels = {}): NightResult {
  const w = newWorld(mode, keeper, moon, seed, shop, gen, skillLv, night);
  w.viewR = 420;
  // Same fixed step as the browser loop.
  const dt = 1 / 60;
  // Survival gets 30s of grace to finish the final boss; Endless trials stop on time.
  const end = w.t + minutes * 60 + (mode === "dusk" && w.t + minutes * 60 >= DAWN ? 30 : 0);
  while (!w.dead && w.t < end && !(mode === "dusk" && w.dawn)) {
    // Owed picks come first, as in the game, which opens them before the next step.
    // That covers Endless's opening picks too. A tick that ends the run hands out
    // nothing, since the loop stops on death or dawn before it gets back here.
    // Same order as the game: a constellation, boss relics, then level-ups. From
    // generation 8 a boss's relic comes when the bot reaches its chest, as in the game.
    if (w.starOffer?.length) takeStar(w, BOT.star ? w.starOffer[0]! : null);
    while (w.relicOffer.length) takeRelic(w, w.relicOffer[0]!);
    while (w.pending > 0) {
      const list = withRng(w, (r) => offers(r, w.weapons, w.charms, statsOf(w).luck, w.awake, w.limit, draftBanned(w), w.gen, starSlots(w)));
      takeOffer(w, pick(w, list));
      w.pending--;
    }
    const [mx, my] = steer(w);
    useSkill(w);
    step(w, dt, mx, my);
    w.ev = [];
  }
  return { t: Math.round(w.t - w.t0), won: w.dawn && !w.dead,
    alive: !w.dead && !w.dawn, level: w.level, kills: w.kills, bosses: w.bosses, bonds: w.bonds.length, relics: w.relics.length, awake: w.awake.length, casts: w.sk?.n ?? 0, star: !!w.star };
}

/** A Long Shadow played by the same bot: the damage it deals, and whether it lasted the three minutes. */
export function playShadow(keeper: KeeperId, seed: number, gen = 7, skillLv = 1, shop: Levels = {}): { dmg: number; over: boolean; t: number; awake: number; level: number } {
  const w = newShadow(keeper, seed, shop, gen, skillLv);
  // The game fixes a race's reach, so the bot plays at the same one.
  w.viewR = RACE_VIEW;
  w.view = raceView();
  const dt = 1 / 60;
  while (!w.dead && !w.over) {
    w.ev = [];
    if (w.starOffer?.length) takeStar(w, BOT.star ? w.starOffer[0]! : null);
    while (w.pending > 0) {
      const list = withRng(w, (r) => offers(r, w.weapons, w.charms, statsOf(w).luck, w.awake, w.limit, draftBanned(w), w.gen, starSlots(w)));
      takeOffer(w, pick(w, list));
      w.pending--;
    }
    const [mx, my] = steer(w);
    useSkill(w);
    step(w, dt, mx, my);
  }
  return { dmg: Math.floor(w.dmg ?? 0), over: !!w.over, t: Math.round(w.t), awake: w.awake.length, level: w.level };
}
