import { ENEMIES, PACE_GEN, lv, moonMods, type EnemyKind } from "./content";
import { edictMods } from "./weekly";
import { limitDmg } from "./bonds";
import { spawn } from "./spawn";
import { omenKill, type OmenHooks } from "./omens";
import { K, R, fx, type Enemy, type World } from "./world";
import { STAR_DMG, STAR_GEN, inStar } from "./constellations";
import { dropGem, queueRelics } from "./pickups";
import { bossGone } from "./bosses";
import { finalBoss } from "./nights";
import { onGround } from "./shape";
import { killCoins } from "./props";
import { BELL, HOOK, LOCKET, LOCKET_AT, STUB, tv } from "./trinkets";
import { palGuard } from "./companions";

/** Damage both ways: hits on shadows, kills and their drops, and hits on the keeper. */

/**
 * Hooks for the renderer's effects: damage numbers and death pops. They only
 * watch; the night plays the same with or without them.
 */
export const watch: {
  hit: ((x: number, y: number, dmg: number, big: boolean, crit: boolean) => void) | null;
  kill: ((x: number, y: number, k: EnemyKind, r: number, elite: boolean) => void) | null;
} = { hit: null, kill: null };

export function hit(w: World, e: Enemy, dmg: number, knock = 0, fromX = w.x, fromY = w.y, canCrit = true): void {
  if (e.hp <= 0) return;
  if (e.hp < e.max / 2 && w.relics.includes("sickle")) dmg *= 1.3;
  if (e.ax === "warded") dmg *= 0.55;
  const crit = canCrit && R.chance(K.st.crit);
  if (crit) dmg *= K.st.critDmg;
  // Long Shadow: the boss cannot fall, and what it takes is the score.
  if (e.boss && w.dmg !== undefined) w.dmg += dmg;
  else e.hp -= dmg;
  watch.hit?.(e.x, e.y - e.r, dmg, e.boss || e.elite || crit, crit);
  e.flash = 0.08;
  if (knock > 0 && !e.boss) {
    const dx = e.x - fromX;
    const dy = e.y - fromY;
    const l = Math.hypot(dx, dy) || 1;
    const k = e.k === "brute" || e.elite ? knock * 0.35 : knock;
    e.kx += (dx / l) * k * 4;
    e.ky += (dy / l) * k * 4;
  }
  if (e.hp <= 0) kill(w, e);
}

export function kill(w: World, e: Enemy): void {
  w.kills++;
  watch.kill?.(e.x, e.y, e.k, e.r, e.elite);
  w.codex[e.k] = (w.codex[e.k] ?? 0) + 1;
  const st = K.st;
  const d = ENEMIES[e.k];
  fx(w, e.x, e.y, e.boss ? 40 : e.elite ? 14 : 5, e.elite ? "#ffd36b" : "#b8b0ff", e.boss ? 200 : 90);
  // A flyer can die over the river or beyond the court wall; what it drops lands where the keeper can reach.
  const [gx, gy] = onGround(w, e.x, e.y);
  // Long Shadow has no XP: its build comes from the draft.
  if (w.mode !== "shadow") dropGem(w, gx, gy, e.xp);
  if (e.elite) {
    w.items.push({ x: gx, y: gy, k: "chest", big: false });
    // Generation 12: an elite also drops a magnet, which gathers the sparks left behind while kiting.
    if (w.gen >= PACE_GEN && w.mode !== "shadow") {
      // Beside the chest, on the first side the ground allows: at a rail or wall the
      // clamp would put it on the chest itself.
      let [mx, my] = onGround(w, gx + 18, gy);
      for (const [ox, oy] of [[-18, 0], [0, 18], [0, -18]]) {
        if (Math.hypot(mx - gx, my - gy) >= 12) break;
        [mx, my] = onGround(w, gx + ox, gy + oy);
      }
      w.items.push({ x: mx, y: my, k: "magnet", big: false });
    }
  }
  else if (!e.boss && R.chance(0.004 * st.luck * moonMods(w.moon).heart * edictMods(w).heart)) w.items.push({ x: gx, y: gy, k: "heart", big: false });
  // A magnet only gathers XP, which Long Shadow does not have.
  else if (!e.boss && w.mode !== "shadow" && R.chance(0.0015 * st.luck)) w.items.push({ x: gx, y: gy, k: "magnet", big: false });
  else if (!e.boss && w.gen >= 3 && R.chance(0.0008 * st.luck * (1 + tv(w.shop, "hook", HOOK)))) w.items.push({ x: gx, y: gy, k: "bomb", big: false });
  // Generation 7: elites and bosses also drop ember coins.
  if (w.coins !== undefined && (e.elite || e.boss)) killCoins(w, gx, gy, e.elite, e.boss);
  // Bell Charm: an elite's death rings back as health.
  if (e.elite && tv(w.shop, "bell", BELL) > 0 && !w.dead) w.hp = Math.min(st.maxHp, w.hp + tv(w.shop, "bell", BELL));
  if (w.relics.includes("bloom") && w.kills % 8 === 0) w.hp = Math.min(K.st.maxHp, w.hp + 1);
  if (e.k === "splitter") {
    for (let i = 0; i < 2; i++) spawn(w, "wisp", e.x + (i ? 8 : -8), e.y);
  }
  if (e.ax || e.rich !== undefined) omenKill(w, e, HOOKS);
  if (e.boss) {
    w.bosses++;
    if (w.gen >= 3) bossGone(w, e);
    w.items.push({ x: gx, y: gy, k: "chest", big: true, boss: true });
    for (let i = 0; i < 12; i++) dropGem(w, gx + (R.next() - 0.5) * 60, gy + (R.next() - 0.5) * 60, Math.ceil(d.xp / 6));
    w.ev.push({ t: "bossdown", k: e.k });
    // Every boss offers a choice of three relics the run does not have yet. From
    // generation 8 the choice comes with the boss's chest (openChest), after any
    // constellation that chest offers.
    if (w.gen < STAR_GEN) queueRelics(w);
    if (e.k === finalBoss(w.night) && !w.dawn && w.mode !== "endless") {
      w.dawn = true;
      w.ev.push({ t: "dawn" });
    }
  }
  w.ev.push({ t: "kill", boss: e.boss });
}

/** What the omens may do to the night, lent so they never reach into this module's state. */
export const HOOKS: OmenHooks = {
  hurt: (w, n) => hurt(w, n, null),
  hit: (w, e, dmg, x, y) => hit(w, e, dmg, 20, x, y),
  gem: (w, x, y, v) => dropGem(w, x, y, v),
};

export function hurt(w: World, amount: number, src: Enemy | null): void {
  // Generation 5: the Vault leap and the Bell Ward take no damage at all.
  if (w.inv > 0 || w.dead || (w.sk && w.sk.safe > 0)) return;
  // The Crest Moth takes the hit instead, when its shield is ready.
  if (palGuard(w)) return;
  const st = K.st;
  // Armor blocks at most 70% of a hit, so a stacked build still feels the late night.
  let dmg = Math.max(1, amount * 0.3, amount - st.armor) * edictMods(w).hurt;
  // Iron Locket: a keeper low on health takes less from each hit.
  if (w.hp < st.maxHp * LOCKET_AT) dmg *= 1 - tv(w.shop, "locket", LOCKET);
  w.hp -= dmg;
  w.inv = 0.45;
  w.hurtAt = w.t;
  if (w.firstHurt < 0) w.firstHurt = w.t;
  w.ev.push({ t: "hurt" });
  if (src?.ax === "leech") src.hp = Math.min(src.max, src.hp + src.max * 0.2);
  if (src && w.awake.includes("thorns")) {
    if (K.bp.briar) src.mark = 3;
    hit(w, src, 30 * st.might * limitDmg(lv(w.limit, "thorns")) * (inStar(w, "thorns") ? STAR_DMG : 1), 30);
  }
  if (w.hp <= 0) {
    const wind = !w.windUsed && moonMods(w.moon).secondWind;
    if (wind || (!w.lampUsed && w.relics.includes("lamp"))) {
      if (wind) w.windUsed = true;
      else w.lampUsed = true;
      w.hp = st.maxHp * 0.5;
      w.inv = 2;
      w.rings.push({ k: "wind", x: w.x, y: w.y, r: 0, max: 260, spd: 520, dmg: 0, knock: 0, hits: [], life: 1 });
      for (const e of w.enemies) {
        if ((e.x - w.x) ** 2 + (e.y - w.y) ** 2 < 260 * 260) hit(w, e, e.boss ? 400 : 99999, 60);
      }
      w.shots = w.shots.filter((s) => s.k !== "orb");
      w.ev.push({ t: "wind" });
    } else if (!w.stubUsed && tv(w.shop, "stub", STUB) > 0) {
      // Candle Stub: once a run, the killing blow leaves some health instead.
      w.stubUsed = true;
      w.hp = st.maxHp * tv(w.shop, "stub", STUB);
      w.inv = 2;
      w.rings.push({ k: "wind", x: w.x, y: w.y, r: 0, max: 160, spd: 480, dmg: 0, knock: 0, hits: [], life: 1 });
      w.ev.push({ t: "event", text: "Candle Stub: saved from the dark" });
      w.ev.push({ t: "heart" });
    } else {
      w.hp = 0;
      w.dead = true;
      w.ev.push({ t: "dead" });
    }
  }
}

/**
 * Flash Powder: a white flash over the whole view. Every common shadow in it
 * dies, elites lose a third of their health and a boss a twentieth, and every
 * orb in the air is gone. "The view" is the visible box, not the circle through
 * its corners, so nothing off the side of a tall phone screen dies.
 */
export function flashPowder(w: World): void {
  const box = w.view ?? { hw: w.viewR / Math.SQRT2, hh: w.viewR / Math.SQRT2 };
  // Wisps a dying splitter lets out are in the flash too.
  for (let i = 0; i < w.enemies.length; i++) {
    const e = w.enemies[i]!;
    if (e.hp <= 0 || Math.abs(e.x - w.x) > box.hw + e.r || Math.abs(e.y - w.y) > box.hh + e.r) continue;
    const dmg = e.boss ? e.max * 0.05 : e.elite ? e.max * 0.35 : e.hp + 1;
    hit(w, e, dmg, 40, w.x, w.y, false);
  }
  w.shots = w.shots.filter((s) => s.k !== "orb");
  w.rings.push({ k: "wind", x: w.x, y: w.y, r: 0, max: Math.hypot(box.hw, box.hh), spd: 1400, dmg: 0, knock: 0, hits: [], life: 1 });
  w.ev.push({ t: "bomb" });
}
