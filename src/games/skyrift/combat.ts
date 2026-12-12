import { BOSS_LEAD, ENEMIES, WARP_GUARD, diffMods } from "./content";
import { perkLv } from "./academy";
import { hasMod, tallying, warping, type Boss, type BossPart, type Enemy, type World } from "./world";

/**
 * Damage in both directions, kills, loot and score. Weapons, enemies and the
 * boss all go through here, so armor, crits and the combo work the same for
 * every source.
 */

const FX_CAP = 400;

export function emit(w: World, f: World["fx"][number]): void {
  if (w.fx.length >= FX_CAP) w.fx.shift();
  w.fx.push(f);
}

/** Combo multiplier: +5% per kill in the chain, up to x3. */
export function comboMul(w: World): number {
  return 1 + Math.min(40, w.combo) * 0.05;
}

export function addScore(w: World, base: number): void {
  w.score += base * comboMul(w) * diffMods(w.diff).pay * (w.odT > 0 ? 2 : 1) * w.st.scoreMul;
}

export function addOd(w: World, n: number): void {
  if (w.odT > 0) return;
  w.od = Math.min(100, w.od + n * (hasMod(w, "battery") ? 1.4 : 1) * w.st.odMul);
}

/** Rolls a crit and returns the final DMG of one hit. */
export function roll(w: World, base: number, always = false, heavy = false): { n: number; crit: boolean } {
  const crit = always || w.rng.chance(w.st.crit);
  let n = base * w.st.dmg * (crit ? w.st.critDmg : 1);
  if (heavy && hasMod(w, "heavy")) n *= 1.3;
  return { n, crit };
}

export function hurtEnemy(w: World, e: Enemy, base: number, always = false): void {
  if (e.hp <= 0) return;
  const r = roll(w, base, always, e.elite);
  const crit = r.crit;
  // Gunships warp in behind a shield, so every wave gets to shoot before it can be cleared.
  const n = warping(e) ? r.n * WARP_GUARD : r.n;
  e.hp -= n;
  e.flash = 0.12;
  emit(w, { k: "hit", x: e.x, y: e.y, z: e.z, n, crit });
  if (e.hp <= 0) kill(w, e);
}

function kill(w: World, e: Enemy): void {
  const def = ENEMIES[e.kind];
  w.combo++;
  w.comboT = 2.5;
  if (w.combo > w.run.bestCombo) w.run.bestCombo = w.combo;
  w.run.kills++;
  if (tallying(w)) {
    w.tally.kills++;
    w.tally.combo = Math.max(w.tally.combo, w.combo);
  }
  addScore(w, def.score * (1 + 0.15 * (w.sector - 1)) * (e.elite ? 4 : 1));
  addOd(w, e.elite ? 8 : 1.5);
  emit(w, { k: "kill", x: e.x, y: e.y, z: e.z, elite: e.elite, kind: e.kind });
  if (hasMod(w, "leech")) heal(w, e.elite ? 10 : 1);
  if (e.elite) {
    if (tallying(w)) w.cores++;
    w.run.elites++;
  }
  if (!e.minion) drop(w, e.x, e.y, e.z, def.scrap * (e.elite ? 3 : 1), e.elite);
  if (hasMod(w, "chain")) blast(w, e.x, e.y, e.z, 2.2, e.max * 0.3, e.id);
}

/** Area DMG around a point that touches every enemy and boss part in range, except one. */
export function blast(w: World, x: number, y: number, z: number, r: number, base: number, skip = -1, clearBullets = false): void {
  emit(w, { k: "boom", x, y, z, r, c: clearBullets ? 0xffd27a : 0xff8a4a });
  for (const e of w.enemies) {
    if (e.id === skip || e.hp <= 0) continue;
    const d = Math.hypot(e.x - x, e.y - y, (e.z - z) * 0.5);
    if (d < r + e.r) hurtEnemy(w, e, base);
  }
  const b = w.boss;
  if (b && b.hp > 0 && Math.abs(b.z - z) < r + 3) {
    for (const p of b.parts) if (p.hp > 0 && Math.hypot(p.x - x, p.y - y) < r + p.r) hurtPart(w, b, p, base);
    if (Math.hypot(b.x - x, b.y - y) < r + b.r) hurtCore(w, b, base);
  }
  if (clearBullets) {
    for (let i = w.bullets.length - 1; i >= 0; i--) {
      const u = w.bullets[i]!;
      if (Math.hypot(u.x - x, u.y - y, u.z - z) < r * 1.1) {
        w.bullets.splice(i, 1);
        w.score += 2;
      }
    }
  }
}

function drop(w: World, x: number, y: number, z: number, scrap: number, elite: boolean): void {
  let left = Math.max(1, Math.round(scrap * w.st.scrapMul));
  let chips = 0;
  while (left > 0 && chips < 5) {
    const v = Math.min(left, Math.max(1, Math.ceil(left / (4 - Math.min(3, chips)))));
    w.pickups.push({ k: "scrap", x: x + w.rng.range(-0.5, 0.5), y: y + w.rng.range(-0.5, 0.5), z, v });
    left -= v;
    chips++;
  }
  if (w.rng.chance(elite ? 0.25 : 0.006)) w.pickups.push({ k: "repair", x, y, z, v: 0.12 });
  if (w.rng.chance(elite ? 0.3 : 0.025)) w.pickups.push({ k: "cell", x, y: y + 0.4, z, v: 25 });
}

export function heal(w: World, n: number): void {
  w.hp = Math.min(w.st.maxHp, w.hp + n);
}

// ---- The boss ----

/** The core takes 35% DMG while any part still stands. */
export function hurtCore(w: World, b: Boss, base: number, always = false): void {
  if (b.hp <= 0) return;
  const guard = b.parts.some((p) => p.hp > 0) ? 0.35 : 1;
  const { n, crit } = roll(w, base, always, true);
  b.hp -= n * guard;
  b.flash = 0.1;
  emit(w, { k: "hit", x: b.x, y: b.y, z: b.z, n: n * guard, crit });
  if (b.hp <= 0) bossDown(w, b);
}

export function hurtPart(w: World, b: Boss, p: BossPart, base: number, always = false): void {
  if (p.hp <= 0) return;
  const { n, crit } = roll(w, base, always, true);
  p.hp -= n;
  p.flash = 0.1;
  emit(w, { k: "hit", x: p.x, y: p.y, z: b.z, n, crit });
  if (p.hp <= 0) {
    emit(w, { k: "part", x: p.x, y: p.y, z: b.z });
    addScore(w, 300 * (1 + 0.1 * w.sector));
    drop(w, p.x, p.y, b.z, 6, false);
  }
}

function bossDown(w: World, b: Boss): void {
  b.hp = 0;
  for (const p of b.parts) p.hp = 0;
  w.run.bosses++;
  w.tally.bossT = Math.max(0, w.t - BOSS_LEAD);
  addScore(w, 4000 * (1 + 0.25 * (w.sector / 4 - 1)));
  emit(w, { k: "bossDown" });
  emit(w, { k: "boom", x: b.x, y: b.y, z: b.z, r: 7, c: 0xffe2a0 });
  drop(w, b.x, b.y, b.z, 40, true);
  w.bullets.length = 0;
  w.lasers.length = 0;
  for (const e of w.enemies) if (e.minion) e.hp = 0;
  heal(w, w.st.maxHp * 0.3);
}

// ---- The ship ----

/** DMG to the ship. Armor blocks at most 70% of a hit; the shield takes what is left first. */
export function hurtShip(w: World, raw: number, contact = false): boolean {
  if (w.inv > 0 || w.odT > 0 || w.phase === "dead" || w.phase === "gate" || w.phase === "done") return false;
  let n = raw * diffMods(w.diff).dmg * w.st.dmgIn;
  if (contact && hasMod(w, "spikes")) n *= 0.5;
  n = Math.max(n * 0.3, n - w.st.armor);
  w.calm = 0;
  w.hurt = true;
  w.combo = 0;
  w.inv = 0.7;
  const fromShield = Math.min(w.shield, n);
  w.shield -= fromShield;
  n -= fromShield;
  w.hp -= n;
  emit(w, { k: "hurt", n: Math.round(n + fromShield), shield: n <= 0 });
  // Emergency Repair (Academy): once a run, a hit that leaves the ship low but alive patches it up.
  if (w.hp > 0 && w.hp < w.st.maxHp * 0.25 && !w.emsUsed && perkLv(w.perk, "ems") > 0) {
    w.emsUsed = true;
    heal(w, w.st.maxHp * 0.4);
    w.inv = 1.5;
    emit(w, { k: "repair" });
  }
  if (w.hp <= 0) {
    if (hasMod(w, "second") && !w.revived) {
      w.revived = true;
      w.hp = w.st.maxHp * 0.5;
      w.inv = 2.5;
      w.bullets.length = 0;
      emit(w, { k: "revive" });
    } else {
      w.hp = 0;
      w.phase = "dead";
    }
  }
  return true;
}
